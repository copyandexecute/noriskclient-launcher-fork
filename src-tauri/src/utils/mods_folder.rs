use crate::error::{AppError, Result};
use crate::minecraft::downloads::copied_mods;
use crate::utils::export_utils::DISABLED_SUFFIX;
use crate::utils::mod_config::read_mod_ids;
use log::warn;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FolderMod {
    pub path: PathBuf,
    pub file_name: String,
    pub ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SwitchedOffFile {
    pub jar: String,
    pub parked: String,
}

pub fn list(mod_dirs: &[PathBuf]) -> Vec<FolderMod> {
    let mut mods: Vec<FolderMod> = mod_dirs.iter().flat_map(|dir| jars_in(dir)).collect();
    mods.sort_by(|a, b| a.path.cmp(&b.path));
    mods
}

fn jars_in(dir: &Path) -> Vec<FolderMod> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let copied = copied_mods::names(dir);
    entries
        .flatten()
        .filter_map(|entry| {
            let path = entry.path();
            let file_name = entry.file_name().into_string().ok()?;
            (is_jar_name(&file_name) && !copied.contains(&file_name) && path.is_file()).then(|| {
                let ids = read_mod_ids(&path).unwrap_or_else(|e| {
                    warn!("Could not read the mod ids of {}: {}", path.display(), e);
                    Vec::new()
                });
                FolderMod { path, file_name, ids }
            })
        })
        .collect()
}

pub fn switch_off(jar: &Path) -> Result<SwitchedOffFile> {
    let name = jar
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or_else(|| AppError::Other(format!("Not a mod file: {}", jar.display())))?;
    let parked = free_parked_name(jar, name);
    fs::rename(jar, jar.with_file_name(&parked)).map_err(AppError::Io)?;
    Ok(SwitchedOffFile { jar: name.to_string(), parked })
}

fn free_parked_name(jar: &Path, name: &str) -> String {
    let stem = &name[..name.len().saturating_sub(".jar".len())];
    let mut parked = format!("{name}{DISABLED_SUFFIX}");
    let mut copy = 2;
    while jar.with_file_name(&parked).exists() {
        parked = format!("{stem} ({copy}).jar{DISABLED_SUFFIX}");
        copy += 1;
    }
    parked
}

pub fn switch_on(mod_dirs: &[PathBuf], file: &SwitchedOffFile) -> Result<()> {
    let is_ours = is_jar_name(&file.jar) && file.parked.strip_suffix(DISABLED_SUFFIX).is_some_and(is_jar_name);
    let dir = mod_dirs
        .iter()
        .find(|dir| is_ours && dir.join(&file.parked).is_file())
        .ok_or_else(|| AppError::Other(format!("{} is not in the mods folder anymore", file.parked)))?;
    let jar = dir.join(&file.jar);
    if jar.exists() {
        return Err(AppError::Other(format!("{} is in the mods folder already", file.jar)));
    }
    fs::rename(dir.join(&file.parked), jar).map_err(AppError::Io)
}

fn is_jar_name(name: &str) -> bool {
    let is_plain = Path::new(name).file_name().is_some_and(|file| file == name);
    is_plain && name.to_ascii_lowercase().ends_with(".jar")
}
