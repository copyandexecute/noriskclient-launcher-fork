use crate::config::{ProjectDirsExt, LAUNCHER_DIRECTORY};
use crate::error::Result;
use crate::minecraft::dto::mcreal::{McRealId, McRealImage, McRealImageSlot};
use crate::utils::file_utils::write_atomic;
use log::warn;
use std::path::{Path, PathBuf};
use std::time::SystemTime;
use uuid::Uuid;

const VIDEO_EXTENSION: &str = "webm";
pub const MAX_CACHED_VIDEOS: usize = 20;

pub struct McRealImageCache {
    dir: PathBuf,
}

impl McRealImageCache {
    pub fn new(root: &Path, account: Uuid, is_experimental: bool) -> Self {
        let environment = if is_experimental {
            "staging"
        } else {
            "production"
        };
        Self {
            dir: root.join(environment).join(account.simple().to_string()),
        }
    }

    pub fn for_account(account: Uuid, is_experimental: bool) -> Self {
        Self::new(
            &LAUNCHER_DIRECTORY.meta_dir().join("mcreal_cache"),
            account,
            is_experimental,
        )
    }

    fn file(&self, post: &McRealId, slot: McRealImageSlot, blurred: bool) -> PathBuf {
        let suffix = if blurred { "_blurred" } else { "" };
        self.dir.join(format!(
            "{}_{}{}.webp",
            post.as_str(),
            slot.as_query(),
            suffix
        ))
    }

    pub async fn clear_image(&self, post: &McRealId, slot: McRealImageSlot) -> Option<PathBuf> {
        let path = self.file(post, slot, false);
        tokio::fs::try_exists(&path)
            .await
            .unwrap_or(false)
            .then_some(path)
    }

    pub async fn store(
        &self,
        post: &McRealId,
        slot: McRealImageSlot,
        image: &McRealImage,
    ) -> Result<PathBuf> {
        let path = self.file(post, slot, image.blurred);
        tokio::fs::create_dir_all(&self.dir).await?;
        tokio::fs::write(&path, &image.bytes).await?;
        Ok(path)
    }

    fn video_file(&self, post: &McRealId) -> PathBuf {
        self.dir
            .join(format!("{}.{VIDEO_EXTENSION}", post.as_str()))
    }

    pub async fn video(&self, post: &McRealId) -> Option<PathBuf> {
        let path = self.video_file(post);
        tokio::fs::try_exists(&path)
            .await
            .unwrap_or(false)
            .then_some(path)
    }

    pub async fn store_video(&self, post: &McRealId, bytes: Vec<u8>) -> Result<PathBuf> {
        let path = self.video_file(post);
        tokio::fs::create_dir_all(&self.dir).await?;
        write_atomic(&path, bytes).await?;
        if let Err(e) = self.drop_old_videos().await {
            warn!("Could not clean up cached McReal videos: {e}");
        }
        Ok(path)
    }

    async fn drop_old_videos(&self) -> Result<()> {
        let mut videos: Vec<(SystemTime, PathBuf)> = Vec::new();
        let mut entries = tokio::fs::read_dir(&self.dir).await?;
        while let Some(entry) = entries.next_entry().await? {
            let path = entry.path();
            if path.extension().is_some_and(|kind| kind == VIDEO_EXTENSION) {
                videos.push((entry.metadata().await?.modified()?, path));
            }
        }
        videos.sort_unstable_by(|a, b| b.cmp(a));
        for (_, path) in videos.into_iter().skip(MAX_CACHED_VIDEOS) {
            tokio::fs::remove_file(path).await?;
        }
        Ok(())
    }
}
