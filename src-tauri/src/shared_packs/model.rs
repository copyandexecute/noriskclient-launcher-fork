use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::state::profile_state::{Mod, ModSource};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SharedPlatform {
    Modrinth,
    CurseForge,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SharedMod {
    pub platform: SharedPlatform,
    pub project_id: String,
    pub version_id: String,
    pub file_name: String,
    pub download_url: String,
    #[serde(default)]
    pub sha1: Option<String>,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub version: Option<String>,
    #[serde(default)]
    pub game_versions: Vec<String>,
    #[serde(default)]
    pub loaders: Vec<String>,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SharedPack {
    pub id: String,
    pub name: String,
    pub game_version: String,
    pub loader: String,
    #[serde(default)]
    pub loader_version: Option<String>,
    pub mods: Vec<SharedMod>,
    pub members: Vec<SharedPackMember>,
    pub revision: i64,
    pub joined: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SharedPackMember {
    pub uuid: Uuid,
    pub name: String,
    pub accepted: bool,
    pub owner: bool,
}

type Project = (SharedPlatform, String);

#[derive(Debug, Default)]
pub struct ModChanges {
    pub removed: Vec<Uuid>,
    pub changed: Vec<Mod>,
}

impl ModChanges {
    pub fn count(&self) -> usize {
        self.removed.len() + self.changed.len()
    }
}

impl SharedMod {
    pub fn from_mod(entry: &Mod) -> Option<Self> {
        let (platform, project_id, version_id, file_name, download_url, sha1) = match &entry.source {
            ModSource::Modrinth { project_id, version_id, file_name, download_url, file_hash_sha1 } => {
                (SharedPlatform::Modrinth, project_id, version_id, file_name, download_url, file_hash_sha1)
            }
            ModSource::CurseForge { project_id, file_id, file_name, download_url, file_hash_sha1, .. } => {
                (SharedPlatform::CurseForge, project_id, file_id, file_name, download_url, file_hash_sha1)
            }
            _ => return None,
        };
        Some(Self {
            platform,
            project_id: project_id.clone(),
            version_id: version_id.clone(),
            file_name: file_name.clone(),
            download_url: download_url.clone(),
            sha1: sha1.clone(),
            name: entry.display_name.clone(),
            version: entry.version.clone(),
            game_versions: entry.game_versions.clone().unwrap_or_default(),
            loaders: entry.mod_loaders.iter().map(|loader| loader.as_str().to_string()).collect(),
            enabled: entry.enabled,
        })
    }

    #[allow(deprecated)]
    pub fn to_mod(&self, id: Uuid, game_version: &str) -> Mod {
        let source = match self.platform {
            SharedPlatform::Modrinth => ModSource::Modrinth {
                project_id: self.project_id.clone(),
                version_id: self.version_id.clone(),
                file_name: self.file_name.clone(),
                download_url: self.download_url.clone(),
                file_hash_sha1: self.sha1.clone(),
            },
            SharedPlatform::CurseForge => ModSource::CurseForge {
                project_id: self.project_id.clone(),
                file_id: self.version_id.clone(),
                file_name: self.file_name.clone(),
                download_url: self.download_url.clone(),
                file_hash_sha1: self.sha1.clone(),
                file_fingerprint: None,
            },
        };
        let foreign_version = !self.game_versions.is_empty() && !self.game_versions.iter().any(|v| v == game_version);
        let mut entry = Mod {
            id,
            source,
            enabled: self.enabled,
            display_name: self.name.clone(),
            version: self.version.clone(),
            game_versions: (!self.game_versions.is_empty()).then(|| self.game_versions.clone()),
            file_name_override: None,
            associated_loader: None,
            mod_loaders: Vec::new(),
            modpack_origin: None,
            updates_enabled: true,
            force_include_versions: if foreign_version { vec![game_version.to_string()] } else { Vec::new() },
            extra: Default::default(),
        };
        entry.set_loader_names(&self.loaders);
        entry
    }

    fn project(&self) -> Project {
        (self.platform, self.project_id.clone())
    }

    fn is_same_as(&self, other: &Self) -> bool {
        self.version_id == other.version_id && self.enabled == other.enabled
    }
}

pub fn shared_mods(mods: &[Mod]) -> Vec<SharedMod> {
    let mut seen = HashSet::new();
    mods.iter()
        .filter_map(SharedMod::from_mod)
        .filter(|entry| seen.insert(entry.project()))
        .collect()
}

fn by_project(mods: &[SharedMod]) -> HashMap<Project, &SharedMod> {
    mods.iter().map(|entry| (entry.project(), entry)).collect()
}

fn is_unchanged(before: Option<&&SharedMod>, now: Option<&&SharedMod>) -> bool {
    match (before, now) {
        (Some(before), Some(now)) => before.is_same_as(now),
        (None, None) => true,
        _ => false,
    }
}

pub fn same_mods(a: &[SharedMod], b: &[SharedMod]) -> bool {
    let (a, b) = (by_project(a), by_project(b));
    a.len() == b.len() && a.iter().all(|(project, entry)| is_unchanged(Some(entry), b.get(project)))
}

pub fn merge(base: &[SharedMod], local: &[SharedMod], remote: &[SharedMod]) -> Vec<SharedMod> {
    let (base_by, local_by, remote_by) = (by_project(base), by_project(local), by_project(remote));
    let mut merged = Vec::new();
    for entry in remote {
        let project = entry.project();
        let changed_here = !is_unchanged(base_by.get(&project), local_by.get(&project));
        let changed_there = !is_unchanged(base_by.get(&project), Some(&entry));
        if changed_here && !changed_there {
            merged.extend(local_by.get(&project).map(|entry| (*entry).clone()));
        } else {
            merged.push(entry.clone());
        }
    }
    let added_here = |entry: &&SharedMod| {
        let project = entry.project();
        !remote_by.contains_key(&project) && !base_by.contains_key(&project)
    };
    merged.extend(local.iter().filter(added_here).cloned());
    merged
}

pub fn changes_for(mods: &[Mod], wanted: &[SharedMod], game_version: &str) -> ModChanges {
    let wanted_by = by_project(wanted);
    let mut present = HashSet::new();
    let mut changes = ModChanges::default();
    for entry in mods {
        let Some(shared) = SharedMod::from_mod(entry) else { continue };
        let project = shared.project();
        match wanted_by.get(&project) {
            None => changes.removed.push(entry.id),
            Some(_) if present.contains(&project) => {}
            Some(wanted) if wanted.version_id == shared.version_id => {
                if wanted.enabled != shared.enabled {
                    changes.changed.push(Mod { enabled: wanted.enabled, ..entry.clone() });
                }
            }
            Some(wanted) => changes.changed.push(wanted.to_mod(entry.id, game_version)),
        }
        present.insert(project);
    }
    changes.changed.extend(
        wanted
            .iter()
            .filter(|entry| !present.contains(&entry.project()))
            .map(|entry| entry.to_mod(Uuid::new_v4(), game_version)),
    );
    changes
}
