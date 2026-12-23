use std::collections::HashSet;

use serde::Serialize;
use uuid::Uuid;

use crate::error::{AppError, CommandError};
use crate::state::db::launcher_pool;
use crate::state::play_session_store::{self, PlaySessionRecord};
use crate::state::State;
use crate::utils::mc_utils;
use crate::utils::world_statistics::{self, WorldStatistics};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayStatistics {
    sessions: Vec<PlaySessionRecord>,
    worlds: Vec<PlayedWorld>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayedWorld {
    profile_id: Uuid,
    folder: String,
    name: String,
    #[serde(flatten)]
    statistics: WorldStatistics,
}

#[tauri::command]
pub async fn get_play_statistics() -> Result<PlayStatistics, CommandError> {
    Ok(PlayStatistics {
        sessions: play_session_store::list(&launcher_pool().await?).await?,
        worlds: played_worlds().await?,
    })
}

async fn played_worlds() -> Result<Vec<PlayedWorld>, AppError> {
    let state = State::get().await?;
    let players: Vec<String> = state
        .minecraft_account_manager_v2
        .get_all_accounts()
        .await?
        .into_iter()
        .map(|account| account.id.to_string())
        .collect();

    let mut seen = HashSet::new();
    let mut played = Vec::new();
    for (profile, _) in state.profile_manager.list_profiles_without_mods().await? {
        let Ok(instance) = state.profile_manager.calculate_instance_path_for_profile(&profile) else {
            continue;
        };
        let saves = instance.join("saves");
        let Ok(real_saves) = tokio::fs::canonicalize(&saves).await else {
            continue;
        };
        if !seen.insert(real_saves) {
            continue;
        }
        let worlds = match mc_utils::get_profile_worlds(profile.id).await {
            Ok(worlds) => worlds,
            Err(e) => {
                log::warn!("Skipping the worlds of profile {}: {e}", profile.id);
                continue;
            }
        };
        let players = players.clone();
        let read = tokio::task::spawn_blocking(move || {
            worlds
                .into_iter()
                .filter_map(|world| {
                    let statistics = world_statistics::read_world(&saves.join(&world.folder_name), &players)?;
                    Some(PlayedWorld {
                        profile_id: profile.id,
                        name: world.display_name.unwrap_or_else(|| world.folder_name.clone()),
                        folder: world.folder_name,
                        statistics,
                    })
                })
                .collect::<Vec<_>>()
        })
        .await
        .map_err(|e| AppError::Other(format!("Could not read the world statistics: {e}")))?;
        played.extend(read);
    }
    Ok(played)
}
