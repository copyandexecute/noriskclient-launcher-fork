use serde::Serialize;
use sqlx::SqlitePool;
use tokio::sync::Mutex;
use uuid::Uuid;

use crate::commands::request_context::account_ctx;
use crate::error::{AppError, CommandError, Result};
use crate::minecraft::api::shared_pack_api::SharedPackApi;
use crate::shared_packs::links::{self, SharedPackLink};
use crate::shared_packs::model::{changes_for, merge, same_mods, shared_mods, SharedMod, SharedPack};
use crate::state::db::launcher_pool;
use crate::state::profile_state::Profile;
use crate::state::State;
use crate::utils::import_safety::check_mod;

const SYNC_ATTEMPTS: usize = 3;
const CONFLICT: u16 = 409;

static SYNCING: Mutex<()> = Mutex::const_new(());

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LinkedPack {
    #[serde(flatten)]
    pack: SharedPack,
    profile_id: Option<Uuid>,
    other_version: bool,
    local_mods: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncResult {
    packs: Vec<LinkedPack>,
    updated: Vec<UpdatedProfile>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdatedProfile {
    profile_id: Uuid,
    name: String,
    changes: usize,
}

pub struct SharedPacks {
    api: SharedPackApi,
    account: Uuid,
    pool: SqlitePool,
}

impl SharedPacks {
    pub async fn open() -> std::result::Result<Self, CommandError> {
        let ctx = account_ctx(None).await?;
        let account = ctx.account()?;
        Ok(Self {
            api: SharedPackApi { token: ctx.token, is_experimental: ctx.is_experimental },
            account,
            pool: launcher_pool().await?,
        })
    }

    pub async fn share(&self, profile_id: Uuid) -> Result<()> {
        let _guard = SYNCING.lock().await;
        let profile = State::get().await?.profile_manager.get_profile(profile_id).await?;
        let mods = shared_mods(&profile.mods);
        let pack = self.api.create(&profile, &mods).await?;
        self.link(profile_id, &pack.id, mods).await
    }

    pub async fn invite(&self, pack_id: &str, username: &str) -> Result<()> {
        self.api.invite(pack_id, username).await.map(|_| ())
    }

    pub async fn join(&self, pack: &SharedPack, profile_id: Uuid) -> Result<()> {
        let _guard = SYNCING.lock().await;
        apply(profile_id, &pack.mods).await?;
        self.link(profile_id, &pack.id, pack.mods.clone()).await
    }

    pub async fn accept(&self, pack_id: &str) -> Result<SharedPack> {
        let pack = self.api.accept(pack_id).await?;
        check(&pack.mods)?;
        Ok(pack)
    }

    pub async fn remove_member(&self, pack_id: &str, member: Uuid) -> Result<()> {
        self.api.remove_member(pack_id, member).await?;
        if member == self.account {
            self.unlink(pack_id).await?;
        }
        Ok(())
    }

    pub async fn delete(&self, pack_id: &str) -> Result<()> {
        self.api.delete(pack_id).await?;
        self.unlink(pack_id).await
    }

    pub async fn sync(&self) -> Result<SyncResult> {
        let _guard = SYNCING.lock().await;
        let mut packs = self.api.list().await?;
        let mut updated = Vec::new();
        for link in links::list(&self.pool, self.account).await? {
            let Some(position) = packs.iter().position(|pack| pack.id == link.pack_id && pack.joined) else {
                links::remove(&self.pool, link.profile_id).await?;
                continue;
            };
            match self.sync_profile(&link, &mut packs[position]).await {
                Ok(Some(update)) => updated.push(update),
                Ok(None) => {}
                Err(e) => log::warn!("[Shared packs] Could not sync profile {}: {e}", link.profile_id),
            }
        }
        Ok(SyncResult { packs: self.linked(packs).await?, updated })
    }

    async fn sync_profile(&self, link: &SharedPackLink, pack: &mut SharedPack) -> Result<Option<UpdatedProfile>> {
        let profile = State::get().await?.profile_manager.get_profile(link.profile_id).await?;
        if uses_other_version(&profile, pack) {
            return Ok(None);
        }
        let local = shared_mods(&profile.mods);
        for _ in 0..SYNC_ATTEMPTS {
            check(&pack.mods)?;
            let merged = merge(&link.mods, &local, &pack.mods);
            if !same_mods(&merged, &pack.mods) {
                match self.api.set_mods(pack, &merged).await {
                    Ok(saved) => *pack = saved,
                    Err(AppError::ApiError { status: CONFLICT, .. }) => {
                        *pack = self.reload(&link.pack_id).await?;
                        continue;
                    }
                    Err(e) => return Err(e),
                }
            }
            let changes = apply(link.profile_id, &pack.mods).await?;
            if !same_mods(&link.mods, &pack.mods) {
                self.link(link.profile_id, &link.pack_id, pack.mods.clone()).await?;
            }
            return Ok((changes > 0).then(|| UpdatedProfile {
                profile_id: link.profile_id,
                name: profile.name,
                changes,
            }));
        }
        Err(AppError::Other("The shared pack keeps changing, trying again later".to_string()))
    }

    async fn reload(&self, pack_id: &str) -> Result<SharedPack> {
        self.api
            .list()
            .await?
            .into_iter()
            .find(|pack| pack.id == pack_id)
            .ok_or_else(|| AppError::Other("The shared pack is gone".to_string()))
    }

    async fn linked(&self, packs: Vec<SharedPack>) -> Result<Vec<LinkedPack>> {
        let links = links::list(&self.pool, self.account).await?;
        let state = State::get().await?;
        let mut linked = Vec::with_capacity(packs.len());
        for pack in packs {
            let profile_id = links.iter().find(|link| link.pack_id == pack.id).map(|link| link.profile_id);
            let profile = match profile_id {
                Some(id) => state.profile_manager.get_profile(id).await.ok(),
                None => None,
            };
            linked.push(LinkedPack {
                profile_id,
                other_version: profile.as_ref().is_some_and(|profile| uses_other_version(profile, &pack)),
                local_mods: profile.map_or(0, |profile| profile.mods.iter().filter(|m| SharedMod::from_mod(m).is_none()).count()),
                pack,
            });
        }
        Ok(linked)
    }

    async fn link(&self, profile_id: Uuid, pack_id: &str, mods: Vec<SharedMod>) -> Result<()> {
        links::save(&self.pool, self.account, &SharedPackLink { profile_id, pack_id: pack_id.to_string(), mods }).await
    }

    async fn unlink(&self, pack_id: &str) -> Result<()> {
        for link in links::list(&self.pool, self.account).await? {
            if link.pack_id == pack_id {
                links::remove(&self.pool, link.profile_id).await?;
            }
        }
        Ok(())
    }
}

fn uses_other_version(profile: &Profile, pack: &SharedPack) -> bool {
    profile.game_version != pack.game_version || profile.loader.as_str() != pack.loader
}

fn check(mods: &[SharedMod]) -> Result<()> {
    for entry in mods {
        check_mod(&entry.to_mod(Uuid::nil(), ""))
            .map_err(|reason| AppError::Other(format!("The shared pack holds a refused file: {reason}")))?;
    }
    Ok(())
}

async fn apply(profile_id: Uuid, mods: &[SharedMod]) -> Result<usize> {
    let manager = &State::get().await?.profile_manager;
    let profile = manager.get_profile(profile_id).await?;
    let changes = changes_for(&profile.mods, mods, &profile.game_version);
    let count = changes.count();
    manager.delete_mods(profile_id, &changes.removed).await?;
    manager.put_mods(profile_id, changes.changed).await?;
    Ok(count)
}
