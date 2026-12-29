use super::mod_resolver::TargetMod;
use crate::error::Result;
use crate::utils::mod_config::read_forge_mod_names;
use crate::utils::trash_utils::move_path_to_trash;
use log::{info, warn};
use std::collections::HashSet;
use std::path::{Path, PathBuf};

const OWN_MOD_PREFIX: &str = "nrc-";

pub struct ModJar {
    path: PathBuf,
    names: Vec<String>,
}

pub fn read_jars(mods_dir: &Path) -> std::io::Result<Vec<ModJar>> {
    let entries = match std::fs::read_dir(mods_dir) {
        Ok(entries) => entries,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(e),
    };
    Ok(entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.extension().is_some_and(|extension| extension == "jar") && path.is_file())
        .map(|path| ModJar { names: read_forge_mod_names(&path).unwrap_or_default(), path })
        .collect())
}

pub async fn remove(target_mods: &[TargetMod], jars: Vec<ModJar>) -> Result<()> {
    let target_mods = target_mods.to_vec();
    for jar in tokio::task::spawn_blocking(move || find(&target_mods, jars)).await? {
        match move_path_to_trash(&jar, Some("managed_mods")).await {
            Ok(_) => info!("Moved leftover pack mod to trash: {}", jar.display()),
            Err(e) => warn!("Could not remove leftover pack mod {}: {}", jar.display(), e),
        }
    }
    Ok(())
}

pub fn find(target_mods: &[TargetMod], mut jars: Vec<ModJar>) -> Vec<PathBuf> {
    jars.retain(|jar| jar.path.exists() && target_mods.iter().all(|target| target.cache_path != jar.path));
    if jars.is_empty() {
        return Vec::new();
    }
    let own_mods: HashSet<String> = target_mods
        .iter()
        .filter(|target| target.filename.starts_with(OWN_MOD_PREFIX))
        .flat_map(|target| read_forge_mod_names(&target.cache_path).unwrap_or_default())
        .collect();
    let is_leftover = |jar: &ModJar| {
        let holds_only_own_mods = !jar.names.is_empty() && jar.names.iter().all(|name| own_mods.contains(name));
        holds_only_own_mods || target_mods.iter().any(|target| jar.path.ends_with(&target.filename))
    };
    jars.into_iter().filter(is_leftover).map(|jar| jar.path).collect()
}
