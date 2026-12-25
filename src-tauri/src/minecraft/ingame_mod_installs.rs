use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use log::{info, warn};
use once_cell::sync::Lazy;
use serde::Deserialize;
use tokio::sync::Mutex;
use uuid::Uuid;

use crate::commands::content_command::InstallContentPayload;
use crate::error::Result;
use crate::integrations::modrinth;
use crate::integrations::unified_mod::UnifiedVersion;
use crate::state::profile_state::{find_mod_by_project_id, Profile};
use crate::state::state_manager::State;
use crate::utils::game_files;

const POLL_INTERVAL: Duration = Duration::from_secs(2);
const OFFLINE_INTERVAL: Duration = Duration::from_secs(60);
const LOOKUP_TIMEOUT: Duration = Duration::from_secs(15);
const LAUNCH_PATIENCE: Duration = Duration::from_secs(10);
const REQUEST_LIFETIME: Duration = Duration::from_secs(7 * 24 * 60 * 60);
const MAX_TITLE_LENGTH: usize = 100;

static APPLYING: Lazy<Mutex<()>> = Lazy::new(|| Mutex::new(()));

#[derive(Debug, Deserialize)]
pub struct InstallRequest {
    pub project_id: String,
    pub version_id: String,
    pub title: String,
    pub timestamp: u64,
}

enum Outcome {
    Installed,
    Refused(String),
    Unreachable(String),
}

impl InstallRequest {
    fn has_plain_ids(&self) -> bool {
        [&self.project_id, &self.version_id]
            .iter()
            .all(|id| !id.is_empty() && id.chars().all(|c| c.is_ascii_alphanumeric()))
    }

    pub fn refusal(&self, version: &UnifiedVersion, profile: &Profile) -> Option<String> {
        if version.project_id != self.project_id {
            return Some(format!("Version {} belongs to another project", version.id));
        }
        let fits = version.game_versions.contains(&profile.game_version)
            && version.loaders.iter().any(|loader| loader == profile.loader.as_str());
        (!fits).then(|| {
            format!("It does not support {} {}", profile.loader.as_str(), profile.game_version)
        })
    }
}

pub async fn open_inbox(state: &State, launched: &Profile) -> Option<PathBuf> {
    let saved = state.profile_manager.saved_profile(launched.id).await.ok()??;
    if saved.game_version != launched.game_version || saved.loader != launched.loader {
        return None;
    }
    let inbox = inbox(launched.id);
    match std::fs::create_dir_all(&inbox) {
        Ok(()) => Some(inbox),
        Err(e) => {
            warn!("[In-game installs] Could not create {}: {e}", inbox.display());
            None
        }
    }
}

pub async fn watch(state: Arc<State>) {
    for inbox in inboxes() {
        profile_of(&state, &inbox).await;
    }
    loop {
        let is_reachable = apply_pending(&state).await;
        tokio::time::sleep(if is_reachable { POLL_INTERVAL } else { OFFLINE_INTERVAL }).await;
    }
}

pub async fn settle_before_launch(state: &Arc<State>) {
    let state = state.clone();
    let applying = tokio::spawn(async move { apply_pending(&state).await });
    if tokio::time::timeout(LAUNCH_PATIENCE, applying).await.is_err() {
        warn!("[In-game installs] Launching without waiting any longer for pending installs");
    }
}

async fn apply_pending(state: &State) -> bool {
    let _guard = APPLYING.lock().await;
    for inbox in inboxes() {
        let requests = game_files::json_files(&inbox, "");
        if requests.is_empty() {
            continue;
        }
        let Some(profile) = profile_of(state, &inbox).await else {
            continue;
        };
        for path in requests {
            if !answer(state, &profile, &path).await {
                return false;
            }
        }
    }
    true
}

async fn answer(state: &State, profile: &Profile, path: &Path) -> bool {
    let Some(request) = game_files::read::<InstallRequest>(path) else {
        return true;
    };
    match install(state, profile, &request).await {
        Outcome::Installed => {
            info!("[In-game installs] Added {} to '{}'", request.project_id, profile.name);
            game_files::remove(path);
            if let Err(e) = state.event_state.trigger_profile_update(profile.id).await {
                warn!("[In-game installs] Could not refresh the interface: {e}");
            }
        }
        Outcome::Refused(reason) => refuse(path, &request, &reason),
        Outcome::Unreachable(reason) if game_files::is_expired(request.timestamp, REQUEST_LIFETIME) => {
            refuse(path, &request, &reason);
        }
        Outcome::Unreachable(reason) => {
            warn!("[In-game installs] {} has to wait: {reason}", request.project_id);
            return false;
        }
    }
    true
}

fn refuse(path: &Path, request: &InstallRequest, reason: &str) {
    warn!("[In-game installs] Refused {:?}: {reason}", request.project_id);
    let answer = serde_json::json!({ "reason": reason });
    if let Err(e) = game_files::write(&path.with_extension("failed"), &answer) {
        warn!("[In-game installs] Could not answer the game: {e}");
    }
    game_files::remove(path);
}

async fn install(state: &State, profile: &Profile, request: &InstallRequest) -> Outcome {
    if !request.has_plain_ids() {
        return Outcome::Refused("Unusable project or version".to_string());
    }
    let lookup = modrinth::get_version_details(request.version_id.clone());
    let version: UnifiedVersion = match tokio::time::timeout(LOOKUP_TIMEOUT, lookup).await {
        Ok(Ok(version)) => version.into(),
        Ok(Err(e)) => return Outcome::Unreachable(e.to_string()),
        Err(_) => return Outcome::Unreachable("Modrinth does not answer".to_string()),
    };
    if let Some(reason) = request.refusal(&version, profile) {
        return Outcome::Refused(reason);
    }
    let title = request.title.chars().take(MAX_TITLE_LENGTH).collect();
    let payload = InstallContentPayload::for_mod(profile.id, title, &version);
    match add_enabled(state, &payload).await {
        Ok(()) => Outcome::Installed,
        Err(e) => Outcome::Refused(e.to_string()),
    }
}

async fn add_enabled(state: &State, payload: &InstallContentPayload) -> Result<()> {
    let profiles = &state.profile_manager;
    profiles.add_mod_from_payload(payload, true).await?;
    let profile = profiles.get_profile(payload.profile_id).await?;
    let Some(index) = find_mod_by_project_id(&profile.mods, &payload.project_id) else {
        return Ok(());
    };
    profiles.set_mods_enabled(profile.id, &[profile.mods[index].id], true).await?;
    Ok(())
}

async fn profile_of(state: &State, inbox: &Path) -> Option<Profile> {
    let id = Uuid::parse_str(inbox.file_name()?.to_str()?).ok()?;
    let saved = state.profile_manager.saved_profile(id).await.ok()?;
    if saved.is_none() {
        info!("[In-game installs] Removing the inbox of a deleted profile {id}");
        std::fs::remove_dir_all(inbox).ok();
    }
    saved
}

fn inboxes() -> Vec<PathBuf> {
    game_files::subfolders(&game_files::folder(game_files::MOD_INSTALLS))
}

fn inbox(profile_id: Uuid) -> PathBuf {
    game_files::folder(game_files::MOD_INSTALLS).join(profile_id.to_string())
}
