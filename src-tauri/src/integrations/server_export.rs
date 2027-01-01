use crate::error::{AppError, Result};
use crate::integrations::modrinth::ModrinthProject;
use crate::integrations::server_mods::{
    choose_server_mods, read_jar_facts, ServerCandidate, ServerModChoice, ServerSupport,
};
use crate::state::content_cache_state::{CacheBehaviour, ContentCacheManager};
use crate::state::profile_state::{Mod, ModSource, Profile};
use crate::state::state_manager::State;
use crate::utils::export_utils::{
    download_missing_jars, emit_export_progress, is_in_managed_mod_dir, locate_mod_jar, missing_mods,
    mod_file_name, override_zip_path, relative_zip_path, select_export_files, write_export_archive,
    write_pack_unless_missing, ExportEntry, ExportMode, ExportStep, MissingMod, PackExportOutcome,
    OVERRIDES_DIR_NAME,
};
use crate::utils::hash_utils::calculate_sha1_from_file;
use crate::utils::import_safety::mod_label;
use futures::stream::{self, StreamExt};
use log::{info, warn};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::future::Future;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tokio::fs;
use uuid::Uuid;

const LOCAL_MOD_DIRS: [&str; 2] = ["mods", "custom_mods"];
const MODS_PREFIX: &str = "mods/";
const JARS_READ_AT_ONCE: usize = 4;
const MODRINTH_TIMEOUT: Duration = Duration::from_secs(6);
const LIBRARY_CATEGORY: &str = "library";

type ServerFiles = BTreeMap<String, PathBuf>;

pub async fn export_profile_to_server_zip(
    profile_id: Uuid,
    output_path: PathBuf,
    include_files: Option<Vec<PathBuf>>,
    allow_missing_mods: bool,
    left_out_mods: Option<Vec<String>>,
) -> Result<PackExportOutcome> {
    info!("Exporting profile {} as a server zip", profile_id);

    let state = State::get().await?;
    let mut profile = state.profile_manager.get_profile(profile_id).await?;
    profile.mods.retain(|entry| entry.enabled);
    let instance_path = state
        .profile_manager
        .get_profile_instance_path(profile_id)
        .await?;

    let (mut files, missing_mods) = collect_server_files(&state, &profile, &instance_path, include_files).await?;
    let has_open_question = left_out_mods.is_none() || (!missing_mods.is_empty() && !allow_missing_mods);
    if has_open_question {
        emit_export_progress(&state, Uuid::new_v4(), profile_id, ExportStep::checking()).await?;
        let (mods, modrinth_reachable) = check_server_mods(&state.content_cache, &profile, &files).await;
        if !mods.is_empty() || !missing_mods.is_empty() || !modrinth_reachable {
            return Ok(PackExportOutcome::ReviewServerMods {
                missing_mods,
                mods,
                modrinth_reachable,
            });
        }
    }

    leave_out(&mut files, &left_out_mods.unwrap_or_default());
    let entries = files
        .into_iter()
        .map(|(zip_path, source_path)| ExportEntry { source_path, zip_path })
        .collect();
    let write_pack = write_export_archive(&state, profile_id, &output_path, entries, Vec::new());
    write_pack_unless_missing(output_path.clone(), missing_mods, allow_missing_mods, write_pack).await
}

pub fn leave_out(files: &mut ServerFiles, left_out_mods: &[String]) {
    for name in left_out_mods {
        files.remove(&format!("{MODS_PREFIX}{name}"));
    }
}

async fn collect_server_files(
    state: &State,
    profile: &Profile,
    instance_path: &Path,
    include_files: Option<Vec<PathBuf>>,
) -> Result<(ServerFiles, Vec<MissingMod>)> {
    let file_names: Vec<String> = profile.mods.iter().filter_map(mod_file_name).collect();
    download_missing_jars(state, profile, instance_path, &file_names).await;

    let mut files = local_mod_jars(instance_path).await?;
    let mut unavailable = HashSet::new();
    for file_name in file_names {
        match locate_mod_jar(state, profile, instance_path, &file_name).await {
            Some(path) => {
                files.insert(format!("{MODS_PREFIX}{file_name}"), path);
            }
            None => {
                unavailable.insert(file_name);
            }
        }
    }
    for path in select_export_files(instance_path, include_files.as_ref(), ExportMode::Normal).await? {
        if let Some(zip_path) = relative_zip_path(instance_path, &path).and_then(|rel| server_zip_path(&rel)) {
            files.entry(zip_path).or_insert(path);
        }
    }
    Ok((files, missing_mods(&profile.mods, &unavailable)))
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

pub async fn local_mod_jars(instance_path: &Path) -> Result<ServerFiles> {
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
                jars.insert(format!("{MODS_PREFIX}{name}"), entry.path());
            }
        }
    }
    Ok(jars)
}

async fn check_server_mods(
    cache: &ContentCacheManager,
    profile: &Profile,
    files: &ServerFiles,
) -> (Vec<ServerModChoice>, bool) {
    let profile_mods: HashMap<String, &Mod> = profile
        .mods
        .iter()
        .filter_map(|entry| Some((mod_file_name(entry)?, entry)))
        .collect();
    let jars: Vec<(String, PathBuf)> = files
        .iter()
        .filter_map(|(zip_path, path)| Some((zip_path.strip_prefix(MODS_PREFIX)?.to_string(), path.clone())))
        .filter(|(name, _)| name.ends_with(".jar") && !name.contains('/'))
        .collect();

    let (mut candidates, (projects, is_reachable)) = tokio::join!(
        read_candidates(jars.clone(), profile, &profile_mods),
        look_up_on_modrinth(cache, &jars, &profile_mods),
    );
    for candidate in &mut candidates {
        if let Some(project) = projects.get(&candidate.file_name) {
            candidate.modrinth = ServerSupport::from_modrinth(&project.server_side);
            candidate.is_library = project.categories.iter().any(|category| category == LIBRARY_CATEGORY);
        }
    }
    (choose_server_mods(&candidates), is_reachable)
}

async fn read_candidates(
    jars: Vec<(String, PathBuf)>,
    profile: &Profile,
    profile_mods: &HashMap<String, &Mod>,
) -> Vec<ServerCandidate> {
    let loader = profile.loader;
    stream::iter(jars)
        .map(|(file_name, path)| async move {
            let facts = tokio::task::spawn_blocking(move || read_jar_facts(&path, loader))
                .await
                .unwrap_or_default();
            let name = profile_mods
                .get(&file_name)
                .map(|entry| mod_label(entry))
                .or_else(|| facts.name.clone())
                .unwrap_or_else(|| file_name.clone());
            ServerCandidate {
                file_name,
                name,
                facts,
                modrinth: ServerSupport::Unknown,
                is_library: false,
            }
        })
        .buffered(JARS_READ_AT_ONCE)
        .collect()
        .await
}

async fn look_up_on_modrinth(
    cache: &ContentCacheManager,
    jars: &[(String, PathBuf)],
    profile_mods: &HashMap<String, &Mod>,
) -> (HashMap<String, ModrinthProject>, bool) {
    let mut project_ids: HashMap<String, String> = HashMap::new();
    let mut files_by_hash: HashMap<String, String> = HashMap::new();
    for (file_name, path) in jars {
        if let Some(ModSource::Modrinth { project_id, .. }) = profile_mods.get(file_name).map(|entry| &entry.source) {
            project_ids.insert(file_name.clone(), project_id.clone());
        } else if let Ok(hash) = calculate_sha1_from_file(path).await {
            files_by_hash.insert(hash, file_name.clone());
        }
    }

    let hashes: Vec<String> = files_by_hash.keys().cloned().collect();
    let (versions, knows_versions) =
        ask_modrinth(|behaviour| cache.get_modrinth_versions_by_hashes(hashes.clone(), behaviour)).await;
    for (hash, version) in versions {
        if let Some(file_name) = files_by_hash.remove(&hash) {
            project_ids.insert(file_name, version.project_id);
        }
    }

    let ids: HashSet<String> = project_ids.values().cloned().collect();
    let ids: Vec<String> = ids.into_iter().collect();
    let (projects, knows_projects) =
        ask_modrinth(|behaviour| cache.get_modrinth_projects(ids.clone(), behaviour)).await;
    let by_id: HashMap<String, ModrinthProject> = projects
        .into_iter()
        .map(|project| (project.id.clone(), project))
        .collect();
    let found = project_ids
        .into_iter()
        .filter_map(|(file_name, id)| Some((file_name, by_id.get(&id)?.clone())))
        .collect();
    (found, knows_versions && knows_projects)
}

async fn ask_modrinth<T: Default, F: Future<Output = Result<T>>>(request: impl Fn(CacheBehaviour) -> F) -> (T, bool) {
    match tokio::time::timeout(MODRINTH_TIMEOUT, request(CacheBehaviour::MustRevalidate)).await {
        Ok(Ok(answer)) => return (answer, true),
        Ok(Err(e)) => warn!("Checking the server mods without Modrinth: {}", e),
        Err(_) => warn!("Checking the server mods without Modrinth: no answer in time"),
    }
    let remembered = tokio::time::timeout(MODRINTH_TIMEOUT, request(CacheBehaviour::StaleWhileRevalidate)).await;
    (remembered.ok().and_then(Result::ok).unwrap_or_default(), false)
}
