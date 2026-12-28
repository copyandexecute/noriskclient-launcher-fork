use super::mod_resolver::TargetMod;
use crate::error::Result;
use crate::utils::trash_utils::move_path_to_trash;
use log::{info, warn};
use std::path::{Path, PathBuf};
use tokio::fs;

const NORISK_PREFIX: &str = "nrc-";

pub async fn find(target_mods: &[TargetMod], mods_dir: &Path) -> Result<Vec<PathBuf>> {
    let mut leftovers = Vec::new();
    if !fs::try_exists(mods_dir).await? {
        return Ok(leftovers);
    }
    let mut entries = fs::read_dir(mods_dir).await?;
    while let Some(entry) = entries.next_entry().await? {
        let path = entry.path();
        if path.is_file() && target_mods.iter().any(|target| is_leftover_of(&path, target)) {
            leftovers.push(path);
        }
    }
    Ok(leftovers)
}

pub async fn remove(target_mods: &[TargetMod], mods_dir: &Path) -> Result<()> {
    for jar in find(target_mods, mods_dir).await? {
        match move_path_to_trash(&jar, Some("managed_mods")).await {
            Ok(_) => info!("Moved leftover pack mod to trash: {}", jar.display()),
            Err(e) => warn!("Could not remove leftover pack mod {}: {}", jar.display(), e),
        }
    }
    Ok(())
}

fn is_leftover_of(jar: &Path, target: &TargetMod) -> bool {
    let Some(name) = jar.file_name().and_then(|name| name.to_str()) else {
        return false;
    };
    if jar == target.cache_path {
        return false;
    }
    let artifact = norisk_artifact(name);
    name == target.filename || (artifact.is_some() && artifact == norisk_artifact(&target.filename))
}

fn norisk_artifact(filename: &str) -> Option<&str> {
    let stem = filename.strip_suffix(".jar")?;
    let version_start = stem
        .match_indices('-')
        .map(|(dash, _)| dash)
        .find(|dash| stem[dash + 1..].starts_with(|c: char| c.is_ascii_digit()))?;
    let artifact = &stem[..version_start];
    artifact.starts_with(NORISK_PREFIX).then_some(artifact)
}
