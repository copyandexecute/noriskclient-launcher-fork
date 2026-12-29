use crate::error::{AppError, Result};
use crate::state::profile_patch::ProfilePatch;
use crate::state::profile_state::{default_profile_path, ProfileManager};
use crate::state::state_manager::State;
use log::{info, warn};
use std::path::{Path, PathBuf};
use tokio::fs;
use uuid::Uuid;

pub const GROUP_NAME_UNAVAILABLE: &str = "GROUP_NAME_UNAVAILABLE";
pub const GROUP_IN_USE: &str = "GROUP_IN_USE";

fn is_same_group(left: &str, right: &str) -> bool {
    left.to_lowercase() == right.to_lowercase()
}

fn is_built_in(group: &str) -> bool {
    is_same_group(group, "all")
        || ProfileManager::is_norisk_client_group(group)
        || ProfileManager::is_isolated_group(group)
}

fn group_folder(group: &str) -> PathBuf {
    default_profile_path()
        .join("groups")
        .join(ProfileManager::sanitize_group_name(group))
}

pub fn can_rename_group(groups: &[&str], from: &str, to: &str) -> bool {
    let from_folder = ProfileManager::sanitize_group_name(from);
    let to_folder = ProfileManager::sanitize_group_name(to);
    if from_folder.is_empty() || to_folder.is_empty() || is_built_in(from) || is_built_in(to) {
        return false;
    }
    groups
        .iter()
        .filter(|group| !is_same_group(group, from))
        .map(|group| ProfileManager::sanitize_group_name(group))
        .all(|folder| folder != from_folder && folder != to_folder)
}

pub async fn move_group_folder(from: &Path, to: &Path) -> Result<()> {
    if fs::try_exists(to).await? && fs::remove_dir(to).await.is_err() {
        return Err(AppError::Other(GROUP_NAME_UNAVAILABLE.to_string()));
    }
    fs::rename(from, to).await?;
    info!("Moved the shared group folder {:?} to {:?}", from, to);
    Ok(())
}

impl ProfileManager {
    pub async fn rename_group(&self, from: &str, to: &str) -> Result<()> {
        let to = to.trim();
        let profiles = self.list_profiles().await?;
        let has_standard_profile = profiles.iter().any(|profile| {
            profile.is_standard_version
                && profile.group.as_deref().is_some_and(|group| is_same_group(group, from))
        });
        let grouped: Vec<(Uuid, String)> = profiles
            .into_iter()
            .filter_map(|profile| Some((profile.id, profile.group?)))
            .collect();
        let groups: Vec<&str> = grouped.iter().map(|(_, group)| group.as_str()).collect();
        if has_standard_profile || !can_rename_group(&groups, from, to) {
            return Err(AppError::Other(GROUP_NAME_UNAVAILABLE.to_string()));
        }

        let (from_folder, to_folder) = (group_folder(from), group_folder(to));
        let moves_folder = from_folder != to_folder && fs::try_exists(&from_folder).await?;
        if moves_folder {
            if State::get().await?.process_manager.is_game_active().await {
                return Err(AppError::Other(GROUP_IN_USE.to_string()));
            }
            move_group_folder(&from_folder, &to_folder).await?;
        }

        let members: Vec<(Uuid, String)> = grouped
            .into_iter()
            .filter(|(_, group)| is_same_group(group, from))
            .collect();
        for (index, (id, _)) in members.iter().enumerate() {
            let Err(error) = self.set_group(*id, to).await else {
                continue;
            };
            if moves_folder {
                move_group_folder(&to_folder, &from_folder).await?;
            }
            for (id, group) in &members[..=index] {
                if let Err(e) = self.set_group(*id, group).await {
                    warn!("Could not put profile {} back into group '{}': {}", id, group, e);
                }
            }
            return Err(error);
        }
        if moves_folder {
            if let Err(e) = self.follow_moved_folder(&from_folder, &to_folder).await {
                warn!("Could not save the new place of the group folder {:?}: {}", to_folder, e);
            }
        }
        Ok(())
    }

    async fn set_group(&self, id: Uuid, group: &str) -> Result<()> {
        let patch = ProfilePatch {
            group: Some(Some(group.to_string())),
            ..Default::default()
        };
        self.patch_profile(id, patch).await.map(|_| ())
    }
}
