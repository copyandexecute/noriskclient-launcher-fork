use crate::config::{standard_meta_dir, ProjectDirsExt, LAUNCHER_DIRECTORY};
use crate::error::Result;
use crate::minecraft::downloads::profile_mod_links::profile_links_root;
use crate::state::profile_state::default_profile_path;
use crate::state::state_manager::State;
use crate::utils::disk_space_utils::DiskSpaceUtils;
use crate::utils::path_utils::dir_size_without;
use crate::utils::{backup_utils, clip_library, trash_utils};
use serde::Serialize;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use uuid::Uuid;

const GAME_FOLDERS: [&str; 5] = ["assets", "libraries", "versions", "natives", "quilt"];

#[derive(Debug, Serialize)]
pub struct StorageReport {
    pub free_bytes: Option<u64>,
    pub profiles: Vec<ProfileFolder>,
    pub areas: Vec<StorageArea>,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct ProfileFolder {
    pub profile_id: Uuid,
    pub names: Vec<String>,
    pub bytes: u64,
    pub folders: Vec<FolderSize>,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct FolderSize {
    pub name: String,
    pub bytes: u64,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum AreaKind {
    Mods,
    Game,
    Java,
    Clips,
    Backups,
    Trash,
    Other,
}

#[derive(Debug, Serialize)]
pub struct StorageArea {
    pub kind: AreaKind,
    pub path: PathBuf,
    pub bytes: u64,
}

pub async fn storage_report(state: &State) -> Result<StorageReport> {
    let mut instances = Vec::new();
    for (profile, _) in state.profile_manager.list_profiles_without_mods().await? {
        let path = state.profile_manager.calculate_instance_path_for_profile(&profile)?;
        instances.push((path, profile.id, profile.name));
    }
    let clip_dir = state.config_manager.get_config().await.clips.resolved_output_dir();
    let free_bytes = DiskSpaceUtils::get_disk_space(LAUNCHER_DIRECTORY.meta_dir())
        .await
        .ok()
        .map(|disk| disk.available_bytes);

    Ok(tokio::task::spawn_blocking(move || {
        let instance_paths = instances.iter().map(|(path, _, _)| path.clone()).collect();
        StorageReport {
            free_bytes,
            profiles: measure_profiles(instances),
            areas: measure_areas(instance_paths, clip_dir),
        }
    })
    .await?)
}

pub fn measure_profiles(instances: Vec<(PathBuf, Uuid, String)>) -> Vec<ProfileFolder> {
    let mut shared: BTreeMap<PathBuf, (Uuid, Vec<String>)> = BTreeMap::new();
    for (path, id, name) in instances {
        shared.entry(path).or_insert_with(|| (id, Vec::new())).1.push(name);
    }
    let mut profiles: Vec<ProfileFolder> = shared
        .into_iter()
        .map(|(path, (profile_id, mut names))| {
            names.sort();
            let folders = folder_sizes(&path);
            let loose_files: u64 = files_in(&path);
            ProfileFolder {
                profile_id,
                names,
                bytes: loose_files + folders.iter().map(|folder| folder.bytes).sum::<u64>(),
                folders,
            }
        })
        .collect();
    profiles.sort_by_key(|profile| std::cmp::Reverse(profile.bytes));
    profiles
}

fn folder_sizes(path: &Path) -> Vec<FolderSize> {
    let mut folders: Vec<FolderSize> = entries(path)
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir()))
        .map(|entry| FolderSize {
            name: entry.file_name().to_string_lossy().into_owned(),
            bytes: dir_size_without(&entry.path(), &[]),
        })
        .filter(|folder| folder.bytes > 0)
        .collect();
    folders.sort_by_key(|folder| std::cmp::Reverse(folder.bytes));
    folders
}

fn files_in(path: &Path) -> u64 {
    entries(path)
        .filter_map(|entry| entry.metadata().ok())
        .filter(|metadata| metadata.is_file())
        .map(|metadata| metadata.len())
        .sum()
}

fn entries(path: &Path) -> impl Iterator<Item = std::fs::DirEntry> {
    std::fs::read_dir(path).into_iter().flatten().flatten()
}

fn measure_areas(instance_paths: Vec<PathBuf>, clip_dir: PathBuf) -> Vec<StorageArea> {
    let meta_dir = LAUNCHER_DIRECTORY.meta_dir();
    let mod_cache = meta_dir.join("mod_cache");
    let java = standard_meta_dir().join("java");
    let backups = backup_utils::get_backup_root();
    let trash = trash_utils::get_trash_root();
    let game_folders = GAME_FOLDERS.map(|folder| meta_dir.join(folder));

    let mut counted = instance_paths;
    counted.extend(game_folders.iter().cloned());
    counted.extend([&mod_cache, &java, &backups, &trash, &clip_dir].map(PathBuf::from));
    counted.push(profile_links_root());

    let root = LAUNCHER_DIRECTORY.root_dir();
    let profiles_root = default_profile_path();
    let mut other = dir_size_without(&root, &counted);
    if !profiles_root.starts_with(&root) {
        other += dir_size_without(&profiles_root, &counted);
    }

    let size = |path: &Path| dir_size_without(path, &[]);
    let game = game_folders.iter().map(|folder| size(folder)).sum();
    let clips = clip_library::usage(&clip_dir, 0).map_or(0, |usage| usage.used_bytes);
    let mut areas: Vec<StorageArea> = [
        (AreaKind::Mods, size(&mod_cache), mod_cache),
        (AreaKind::Game, game, meta_dir),
        (AreaKind::Java, size(&java), java),
        (AreaKind::Clips, clips, clip_dir),
        (AreaKind::Backups, size(&backups), backups),
        (AreaKind::Trash, size(&trash), trash),
        (AreaKind::Other, other, root),
    ]
    .into_iter()
    .map(|(kind, bytes, path)| StorageArea { kind, path, bytes })
    .filter(|area| area.bytes > 0)
    .collect();
    areas.sort_by_key(|area| std::cmp::Reverse(area.bytes));
    areas
}
