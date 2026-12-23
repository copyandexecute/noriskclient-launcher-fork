use crate::error::{AppError, Result};
use std::fs::File;
use std::io::Read;
use std::path::{Path, PathBuf};
use zip::ZipArchive;

const LEVEL_DAT: &str = "level.dat";

pub struct WorldArchive {
    archive: ZipArchive<File>,
    world_root: PathBuf,
}

impl WorldArchive {
    pub fn is_archive(path: &Path) -> bool {
        path.is_file() && path.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("zip"))
    }

    pub fn open(path: &Path) -> Result<Self> {
        let mut archive = ZipArchive::new(File::open(path)?)?;
        let world_root = find_world_root(&mut archive)?.ok_or_else(|| {
            AppError::InvalidInput(format!(
                "ZIP file does not contain a valid Minecraft world (missing level.dat): {}",
                path.display()
            ))
        })?;
        Ok(Self { archive, world_root })
    }

    pub fn unpacked_size(&mut self) -> Result<u64> {
        let mut total = 0u64;
        for index in 0..self.archive.len() {
            let entry = self.archive.by_index_raw(index)?;
            if entry.enclosed_name().is_some_and(|name| name.starts_with(&self.world_root)) {
                total = total.saturating_add(entry.size());
            }
        }
        Ok(total.min(i64::MAX as u64))
    }

    pub fn extract_into(&mut self, target: &Path) -> Result<()> {
        for index in 0..self.archive.len() {
            let mut entry = self.archive.by_index(index)?;
            if entry.is_dir() || entry.is_symlink() {
                continue;
            }
            let Some(name) = entry.enclosed_name() else {
                continue;
            };
            let Ok(inside_world) = name.strip_prefix(&self.world_root) else {
                continue;
            };
            let destination = target.join(inside_world);
            if let Some(parent) = destination.parent() {
                std::fs::create_dir_all(parent)?;
            }
            let declared_size = entry.size();
            std::io::copy(&mut entry.by_ref().take(declared_size), &mut File::create(destination)?)?;
        }
        Ok(())
    }
}

fn find_world_root(archive: &mut ZipArchive<File>) -> Result<Option<PathBuf>> {
    let mut found: Option<PathBuf> = None;
    for index in 0..archive.len() {
        let entry = archive.by_index_raw(index)?;
        let Some(name) = entry.enclosed_name() else {
            continue;
        };
        if entry.is_dir() || name.file_name().is_none_or(|file| file != LEVEL_DAT) {
            continue;
        }
        let root = name.parent().unwrap_or(Path::new("")).to_path_buf();
        if found.as_ref().is_none_or(|best| root.components().count() < best.components().count()) {
            found = Some(root);
        }
    }
    Ok(found)
}
