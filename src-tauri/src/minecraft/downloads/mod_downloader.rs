use crate::config::{ProjectDirsExt, LAUNCHER_DIRECTORY};
use crate::error::Result;
use crate::minecraft::downloads::mod_resolver::TargetMod;
use crate::minecraft::launch::launch_summary::DownloadStats;
use crate::state::profile_state::{self, ModSource, Profile};
use crate::utils::download_utils::{DownloadConfig, DownloadUtils};
use futures::stream::{iter, StreamExt};
use log::{debug, error, info, trace, warn};
use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::fs::{self, read_dir};

const HASH_CONCURRENCY: usize = 8;
pub(crate) const MOD_CACHE_DIR_NAME: &str = "mod_cache";

pub struct ModDownloadService {
    concurrent_downloads: usize,
    stats: Option<Arc<DownloadStats>>,
}

impl ModDownloadService {
    pub fn with_concurrency(concurrent_downloads: usize) -> Self {
        Self {
            concurrent_downloads,
            stats: None,
        }
    }

    pub fn with_stats(mut self, stats: Arc<DownloadStats>) -> Self {
        self.stats = Some(stats);
        self
    }

    /// Downloads all enabled mods into the central mod cache.
    /// Creates the cache directory if it doesn't exist.
    /// Verifies SHA1 hashes for Modrinth downloads if available.
    pub async fn download_mods_to_cache(&self, profile: &Profile) -> Result<()> {
        info!(
            "Checking/Downloading mods to cache for profile: '{}' (Concurrency: {})",
            profile.name, self.concurrent_downloads
        );

        self.download_mod_list_to_cache(&profile.mods).await
    }

    pub async fn cached_jar(&self, entry: &profile_state::Mod) -> Result<PathBuf> {
        self.download_mod_list_to_cache(std::slice::from_ref(entry)).await?;
        let filename = profile_state::get_profile_mod_filename(&entry.source)?;
        Ok(LAUNCHER_DIRECTORY.meta_dir().join(MOD_CACHE_DIR_NAME).join(filename))
    }

    pub async fn download_mod_list_to_cache(&self, mods: &[profile_state::Mod]) -> Result<()> {
        if mods.is_empty() {
            return Ok(());
        }

        let mod_cache_dir = LAUNCHER_DIRECTORY.meta_dir().join(MOD_CACHE_DIR_NAME);
        if !mod_cache_dir.exists() {
            info!("Creating mod cache directory: {:?}", mod_cache_dir);
            fs::create_dir_all(&mod_cache_dir).await?;
        }

        let mut download_futures = Vec::new();

        for mod_info in mods.iter() {
            if !mod_info.enabled {
                trace!("Skipping disabled mod: {:?}", mod_info.display_name);
                continue;
            }

            let display_name_opt = mod_info.display_name.clone();
            let cache_dir_clone = mod_cache_dir.clone();
            let source_clone = mod_info.source.clone();
            let stats = self.stats.clone();

            let filename_result = profile_state::get_profile_mod_filename(&mod_info.source);

            download_futures.push(async move {
                let filename = match filename_result {
                    Ok(fname) => fname,
                    Err(e) => {
                        error!(
                            "Skipping download for mod '{}': {}",
                            display_name_opt.as_deref().unwrap_or("?"),
                            e
                        );
                        return Err(e);
                    }
                };
                let display_name = display_name_opt.as_deref().unwrap_or(&filename);
                let target_path = cache_dir_clone.join(&filename);

                match source_clone {
                    ModSource::Modrinth {
                        download_url,
                        file_hash_sha1,
                        ..
                    } => {
                        trace!(
                            "Preparing Modrinth mod for cache: {} ({})",
                            display_name, filename
                        );
                        Self::download_and_verify_file(
                            &download_url,
                            &target_path,
                            file_hash_sha1.as_deref(),
                            stats,
                        )
                        .await
                        .map_err(|e| {
                            error!("Failed cache mod {}: {}", display_name, e);
                            e
                        })
                    }
                    ModSource::CurseForge {
                        download_url,
                        file_hash_sha1,
                        ..
                    } => {
                        trace!(
                            "Preparing CurseForge mod for cache: {} ({})",
                            display_name, filename
                        );
                        Self::download_and_verify_file(
                            &download_url,
                            &target_path,
                            file_hash_sha1.as_deref(),
                            stats,
                        )
                        .await
                        .map_err(|e| {
                            error!("Failed cache mod {}: {}", display_name, e);
                            e
                        })
                    }
                    ModSource::Url { url, .. } => {
                        trace!("Preparing URL mod for cache: {} ({})", display_name, filename);
                        Self::download_and_verify_file(&url, &target_path, None, stats)
                            .await
                            .map_err(|e| {
                                error!("Failed cache mod {}: {}", display_name, e);
                                e
                            })
                    }
                    ModSource::Local { file_name } => {
                        trace!("Skipping local mod (cache check): {}", file_name);
                        Ok(())
                    }
                    ModSource::Maven { .. } => {
                        warn!(
                            "Skipping Maven mod source (cache check - not implemented): {:?}",
                            display_name_opt
                        );
                        Ok(())
                    }
                    ModSource::Embedded { name } => {
                        debug!("Skipping embedded mod (cache check): {}", name);
                        Ok(())
                    }
                }
            });
        }

        let task_count = download_futures.len();
        debug!("Executing {} mod cache tasks...", task_count);
        let results: Vec<Result<()>> = iter(download_futures)
            .buffer_unordered(self.concurrent_downloads)
            .collect()
            .await;

        let mut errors = Vec::new();
        for result in results {
            if let Err(e) = result {
                errors.push(e);
            }
        }

        if errors.is_empty() {
            info!("Mod cache ready: {} mods", task_count);
            Ok(())
        } else {
            error!(
                "Mod cache check/download process completed with {} errors",
                errors.len()
            );
            Err(errors.remove(0))
        }
    }

    /// Removes managed mods from the profile mods directory.
    /// Uses SHA1 matching when available (Modrinth/CurseForge), falls back to filename for mods
    /// without a known hash (Maven/URL/local). User-added mods are left untouched.
    pub async fn clean_managed_mods(
        &self,
        target_mods: &[TargetMod],
        profile_mods_dir: &PathBuf,
    ) -> Result<()> {
        if !profile_mods_dir.exists() {
            return Ok(());
        }

        // Split target mods into SHA1-known and filename-only
        let known_hashes: HashSet<String> = target_mods
            .iter()
            .filter_map(|tm| tm.sha1.as_ref().map(|h| h.to_lowercase()))
            .collect();
        let filename_only: HashSet<String> = target_mods
            .iter()
            .filter(|tm| tm.sha1.is_none())
            .map(|tm| tm.filename.clone())
            .collect();

        // Collect all files in mods/
        let mut files: Vec<PathBuf> = Vec::new();
        let mut dir_entries = read_dir(&profile_mods_dir).await?;
        while let Some(entry) = dir_entries.next_entry().await? {
            let path = entry.path();
            if path.is_file() {
                files.push(path);
            }
        }

        if files.is_empty() {
            return Ok(());
        }

        // Compute SHA1 of all files in mods/ with bounded parallelism
        let hashed_files: Vec<(PathBuf, Option<String>)> = iter(files)
            .map(|path| async move {
                let hash = crate::utils::hash_utils::calculate_sha1_from_file(&path).await.ok();
                (path, hash)
            })
            .buffer_unordered(HASH_CONCURRENCY)
            .collect()
            .await;

        // Determine which files to remove
        let mut removed = 0;
        for (path, hash) in hashed_files {
            let filename = match path.file_name().and_then(|n| n.to_str()) {
                Some(name) => name.to_string(),
                None => continue,
            };

            let is_managed = if let Some(ref h) = hash {
                // SHA1 match: catches renamed files too
                if known_hashes.contains(&h.to_lowercase()) {
                    true
                } else {
                    // No SHA1 match, try filename for mods without known hash
                    filename_only.contains(&filename)
                }
            } else {
                // Hash computation failed, fall back to filename
                filename_only.contains(&filename)
            };

            if is_managed {
                info!("Moving managed mod to trash: {}", filename);
                crate::utils::trash_utils::move_path_to_trash(&path, Some("managed_mods")).await?;
                removed += 1;
            }
        }

        info!("Cleaned {} managed mods from mods/", removed);
        Ok(())
    }

    /// Downloads a file from a URL to a target path, optionally verifying its SHA1 hash.
    async fn download_and_verify_file(
        url: &str,
        target_path: &PathBuf,
        expected_sha1: Option<&str>,
        stats: Option<Arc<DownloadStats>>,
    ) -> Result<()> {
        // Use the new centralized download utility with SHA1 verification
        let mut config = DownloadConfig::new()
            .with_streaming(true)  // Mods can be large files
            .with_retries(3)      // Built-in retry logic for network issues
            .with_patient_retries()
            .with_stats(stats);

        // Add SHA1 verification if provided
        if let Some(sha1) = expected_sha1 {
            config = config.with_sha1(sha1);
        }

        DownloadUtils::download_file(url, target_path, config).await
    }
}
