use crate::commands::pack_rollout_commands::resolve_effective_pack_id;
use crate::error::Result;
use crate::integrations::mod_lookup::{chunk_unique, MODRINTH_HASH_BATCH};
use crate::integrations::modrinth::{self, ModrinthVersion};
use crate::integrations::norisk_packs::{NoriskModSourceDefinition, NoriskPackDefinition};
use crate::state::profile_state::{Mod, ModLoader, ModSource};
use crate::state::State;
use chrono::{DateTime, FixedOffset};
use log::{info, warn};
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

pub fn pack_version_ids(
    pack: &NoriskPackDefinition,
    game_version: &str,
    loader: ModLoader,
) -> Vec<String> {
    pack.mods
        .iter()
        .filter_map(|entry| {
            let target = entry.compatibility.get(game_version)?.get(loader.as_str())?;
            let source = target.source.as_ref().unwrap_or(&entry.source);
            matches!(source, NoriskModSourceDefinition::Modrinth { .. })
                .then(|| target.identifier.clone())
        })
        .collect()
}

fn published(version: &ModrinthVersion) -> Option<DateTime<FixedOffset>> {
    DateTime::parse_from_rfc3339(&version.date_published).ok()
}

pub fn covers(pack_version: &ModrinthVersion, imported: &ModrinthVersion) -> bool {
    pack_version.project_id == imported.project_id
        && (pack_version.id == imported.id
            || matches!(
                (published(pack_version), published(imported)),
                (Some(pack), Some(own)) if pack >= own
            ))
}

async fn versions_by_id(ids: Vec<String>) -> Result<HashMap<String, ModrinthVersion>> {
    let mut versions = HashMap::new();
    for chunk in chunk_unique(ids, MODRINTH_HASH_BATCH) {
        let found = modrinth::get_multiple_versions(chunk).await?;
        versions.extend(found.into_iter().map(|version| (version.id.clone(), version)));
    }
    Ok(versions)
}

async fn versions_by_sha1(hashes: Vec<String>) -> Result<HashMap<String, ModrinthVersion>> {
    let mut versions = HashMap::new();
    for chunk in chunk_unique(hashes, MODRINTH_HASH_BATCH) {
        versions.extend(modrinth::get_versions_by_hashes(chunk, "sha1").await?);
    }
    Ok(versions)
}

async fn lookup(
    managed: &[Mod],
    pack_id: &str,
    game_version: &str,
    loader: ModLoader,
) -> Result<HashSet<Uuid>> {
    let pack_id = resolve_effective_pack_id(pack_id).await;
    let config = State::get().await?.norisk_pack_manager.get_config().await;
    let pack = config.get_resolved_pack_definition(&pack_id)?;
    let pack_ids = pack_version_ids(&pack, game_version, loader);
    if pack_ids.is_empty() || managed.is_empty() {
        return Ok(HashSet::new());
    }

    let mut version_ids = pack_ids.clone();
    let mut hashes = Vec::new();
    for entry in managed {
        match &entry.source {
            ModSource::Modrinth { version_id, .. } => version_ids.push(version_id.clone()),
            source => hashes.extend(source.sha1().map(str::to_lowercase)),
        }
    }
    let by_id = versions_by_id(version_ids).await?;
    let by_sha1 = versions_by_sha1(hashes).await?;

    let pack_versions: Vec<&ModrinthVersion> =
        pack_ids.iter().filter_map(|id| by_id.get(id)).collect();
    Ok(managed
        .iter()
        .filter(|entry| {
            let own = match &entry.source {
                ModSource::Modrinth { version_id, .. } => by_id.get(version_id),
                source => source.sha1().and_then(|sha1| by_sha1.get(&sha1.to_lowercase())),
            };
            own.is_some_and(|own| pack_versions.iter().any(|pack| covers(pack, own)))
        })
        .map(|entry| entry.id)
        .collect())
}

pub async fn find_pack_mods(
    managed: &[Mod],
    pack_id: &str,
    game_version: &str,
    loader: ModLoader,
) -> HashSet<Uuid> {
    match lookup(managed, pack_id, game_version, loader).await {
        Ok(found) => {
            info!("{} of {} mods are already part of '{}'", found.len(), managed.len(), pack_id);
            found
        }
        Err(e) => {
            warn!("Could not compare the mods with '{}', keeping all of them: {}", pack_id, e);
            HashSet::new()
        }
    }
}
