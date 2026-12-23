use super::super::adapter::{exists, first_existing, is_dir, LauncherAdapter};
use super::super::loader_map;
use super::super::model::*;
use super::super::resolve::discover_jars;
use crate::error::{AppError, Result};
use crate::state::profile_state::ModLoader;
use async_trait::async_trait;
use serde::de::DeserializeOwned;
use serde::Deserialize;
use std::io::Read;
use std::path::{Path, PathBuf};

const MARKERS: &[&str] = &["bin/version.json", "bin/modpack.jar"];
const MAX_JSON_BYTES: u64 = 4 * 1024 * 1024;
const OLDEST_FORGE: [u32; 3] = [1, 7, 10];
const LOADER_LIBRARIES: &[(&str, ModLoader)] = &[
    ("net.fabricmc:fabric-loader:", ModLoader::Fabric),
    ("org.quiltmc:quilt-loader:", ModLoader::Quilt),
    ("net.minecraftforge:forge:", ModLoader::Forge),
    ("net.minecraftforge:minecraftforge:", ModLoader::Forge),
    ("net.minecraftforge:fmlloader:", ModLoader::Forge),
];

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct PackCache {
    display_name: Option<String>,
    minecraft: Option<String>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct VersionJson {
    #[serde(default)]
    id: String,
    inherits_from: Option<String>,
    #[serde(default)]
    libraries: Vec<Library>,
}

#[derive(Deserialize)]
struct Library {
    name: String,
}

struct DetectedVersion {
    game_version: Option<String>,
    loader: Option<(ModLoader, Option<String>)>,
}

impl VersionJson {
    async fn read(bin: &Path) -> Option<Self> {
        if let Some(version) = read_json(&bin.join("version.json")).await {
            return Some(version);
        }
        let jar = bin.join("modpack.jar");
        tokio::task::spawn_blocking(move || version_json_in(&jar))
            .await
            .ok()
            .flatten()
    }

    fn library_loader(&self) -> Option<(ModLoader, Option<String>)> {
        LOADER_LIBRARIES.iter().find_map(|(prefix, loader)| {
            let version = self
                .libraries
                .iter()
                .find_map(|library| library.name.strip_prefix(prefix))?;
            let version = version.split([':', '@']).next()?;
            Some((*loader, Some(version.to_string())))
        })
    }

    fn detect(&self) -> DetectedVersion {
        let named = loader_map::loader_from_vanilla_version_id(&self.id);
        let is_plain_minecraft = loader_map::is_version_like(&self.id) && !self.id.contains('-');
        let loader = self.library_loader().or(match named.loader {
            ModLoader::Vanilla => is_plain_minecraft.then_some((ModLoader::Vanilla, None)),
            loader => Some((loader, named.loader_version)),
        });
        let game_version = self
            .inherits_from
            .as_deref()
            .or(self.id.split('-').next())
            .filter(|version| loader_map::is_version_like(version))
            .map(str::to_string);
        DetectedVersion {
            game_version,
            loader,
        }
    }
}

fn version_json_in(jar: &Path) -> Option<VersionJson> {
    let mut archive = zip::ZipArchive::new(std::fs::File::open(jar).ok()?).ok()?;
    let entry = archive.by_name("version.json").ok()?;
    let mut bytes = Vec::new();
    entry.take(MAX_JSON_BYTES).read_to_end(&mut bytes).ok()?;
    serde_json::from_slice(&bytes).ok()
}

async fn read_json<T: DeserializeOwned>(path: &Path) -> Option<T> {
    let size = tokio::fs::metadata(path).await.ok()?.len();
    if size > MAX_JSON_BYTES {
        return None;
    }
    serde_json::from_slice(&tokio::fs::read(path).await.ok()?).ok()
}

fn is_older_than_oldest_forge(game_version: &str) -> bool {
    let parts: Vec<u32> = game_version
        .split('.')
        .map(|part| part.parse().unwrap_or(0))
        .collect();
    parts.as_slice() < OLDEST_FORGE.as_slice()
}

pub struct TechnicAdapter;

#[async_trait]
impl LauncherAdapter for TechnicAdapter {
    fn kind(&self) -> ExternalLauncher {
        ExternalLauncher::Technic
    }

    fn candidate_roots(&self) -> Vec<PathBuf> {
        let mut roots = Vec::new();
        if let Some(data) = dirs::data_dir() {
            roots.push(data.join(".technic"));
            roots.push(data.join("technic"));
        }
        if let Some(home) = dirs::home_dir() {
            roots.push(home.join(".technic"));
        }
        roots
    }

    async fn probe(&self, root: &Path) -> Option<LauncherRoot> {
        let instances_dir = root.join("modpacks");
        let found = exists(&root.join("installedPacks")).await && is_dir(&instances_dir).await;

        found.then(|| LauncherRoot {
            launcher: ExternalLauncher::Technic,
            root: root.to_path_buf(),
            instances_dir,
        })
    }

    fn instance_markers(&self) -> &'static [&'static str] {
        MARKERS
    }

    async fn read_instance(&self, root: &LauncherRoot, dir: &Path) -> Result<ExternalInstance> {
        let slug = folder_name(dir);
        let assets = root.root.join("assets").join("packs").join(&slug);
        let cache: PackCache = read_json(&assets.join("cache.json")).await.unwrap_or_default();
        let version = VersionJson::read(&dir.join("bin")).await.ok_or_else(|| {
            AppError::Other(format!("'{}' has no readable version.json", dir.display()))
        })?;
        let detected = version.detect();

        let name = cache
            .display_name
            .filter(|value| !value.trim().is_empty())
            .unwrap_or(slug);
        let mut reference = ExternalInstanceRef::new(root, dir, name);
        reference.game_version = detected.game_version.or(cache.minecraft);
        reference.mod_count = Some(discover_jars(dir).await.0.len());

        let mut warnings = Vec::new();
        match detected.loader {
            Some((loader, version)) => reference.set_loader(loader, version),
            None => {
                reference.mark_unsupported(UnsupportedReason::UnknownLoader);
                warnings.push(format!("unknown_loader:{}", version.id));
            }
        }

        match reference.game_version.as_deref() {
            None => reference.mark_unsupported(UnsupportedReason::NoGameVersion),
            Some(version) if is_older_than_oldest_forge(version) => {
                reference.mark_unsupported(UnsupportedReason::GameVersionTooOld)
            }
            Some(_) => {}
        }

        Ok(ExternalInstance {
            icon: first_existing([assets.join("icon.png")])
                .await
                .map(IconRef::File),
            warnings,
            ..ExternalInstance::new(reference, dir.to_path_buf())
        })
    }
}
