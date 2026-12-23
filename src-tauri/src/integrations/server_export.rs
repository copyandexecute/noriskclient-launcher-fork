use crate::error::{AppError, Result};
use crate::minecraft::downloads::mod_downloader::ModDownloadService;
use crate::state::profile_state::Profile;
use crate::state::state_manager::State;
use crate::utils::export_utils::{
    is_in_managed_mod_dir, locate_mod_jar, mod_file_name, override_zip_path, relative_zip_path,
    select_export_files, write_export_archive, ExportEntry, ExportMode, OVERRIDES_DIR_NAME,
};
use log::info;
use std::collections::BTreeMap;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use tokio::fs;
use uuid::Uuid;

const LOCAL_MOD_DIRS: [&str; 2] = ["mods", "custom_mods"];

pub async fn export_profile_to_server_zip(
    profile_id: Uuid,
    output_path: PathBuf,
    include_files: Option<Vec<PathBuf>>,
) -> Result<PathBuf> {
    info!("Exporting profile {} as a server zip", profile_id);

    let state = State::get().await?;
    let profile = state.profile_manager.get_profile(profile_id).await?;
    let instance_path = state
        .profile_manager
        .get_profile_instance_path(profile_id)
        .await?;

    let concurrency = state.config_manager.get_config().await.concurrent_downloads;
    ModDownloadService::with_concurrency(concurrency)
        .download_mods_to_cache(&profile)
        .await?;

    let mut files = local_mod_jars(&instance_path).await?;
    add_profile_mods(&state, &profile, &instance_path, &mut files).await?;
    for path in select_export_files(&instance_path, include_files.as_ref(), ExportMode::Normal).await? {
        if let Some(zip_path) = relative_zip_path(&instance_path, &path).and_then(|rel| server_zip_path(&rel)) {
            files.entry(zip_path).or_insert(path);
        }
    }

    let entries = files
        .into_iter()
        .map(|(zip_path, source_path)| ExportEntry { source_path, zip_path })
        .collect();
    write_export_archive(&state, profile_id, &output_path, entries, Vec::new()).await?;
    Ok(output_path)
}

pub fn server_zip_path(rel_path: &str) -> Option<String> {
    if is_in_managed_mod_dir(rel_path) || rel_path.ends_with(".disabled") {
        return None;
    }
    override_zip_path(rel_path)?
        .strip_prefix(OVERRIDES_DIR_NAME)?
        .strip_prefix('/')
        .map(str::to_string)
}

pub async fn local_mod_jars(instance_path: &Path) -> Result<BTreeMap<String, PathBuf>> {
    let mut jars = BTreeMap::new();
    for dir in LOCAL_MOD_DIRS {
        let mut entries = match fs::read_dir(instance_path.join(dir)).await {
            Ok(entries) => entries,
            Err(e) if e.kind() == ErrorKind::NotFound => continue,
            Err(e) => return Err(AppError::Io(e)),
        };
        while let Some(entry) = entries.next_entry().await? {
            let name = entry.file_name().to_string_lossy().into_owned();
            if name.ends_with(".jar") && entry.path().is_file() {
                jars.insert(format!("mods/{}", name), entry.path());
            }
        }
    }
    Ok(jars)
}

async fn add_profile_mods(
    state: &State,
    profile: &Profile,
    instance_path: &Path,
    files: &mut BTreeMap<String, PathBuf>,
) -> Result<()> {
    let mut missing = Vec::new();
    for mod_info in profile.mods.iter().filter(|m| m.enabled) {
        let Some(filename) = mod_file_name(mod_info) else {
            missing.push(mod_info.display_name.clone().unwrap_or_else(|| mod_info.id.to_string()));
            continue;
        };
        match locate_mod_jar(state, profile, instance_path, &filename).await {
            Some(path) => {
                files.insert(format!("mods/{}", filename), path);
            }
            None => missing.push(filename),
        }
    }

    if missing.is_empty() {
        return Ok(());
    }
    Err(AppError::Other(format!("The files of these mods are missing: {}", missing.join(", "))))
}
