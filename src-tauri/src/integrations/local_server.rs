use crate::config::{ProjectDirsExt, LAUNCHER_DIRECTORY};
use crate::error::{AppError, Result};
use crate::integrations::fabric_manifest::FabricManifest;
use crate::minecraft::api::fabric_api::FabricApi;
use crate::minecraft::api::mc_api::MinecraftApiService;
use crate::minecraft::downloads::java_download::JavaDownloadService;
use crate::minecraft::downloads::mod_downloader::ModDownloadService;
use crate::minecraft::dto::piston_meta::PistonMeta;
use crate::minecraft::dto::JavaDistribution;
use crate::state::profile_state::{ModLoader, Profile};
use crate::state::state_manager::State;
use crate::utils::download_utils::{DownloadConfig, DownloadUtils};
use crate::utils::export_utils::{
    locate_mod_jar, mod_file_name, relative_zip_path, resolve_export_loader_version,
    select_export_files, ExportMode,
};
use log::info;
use sanitize_filename::sanitize;
use serde::Serialize;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use tokio::fs;
use uuid::Uuid;

const SERVER_JAR: &str = "server.jar";
const PLACED_MODS_FILE: &str = "launcher-mods.json";
const LOCAL_MOD_DIRS: [&str; 2] = ["mods", "custom_mods"];

#[derive(Debug, Serialize)]
pub struct LocalServer {
    pub path: PathBuf,
    pub mods: usize,
    pub client_only_mods: usize,
}

pub async fn create_local_server(profile_id: Uuid) -> Result<LocalServer> {
    let state = State::get().await?;
    let profile = state.profile_manager.get_profile(profile_id).await?;
    if !matches!(profile.loader, ModLoader::Vanilla | ModLoader::Fabric) {
        return Err(AppError::Other(format!(
            "A local server cannot be created for {} yet",
            profile.loader.as_str()
        )));
    }

    let instance = state.profile_manager.get_profile_instance_path(profile_id).await?;
    let server = LAUNCHER_DIRECTORY
        .root_dir()
        .join("servers")
        .join(server_folder_name(&profile.name, profile_id));
    info!("Creating a local server of profile {} in {}", profile_id, server.display());
    fs::create_dir_all(&server).await?;

    let game = game_version_meta(&profile.game_version).await?;
    download_server_jar(&state, &profile, &game, &server.join(SERVER_JAR)).await?;

    let jars = match profile.loader {
        ModLoader::Vanilla => BTreeMap::new(),
        _ => profile_mod_jars(&state, &profile, &instance).await?,
    };
    let (mods, client_only) = split_client_only(jars).await;
    place_mods(&server, &mods).await?;
    copy_missing_configs(&instance, &server).await?;

    let java = JavaDownloadService::new()
        .get_or_download_java(
            game.java_version.major_version as u32,
            &JavaDistribution::Zulu,
            Some(&game.java_version.component),
        )
        .await?;
    write_start_script(&server, &java, profile.settings.memory.max).await?;

    Ok(LocalServer {
        path: server,
        mods: mods.len(),
        client_only_mods: client_only,
    })
}

pub fn server_folder_name(profile_name: &str, profile_id: Uuid) -> String {
    let id = profile_id.simple().to_string();
    format!("{}-{}", sanitize(profile_name), &id[..8])
}

async fn game_version_meta(game_version: &str) -> Result<PistonMeta> {
    let api = MinecraftApiService::new();
    let manifest = api.get_version_manifest().await?;
    let version = manifest
        .versions
        .iter()
        .find(|version| version.id == game_version)
        .ok_or_else(|| AppError::VersionNotFound(game_version.to_string()))?;
    api.get_piston_meta(&version.url).await
}

async fn download_server_jar(
    state: &State,
    profile: &Profile,
    game: &PistonMeta,
    target: &Path,
) -> Result<()> {
    let config = DownloadConfig::new().with_force_overwrite(true);
    if profile.loader == ModLoader::Fabric {
        let loader_version = resolve_export_loader_version(state, profile, "a local server").await?;
        let url = FabricApi::new()
            .server_jar_url(&profile.game_version, &loader_version)
            .await?;
        return DownloadUtils::download_file(&url, target, config).await;
    }

    let server = game.downloads.server.as_ref().ok_or_else(|| {
        AppError::Other(format!("Minecraft {} has no server", profile.game_version))
    })?;
    DownloadUtils::download_file(&server.url, target, config.with_sha1(server.sha1.clone())).await
}

async fn profile_mod_jars(
    state: &State,
    profile: &Profile,
    instance: &Path,
) -> Result<BTreeMap<String, PathBuf>> {
    let concurrency = state.config_manager.get_config().await.concurrent_downloads;
    ModDownloadService::with_concurrency(concurrency)
        .download_mods_to_cache(profile)
        .await?;

    let mut jars = own_mod_jars(instance).await?;
    let mut missing = Vec::new();
    for entry in profile.mods.iter().filter(|entry| entry.enabled) {
        let name = mod_file_name(entry)
            .unwrap_or_else(|| entry.display_name.clone().unwrap_or_else(|| entry.id.to_string()));
        match locate_mod_jar(state, profile, instance, &name).await {
            Some(path) => {
                jars.insert(name, path);
            }
            None => missing.push(name),
        }
    }
    if missing.is_empty() {
        return Ok(jars);
    }
    Err(AppError::Other(format!("The files of these mods are missing: {}", missing.join(", "))))
}

pub async fn own_mod_jars(instance: &Path) -> Result<BTreeMap<String, PathBuf>> {
    let mut jars = BTreeMap::new();
    for dir in LOCAL_MOD_DIRS.map(|dir| instance.join(dir)) {
        if !dir.is_dir() {
            continue;
        }
        let mut entries = fs::read_dir(dir).await?;
        while let Some(entry) = entries.next_entry().await? {
            let name = entry.file_name().to_string_lossy().into_owned();
            if name.ends_with(".jar") && entry.path().is_file() {
                jars.insert(name, entry.path());
            }
        }
    }
    Ok(jars)
}

async fn split_client_only(jars: BTreeMap<String, PathBuf>) -> (BTreeMap<String, PathBuf>, usize) {
    let total = jars.len();
    let mut kept = BTreeMap::new();
    for (name, path) in jars {
        let manifest = FabricManifest::read(&path).await;
        if !manifest.is_some_and(|manifest| manifest.is_client_only()) {
            kept.insert(name, path);
        }
    }
    let left_out = total - kept.len();
    (kept, left_out)
}

pub async fn place_mods(server: &Path, mods: &BTreeMap<String, PathBuf>) -> Result<()> {
    let folder = server.join("mods");
    let list = server.join(PLACED_MODS_FILE);
    fs::create_dir_all(&folder).await?;

    let placed_before: Vec<String> = match fs::read(&list).await {
        Ok(bytes) => serde_json::from_slice(&bytes).unwrap_or_default(),
        Err(_) => Vec::new(),
    };
    for name in placed_before.iter().filter(|name| !mods.contains_key(*name)) {
        let is_file_name = Path::new(name).file_name().is_some_and(|file| file == name.as_str());
        let jar = folder.join(name);
        if is_file_name && jar.is_file() {
            fs::remove_file(jar).await?;
        }
    }

    for (name, source) in mods {
        fs::copy(source, folder.join(name)).await?;
    }
    fs::write(list, serde_json::to_vec_pretty(&mods.keys().collect::<Vec<_>>())?).await?;
    Ok(())
}

pub async fn copy_missing_configs(instance: &Path, server: &Path) -> Result<()> {
    let config = instance.join("config");
    if !config.is_dir() {
        return Ok(());
    }
    for source in select_export_files(instance, Some(&vec![config]), ExportMode::Normal).await? {
        let Some(relative) = relative_zip_path(instance, &source) else {
            continue;
        };
        let target = server.join(relative);
        if target.exists() {
            continue;
        }
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent).await?;
        }
        fs::copy(&source, &target).await?;
    }
    Ok(())
}

pub fn unix_start_script(java: &str, memory_mb: u32) -> String {
    let java = java.replace('\'', r"'\''");
    format!("#!/bin/sh\ncd \"$(dirname \"$0\")\" || exit 1\n'{java}' -Xmx{memory_mb}M -jar {SERVER_JAR} nogui\n")
}

pub fn windows_start_script(java: &str, memory_mb: u32) -> String {
    let java = java.replace("javaw.exe", "java.exe").replace('%', "%%");
    format!(
        "@echo off\r\nchcp 65001 >nul\r\ncd /d \"%~dp0\"\r\n\"{java}\" -Xmx{memory_mb}M -jar {SERVER_JAR} nogui\r\npause\r\n"
    )
}

async fn write_start_script(server: &Path, java: &Path, memory_mb: u32) -> Result<()> {
    let java = java.to_string_lossy();
    if cfg!(windows) {
        fs::write(server.join("start.bat"), windows_start_script(&java, memory_mb)).await?;
        return Ok(());
    }

    let script = server.join(if cfg!(target_os = "macos") { "start.command" } else { "start.sh" });
    fs::write(&script, unix_start_script(&java, memory_mb)).await?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&script, std::fs::Permissions::from_mode(0o755)).await?;
    }
    Ok(())
}
