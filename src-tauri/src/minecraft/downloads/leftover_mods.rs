use super::mod_resolver::TargetMod;
use crate::error::Result;
use crate::utils::mod_config::read_forge_mod_names;
use crate::utils::trash_utils::move_path_to_trash;
use log::{info, warn};
use std::collections::HashSet;
use std::path::{Path, PathBuf};

const OWN_MOD_PREFIX: &str = "nrc-";

pub async fn find(target_mods: &[TargetMod], mods_dir: &Path) -> Result<Vec<PathBuf>> {
    let (target_mods, mods_dir) = (target_mods.to_vec(), mods_dir.to_path_buf());
    let leftovers = tokio::task::spawn_blocking(move || find_in(&target_mods, &mods_dir)).await??;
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

fn find_in(target_mods: &[TargetMod], mods_dir: &Path) -> std::io::Result<Vec<PathBuf>> {
    let mut jars = jars_in(mods_dir)?;
    jars.retain(|jar| target_mods.iter().all(|target| target.cache_path != *jar));
    if jars.is_empty() {
        return Ok(jars);
    }
    let own_mods: HashSet<String> = target_mods
        .iter()
        .filter(|target| target.filename.starts_with(OWN_MOD_PREFIX))
        .flat_map(|target| read_forge_mod_names(&target.cache_path).unwrap_or_default())
        .collect();
    jars.retain(|jar| {
        target_mods.iter().any(|target| jar.ends_with(&target.filename)) || holds_only(jar, &own_mods)
    });
    Ok(jars)
}

fn jars_in(mods_dir: &Path) -> std::io::Result<Vec<PathBuf>> {
    let entries = match std::fs::read_dir(mods_dir) {
        Ok(entries) => entries,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(e),
    };
    Ok(entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.extension().is_some_and(|extension| extension == "jar") && path.is_file())
        .collect())
}

fn holds_only(jar: &Path, own_mods: &HashSet<String>) -> bool {
    if own_mods.is_empty() {
        return false;
    }
    let names = read_forge_mod_names(jar).unwrap_or_default();
    !names.is_empty() && names.iter().all(|name| own_mods.contains(name))
}
