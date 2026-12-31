use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use log::{debug, info};
use serde::de::DeserializeOwned;
use serde::Serialize;

use crate::config::{ProjectDirsExt, LAUNCHER_DIRECTORY};
use crate::error::Result;
use crate::utils::file_utils::{remove_matching_older_than, write_atomic_sync};

pub const AUTH: &str = "auth";
pub const DISCORD: &str = "discord";
pub const GAME_SESSIONS: &str = "game-sessions";
pub const MOD_INSTALLS: &str = "mod-installs";

const UNREADABLE_GRACE: Duration = Duration::from_secs(60);
const LEFTOVER_AGE: Duration = Duration::from_secs(60 * 60);

pub fn folder(name: &str) -> PathBuf {
    LAUNCHER_DIRECTORY.meta_dir().join(name)
}

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |since| since.as_millis() as u64)
}

pub fn is_expired(timestamp_ms: u64, lifetime: Duration) -> bool {
    u128::from(now_ms().saturating_sub(timestamp_ms)) > lifetime.as_millis()
}

pub fn json_files(dir: &Path, prefix: &str) -> Vec<PathBuf> {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return Vec::new();
    };
    entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| file_name(path).starts_with(prefix) && file_name(path).ends_with(".json"))
        .collect()
}

pub fn read<T: DeserializeOwned>(path: &Path) -> Option<T> {
    let bytes = std::fs::read(path).ok()?;
    match serde_json::from_slice(&bytes) {
        Ok(value) => Some(value),
        Err(e) => {
            debug!("Ignoring an unreadable {}: {e}", path.display());
            if age(path).is_some_and(|age| age > UNREADABLE_GRACE) {
                remove(path);
            }
            None
        }
    }
}

pub fn write<T: Serialize>(path: &Path, value: &T) -> Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    write_atomic_sync(path, &serde_json::to_vec(value)?)
}

pub fn remove(path: &Path) {
    if let Err(e) = std::fs::remove_file(path) {
        debug!("Could not remove {}: {e}", path.display());
    }
}

pub async fn remove_leftovers() {
    let mut dirs = vec![folder(AUTH), folder(DISCORD), folder(GAME_SESSIONS)];
    dirs.extend(subfolders(&folder(MOD_INSTALLS)));
    let mut removed = 0;
    for dir in dirs {
        removed += remove_leftovers_in(&dir, LEFTOVER_AGE).await;
    }
    if removed > 0 {
        info!("Removed {removed} file(s) left over from earlier games");
    }
}

pub async fn remove_leftovers_in(dir: &Path, max_age: Duration) -> u32 {
    remove_matching_older_than(dir, max_age, is_leftover).await
}

pub fn subfolders(dir: &Path) -> Vec<PathBuf> {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir()))
        .map(|entry| entry.path())
        .collect()
}

fn is_leftover(path: &Path) -> bool {
    let name = file_name(path);
    name.ends_with(".tmp")
        || name.starts_with(".tmp")
        || name.ends_with(".failed")
        || (name.starts_with("client.") && name.ends_with(".json"))
}

fn file_name(path: &Path) -> &str {
    path.file_name().and_then(|name| name.to_str()).unwrap_or_default()
}

fn age(path: &Path) -> Option<Duration> {
    std::fs::metadata(path).ok()?.modified().ok()?.elapsed().ok()
}
