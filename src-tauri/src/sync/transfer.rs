use crate::error::{AppError, Result};
use crate::sync::model::{SyncPackModEntry, SyncTarget, VersionOverride};
use crate::sync::paths;
use crate::utils::import_safety::{self, safe_relative_path};
use serde::{Deserialize, Serialize};
use std::fs::File;
use std::io::{BufReader, BufWriter, Read, Write};
use std::path::{Path, PathBuf};
use uuid::Uuid;
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};

pub const FILE_EXTENSION: &str = "norisksync";

const FORMAT: u32 = 1;
const MANIFEST_NAME: &str = "syncpack.json";
const MASTER_PREFIX: &str = "files/";
const MODS_PREFIX: &str = "mods/";
const MAX_MANIFEST_BYTES: u64 = 16 * 1024 * 1024;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct SyncPackManifest {
    pub format: u32,
    pub name: String,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub targets: Vec<SyncTarget>,
    #[serde(default)]
    pub mods: Vec<SyncPackModEntry>,
}

impl SyncPackManifest {
    pub fn new(
        name: String,
        description: Option<String>,
        targets: Vec<SyncTarget>,
        mods: Vec<SyncPackModEntry>,
    ) -> Self {
        Self { format: FORMAT, name, description, targets, mods }
    }
}

pub fn too_large_online() -> AppError {
    AppError::ApiError {
        status: 400,
        translatable_key: "nrc.syncpack.error.too_large".to_string(),
        args: Vec::new(),
    }
}

fn zip_error(error: zip::result::ZipError) -> AppError {
    AppError::Other(format!("Sync pack file: {}", error))
}

fn source_of(target: &SyncTarget, path: &str, master_dir: &Path) -> Result<PathBuf> {
    match target.external_path.as_deref().filter(|external| !external.is_empty()) {
        Some(external) => Ok(std::fs::canonicalize(external)?),
        None => Ok(master_dir.join(path)),
    }
}

fn collect_files(source: &Path, name: String, files: &mut Vec<(PathBuf, String)>) -> Result<()> {
    let Ok(metadata) = std::fs::symlink_metadata(source) else {
        return Ok(());
    };
    if metadata.is_file() {
        files.push((source.to_path_buf(), name));
    } else if metadata.is_dir() {
        for entry in std::fs::read_dir(source)? {
            let entry = entry?;
            let child = format!("{}/{}", name, entry.file_name().to_string_lossy());
            collect_files(&entry.path(), child, files)?;
        }
    }
    Ok(())
}

fn packed_files(
    manifest: &SyncPackManifest,
    master_dir: &Path,
    jars: &[PathBuf],
) -> Result<Vec<(PathBuf, String)>> {
    let mut files = Vec::new();
    for target in &manifest.targets {
        for path in target.claimed_paths() {
            let path = paths::normalize_target_path(&path)?;
            let source = source_of(target, &path, master_dir)?;
            collect_files(&source, format!("{}{}", MASTER_PREFIX, path), &mut files)?;
        }
    }
    for jar in jars {
        if let Some(name) = jar.file_name() {
            collect_files(jar, format!("{}{}", MODS_PREFIX, name.to_string_lossy()), &mut files)?;
        }
    }
    Ok(files)
}

pub fn unpacked_size(
    manifest: &SyncPackManifest,
    master_dir: &Path,
    jars: &[PathBuf],
) -> Result<u64> {
    packed_files(manifest, master_dir, jars)?
        .iter()
        .try_fold(0, |total, (source, _)| Ok(total + std::fs::metadata(source)?.len()))
}

pub fn write_archive(
    mut manifest: SyncPackManifest,
    master_dir: &Path,
    jars: &[PathBuf],
    output: &Path,
) -> Result<()> {
    let files = packed_files(&manifest, master_dir, jars)?;
    for target in &mut manifest.targets {
        target.external_path = None;
    }

    if let Some(parent) = output.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let mut zip = ZipWriter::new(BufWriter::new(File::create(output)?));
    let options = SimpleFileOptions::default().large_file(true);
    zip.start_file(MANIFEST_NAME, options).map_err(zip_error)?;
    zip.write_all(&serde_json::to_vec_pretty(&manifest)?)?;
    for (source, name) in files {
        zip.start_file(name, options).map_err(zip_error)?;
        std::io::copy(&mut File::open(source)?, &mut zip)?;
    }
    zip.finish().map_err(zip_error)?.flush()?;
    Ok(())
}

pub struct SyncPackArchive {
    zip: ZipArchive<BufReader<File>>,
    pub manifest: SyncPackManifest,
    pub rejected_mods: Vec<String>,
}

pub fn open_archive(path: &Path) -> Result<SyncPackArchive> {
    let mut zip = ZipArchive::new(BufReader::new(File::open(path)?)).map_err(zip_error)?;
    let mut json = Vec::new();
    zip.by_name(MANIFEST_NAME)
        .map_err(zip_error)?
        .take(MAX_MANIFEST_BYTES)
        .read_to_end(&mut json)?;
    let mut manifest: SyncPackManifest = serde_json::from_slice(&json)?;
    if manifest.format > FORMAT {
        return Err(AppError::Other(
            "This sync pack was exported by a newer launcher version".to_string(),
        ));
    }

    let rejected_mods = distrust(&mut manifest)?;
    Ok(SyncPackArchive { zip, manifest, rejected_mods })
}

fn distrust(manifest: &mut SyncPackManifest) -> Result<Vec<String>> {
    manifest.name = manifest.name.trim().to_string();
    if manifest.name.is_empty() {
        return Err(AppError::Other("Sync pack name must not be empty".to_string()));
    }

    for target in &mut manifest.targets {
        target.id = Uuid::new_v4();
        target.path = paths::validate_target_path(&target.path, &target.kind)?;
        target.external_path = None;
    }

    let mut rejected = Vec::new();
    manifest.mods.retain_mut(|entry| {
        entry.version_overrides.retain(|version, value| {
            import_safety::is_version_like(version)
                && match value {
                    VersionOverride::Pin { version_id } => import_safety::is_version_like(version_id),
                    VersionOverride::Disabled => true,
                }
        });
        let safe = import_safety::check_mod(&entry.info).is_ok();
        if !safe {
            rejected.push(import_safety::mod_label(&entry.info));
        }
        safe
    });
    Ok(rejected)
}

impl SyncPackArchive {
    pub fn extract(&mut self, master_dir: &Path, mods_dir: &Path) -> Result<()> {
        let claimed: Vec<PathBuf> = self
            .manifest
            .targets
            .iter()
            .flat_map(SyncTarget::claimed_paths)
            .map(PathBuf::from)
            .collect();

        for index in 0..self.zip.len() {
            let mut entry = self.zip.by_index(index).map_err(zip_error)?;
            if !entry.is_file() {
                continue;
            }
            let Some(destination) = destination_for(entry.name(), &claimed, master_dir, mods_dir)? else {
                continue;
            };
            if let Some(parent) = destination.parent() {
                std::fs::create_dir_all(parent)?;
            }
            std::io::copy(&mut entry, &mut File::create(destination)?)?;
        }
        Ok(())
    }
}

fn destination_for(
    name: &str,
    claimed: &[PathBuf],
    master_dir: &Path,
    mods_dir: &Path,
) -> Result<Option<PathBuf>> {
    if let Some(path) = name.strip_prefix(MASTER_PREFIX) {
        let path = safe_relative_path(path)?;
        let belongs = claimed.iter().any(|target| path.starts_with(target));
        return Ok(belongs.then(|| master_dir.join(path)));
    }
    if let Some(jar) = name.strip_prefix(MODS_PREFIX) {
        import_safety::check_content_file_name(jar).map_err(AppError::Other)?;
        return Ok(Some(mods_dir.join(jar)));
    }
    Ok(None)
}
