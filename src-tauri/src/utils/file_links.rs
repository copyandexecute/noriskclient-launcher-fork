use crate::error::{AppError, Result};
use crate::utils::file_utils::write_atomic;
use crate::utils::symlink_utils::SymlinkInfo;
use log::warn;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tokio::fs;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct FileLink {
    link: PathBuf,
    target: PathBuf,
}

impl FileLink {
    async fn is_intact(&self) -> bool {
        let Self { link, target } = self.clone();
        tokio::task::spawn_blocking(move || points_to_same_file(&link, &target).unwrap_or(false))
            .await
            .unwrap_or(false)
    }
}

fn points_to_same_file(link: &Path, target: &Path) -> std::io::Result<bool> {
    let separate_entries = link.canonicalize()? != target.canonicalize()?;
    Ok(separate_entries && same_file::is_same_file(link, target)?)
}

pub struct FileLinks {
    record: PathBuf,
}

impl FileLinks {
    pub fn new(record: PathBuf) -> Self {
        Self { record }
    }

    pub async fn remember(&self, link: &Path, target: &Path) -> Result<()> {
        let mut links = self.read().await?;
        links.retain(|known| known.link != link && known.link.exists());
        links.push(FileLink {
            link: link.to_path_buf(),
            target: target.to_path_buf(),
        });
        self.write(&links).await
    }

    pub async fn list(&self, directory: &Path) -> Result<Vec<SymlinkInfo>> {
        let mut found = Vec::new();
        for known in self.read().await? {
            let Ok(relative) = known.link.strip_prefix(directory) else {
                continue;
            };
            if known.is_intact().await {
                found.push(SymlinkInfo {
                    link_path: relative.to_string_lossy().to_string(),
                    target_path: known.target.to_string_lossy().to_string(),
                    link_type: "hardlink".to_string(),
                    is_directory: false,
                });
            }
        }
        Ok(found)
    }

    pub async fn remove(&self, link: &Path) -> Result<bool> {
        let mut links = self.read().await?;
        let Some(index) = links.iter().position(|known| known.link == link) else {
            return Ok(false);
        };
        if !links[index].is_intact().await {
            return Ok(false);
        }
        fs::remove_file(link).await.map_err(AppError::Io)?;
        links.remove(index);
        self.write(&links).await?;
        Ok(true)
    }

    async fn read(&self) -> Result<Vec<FileLink>> {
        match fs::read(&self.record).await {
            Ok(content) => Ok(serde_json::from_slice(&content).unwrap_or_else(|error| {
                warn!("Ignoring the unreadable file link record {:?}: {}", self.record, error);
                Vec::new()
            })),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(Vec::new()),
            Err(error) => Err(AppError::Io(error)),
        }
    }

    async fn write(&self, links: &[FileLink]) -> Result<()> {
        write_atomic(&self.record, serde_json::to_vec_pretty(links)?).await
    }
}
