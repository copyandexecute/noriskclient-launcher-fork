use crate::error::Result;
use crate::integrations::mod_lookup::{find_on_platform, JarIdentity};
use crate::integrations::unified_mod::ModPlatform;
use crate::minecraft::downloads::ModDownloadService;
use crate::state::profile_state::{mod_platform_ids, mod_source_sha1, Mod, ModSource, Profile};
use crate::state::state_manager::State;
use crate::utils::export_utils::{locate_mod_jar, mod_file_name};
use log::{info, warn};
use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use uuid::Uuid;

#[derive(Serialize, Debug)]
pub struct PlatformSwitchResult {
    pub switched: Vec<Uuid>,
    pub unavailable: Vec<Uuid>,
}

pub async fn switch_mods_platform(
    profile_id: Uuid,
    mod_ids: &[Uuid],
    target: ModPlatform,
) -> Result<PlatformSwitchResult> {
    let state = State::get().await?;
    let profile = state.profile_manager.get_profile(profile_id).await?;
    let candidates: Vec<&Mod> = profile
        .mods
        .iter()
        .filter(|entry| mod_ids.contains(&entry.id))
        .filter(|entry| is_on_other_platform(&entry.source, &target))
        .collect();

    let jars = local_jars(&state, &profile, &candidates, &target).await?;
    let found = find_on_platform(jars, &target).await?;

    let replacements: HashMap<Uuid, (ModSource, ModSource)> = candidates
        .iter()
        .zip(found)
        .filter_map(|(entry, jar)| {
            let source = jar.resolved?.source;
            is_same_file(&entry.source, &source).then(|| (entry.id, (entry.source.clone(), source)))
        })
        .collect();

    let switched = state
        .profile_manager
        .replace_mod_sources(profile_id, replacements)
        .await?;
    let unavailable: Vec<Uuid> = candidates
        .iter()
        .map(|entry| entry.id)
        .filter(|id| !switched.contains(id))
        .collect();

    info!(
        "Switched {} mod(s) of profile {} to {:?}, {} not available there",
        switched.len(),
        profile_id,
        target,
        unavailable.len()
    );
    Ok(PlatformSwitchResult {
        switched,
        unavailable,
    })
}

fn is_on_other_platform(source: &ModSource, target: &ModPlatform) -> bool {
    mod_platform_ids(source).is_some_and(|(platform, _, _)| platform != *target)
}

pub fn is_same_file(current: &ModSource, replacement: &ModSource) -> bool {
    match (mod_source_sha1(current), mod_source_sha1(replacement)) {
        (Some(current), Some(replacement)) => current.eq_ignore_ascii_case(replacement),
        _ => true,
    }
}

async fn local_jars(
    state: &State,
    profile: &Profile,
    mods: &[&Mod],
    target: &ModPlatform,
) -> Result<Vec<JarIdentity>> {
    let instance_path = state
        .profile_manager
        .get_profile_instance_path(profile.id)
        .await?;
    let needs_jar = |entry: &Mod| {
        *target == ModPlatform::CurseForge || mod_source_sha1(&entry.source).is_none()
    };

    let mut missing = Vec::new();
    for entry in mods.iter().filter(|entry| needs_jar(entry)) {
        if locate(state, profile, &instance_path, entry).await.is_none() {
            missing.push(Mod {
                enabled: true,
                ..(*entry).clone()
            });
        }
    }
    download(state, &missing).await;

    let mut jars = Vec::with_capacity(mods.len());
    for entry in mods {
        let path = locate(state, profile, &instance_path, entry).await;
        jars.push(JarIdentity::new(
            path.unwrap_or_default(),
            mod_source_sha1(&entry.source).map(str::to_lowercase),
        ));
    }
    Ok(jars)
}

async fn locate(
    state: &State,
    profile: &Profile,
    instance_path: &Path,
    entry: &Mod,
) -> Option<PathBuf> {
    locate_mod_jar(state, profile, instance_path, &mod_file_name(entry)?).await
}

async fn download(state: &State, mods: &[Mod]) {
    if mods.is_empty() {
        return;
    }
    let concurrency = state.config_manager.get_config().await.concurrent_downloads;
    if let Err(e) = ModDownloadService::with_concurrency(concurrency)
        .download_mod_list_to_cache(mods)
        .await
    {
        warn!("Could not download every mod to compare it: {}", e);
    }
}
