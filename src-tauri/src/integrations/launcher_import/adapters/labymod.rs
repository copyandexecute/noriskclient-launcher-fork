use super::super::adapter::{exists, is_dir, LauncherAdapter};
use super::super::cfg::decode_text;
use super::super::loader_map::{self, LoaderPick};
use super::super::model::*;
use super::super::{releases, scan};
use crate::error::{AppError, Result};
use crate::utils::import_safety::safe_file_component;
use crate::utils::mc_utils::get_default_minecraft_dir;
use async_trait::async_trait;
use chrono::{DateTime, Utc};
use log::warn;
use serde_json::Value;
use std::path::{Path, PathBuf};
use tokio::io::AsyncReadExt;

const DATA_DIR: &str = "LabyMod";
const INSTANCE_LIST: &str = "instances.json";
const INSTANCE_GAME_DIRS: &[&str] = &["game", "gameDirectory", "minecraft", ".minecraft", ""];
const GAME_DIR_MARKERS: &[&str] = &["options.txt", "servers.dat", "saves", "mods"];
const SHARED_DIR_MARKERS: &[&str] = &["labymod-neo", "LabyMod"];
const MAX_INSTANCE_LIST_BYTES: u64 = 8 * 1024 * 1024;
const MAX_OPTIONS_BYTES: u64 = 1024 * 1024;
const MAX_LOG_BYTES: u64 = 256 * 1024;

pub struct LabyModAdapter;

struct GameFolder {
    dir: PathBuf,
    game_dir: PathBuf,
    name: Option<String>,
    pick: LoaderPick,
}

fn resolves_inside(root: &Path, path: &Path) -> bool {
    match (std::fs::canonicalize(root), std::fs::canonicalize(path)) {
        (Ok(root), Ok(path)) => path.starts_with(root),
        _ => false,
    }
}

fn is_own_jar(game_dir: &Path, jar: &Path) -> bool {
    !folder_name(jar).to_ascii_lowercase().starts_with("labymod") && resolves_inside(game_dir, jar)
}

async fn read_text(root: &Path, path: &Path, max_bytes: u64) -> Option<String> {
    if !resolves_inside(root, path) || !tokio::fs::metadata(path).await.ok()?.is_file() {
        return None;
    }

    let file = tokio::fs::File::open(path).await.ok()?;
    let mut bytes = Vec::new();
    file.take(max_bytes).read_to_end(&mut bytes).await.ok()?;
    Some(decode_text(&bytes))
}

async fn has_any(dir: &Path, names: &[&str]) -> bool {
    for name in names {
        if exists(&dir.join(name)).await {
            return true;
        }
    }
    false
}

fn version_from_options(options: &str) -> Option<&'static str> {
    match options
        .lines()
        .find_map(|line| line.strip_prefix("version:"))
    {
        Some(data_version) => releases::by_data_version(data_version.trim().parse().ok()?),
        None => options
            .lines()
            .any(|line| line.starts_with("key_key.attack:"))
            .then_some(releases::LAST_WITHOUT_DATA_VERSION),
    }
}

async fn last_run(game_dir: &Path) -> LoaderPick {
    let log = game_dir.join("logs").join("latest.log");
    if let Some(pick) = read_text(game_dir, &log, MAX_LOG_BYTES)
        .await
        .and_then(|text| loader_map::loader_from_game_log(&text))
    {
        return pick;
    }

    let options = read_text(game_dir, &game_dir.join("options.txt"), MAX_OPTIONS_BYTES).await;
    LoaderPick {
        game_version: options
            .as_deref()
            .and_then(version_from_options)
            .map(str::to_string),
        ..LoaderPick::vanilla()
    }
}

async fn last_played(game_dir: &Path) -> Option<DateTime<Utc>> {
    tokio::fs::metadata(game_dir.join("logs").join("latest.log"))
        .await
        .ok()?
        .modified()
        .ok()
        .map(DateTime::from)
}

async fn separate_instances(root: &LauncherRoot) -> Vec<(PathBuf, Option<String>)> {
    let list = read_text(
        &root.root,
        &root.root.join(INSTANCE_LIST),
        MAX_INSTANCE_LIST_BYTES,
    )
    .await
    .and_then(|text| serde_json::from_str::<Value>(&text).ok());

    let Some(entries) = list
        .as_ref()
        .and_then(|list| list.get("instances"))
        .and_then(Value::as_array)
    else {
        warn!("LabyMod's instance list is unreadable, using the instance folders instead");
        return scan::all_dirs(&root.instances_dir)
            .await
            .into_iter()
            .map(|dir| (dir, None))
            .collect();
    };

    entries
        .iter()
        .filter(|entry| entry.get("separateGameDirectory") == Some(&Value::Bool(true)))
        .filter_map(|entry| {
            let uid = safe_file_component(entry.get("uid")?.as_str()?).ok()?;
            let name = entry
                .get("name")
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|name| !name.is_empty())
                .map(str::to_string);
            Some((root.instances_dir.join(uid), name))
        })
        .collect()
}

async fn instance_game_dir(root: &LauncherRoot, dir: &Path) -> Option<PathBuf> {
    for name in INSTANCE_GAME_DIRS {
        let candidate = dir.join(name);
        if is_dir(&candidate).await
            && resolves_inside(&root.root, &candidate)
            && has_any(&candidate, GAME_DIR_MARKERS).await
        {
            return Some(candidate);
        }
    }
    None
}

async fn launcher_folders(root: &LauncherRoot) -> Vec<GameFolder> {
    let mut folders: Vec<GameFolder> = Vec::new();

    for (dir, name) in separate_instances(root).await {
        if folders.iter().any(|folder| folder.dir == dir) {
            continue;
        }
        if let Some(game_dir) = instance_game_dir(root, &dir).await {
            folders.push(GameFolder {
                name,
                pick: last_run(&game_dir).await,
                game_dir,
                dir,
            });
        }
    }

    folders
}

async fn shared_folders(root: &Path) -> Vec<GameFolder> {
    let last = last_run(root).await;
    let mut folders: Vec<GameFolder> = Vec::new();

    for dir in scan::all_dirs(&root.join("versions")).await {
        let id = folder_name(&dir);
        if !id.to_ascii_lowercase().contains("labymod") {
            continue;
        }
        let version = releases::named_in(&id).map(str::to_string);
        let known = version == last.game_version
            || folders
                .iter()
                .any(|folder| folder.pick.game_version == version);
        if version.is_some() && !known {
            folders.push(GameFolder {
                dir,
                game_dir: root.to_path_buf(),
                name: None,
                pick: LoaderPick {
                    game_version: version,
                    ..LoaderPick::vanilla()
                },
            });
        }
    }

    if last.game_version.is_some() || folders.is_empty() {
        folders.insert(
            0,
            GameFolder {
                dir: root.to_path_buf(),
                game_dir: root.to_path_buf(),
                name: None,
                pick: last,
            },
        );
    }

    folders
}

async fn game_folders(root: &LauncherRoot) -> Vec<GameFolder> {
    if exists(&root.root.join(INSTANCE_LIST)).await {
        launcher_folders(root).await
    } else {
        shared_folders(&root.root).await
    }
}

async fn describe(root: &LauncherRoot, folder: GameFolder) -> ExternalInstance {
    let GameFolder {
        dir,
        game_dir,
        name,
        pick,
    } = folder;

    let name = name.unwrap_or_else(|| match pick.game_version.as_deref() {
        Some(version) => format!("{} {}", DATA_DIR, version),
        None => DATA_DIR.to_string(),
    });

    let mut reference = ExternalInstanceRef::new(root, &dir, name);
    reference.last_played = last_played(&game_dir).await;
    reference.set_loader(pick.loader, pick.loader_version);
    reference.game_version = pick.game_version;
    if reference.game_version.is_none() {
        reference.mark_unsupported(UnsupportedReason::NoGameVersion);
    }

    ExternalInstance {
        jar_filter: Some(is_own_jar),
        ..ExternalInstance::new(reference, game_dir)
    }
}

#[async_trait]
impl LauncherAdapter for LabyModAdapter {
    fn kind(&self) -> ExternalLauncher {
        ExternalLauncher::LabyMod
    }

    fn candidate_roots(&self) -> Vec<PathBuf> {
        let mut roots: Vec<PathBuf> = [dirs::data_dir(), dirs::config_dir()]
            .into_iter()
            .flatten()
            .map(|base| base.join(DATA_DIR))
            .collect();
        if let Some(home) = dirs::home_dir() {
            let flatpak = home.join(".var").join("app").join("net.labymod.LabyMod");
            roots.push(flatpak.join("data").join(DATA_DIR));
            roots.push(flatpak.join("config").join(DATA_DIR));
        }
        roots.push(get_default_minecraft_dir());
        roots
    }

    async fn probe(&self, root: &Path) -> Option<LauncherRoot> {
        let instances_dir = if exists(&root.join(INSTANCE_LIST)).await {
            root.join("instances")
        } else if has_any(root, SHARED_DIR_MARKERS).await && has_any(root, GAME_DIR_MARKERS).await {
            root.to_path_buf()
        } else {
            return None;
        };

        Some(LauncherRoot {
            launcher: ExternalLauncher::LabyMod,
            root: root.to_path_buf(),
            instances_dir,
        })
    }

    fn instance_markers(&self) -> &'static [&'static str] {
        &[]
    }

    async fn list_instances(&self, root: &LauncherRoot) -> Result<Vec<ExternalInstanceRef>> {
        let mut refs = Vec::new();
        for folder in game_folders(root).await {
            refs.push(describe(root, folder).await.reference);
        }
        Ok(refs)
    }

    async fn count_instances(&self, root: &LauncherRoot) -> usize {
        game_folders(root).await.len()
    }

    async fn read_instance(&self, root: &LauncherRoot, dir: &Path) -> Result<ExternalInstance> {
        let folder = game_folders(root)
            .await
            .into_iter()
            .find(|folder| folder.dir == dir)
            .ok_or_else(|| {
                AppError::Other(format!("'{}' is not a LabyMod instance", dir.display()))
            })?;

        Ok(describe(root, folder).await)
    }
}
