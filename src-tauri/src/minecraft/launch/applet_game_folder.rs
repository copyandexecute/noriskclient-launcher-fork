use crate::error::Result;
use crate::utils::symlink_utils::{create_symlink, is_link, remove_symlink};
use std::path::Path;
use std::process::Command;

const LAUNCH_WRAPPER: &str = "net.minecraft.launchwrapper.Launch";
const APPLET_ASSET_INDEX: &str = "pre-1.6";
#[cfg(target_os = "macos")]
const DEFAULT_FOLDER: &str = "Library/Application Support/minecraft";
#[cfg(not(target_os = "macos"))]
const DEFAULT_FOLDER: &str = ".minecraft";

pub fn may_ignore_game_directory(main_class: &str, asset_index: &str) -> bool {
    main_class == LAUNCH_WRAPPER && asset_index == APPLET_ASSET_INDEX
}

pub async fn point_default_folder_at(command: &mut Command, home: &Path, game_directory: &Path) -> Result<()> {
    link_default_folder(home, game_directory).await?;
    #[cfg(windows)]
    command.env("APPDATA", home);
    #[cfg(not(windows))]
    command.arg(format!("-Duser.home={}", home.display()));
    Ok(())
}

async fn link_default_folder(home: &Path, game_directory: &Path) -> Result<()> {
    let link = home.join(DEFAULT_FOLDER);
    if let Ok(existing) = tokio::fs::symlink_metadata(&link).await {
        if is_link(&existing) && leads_to(&link, game_directory).await {
            return Ok(());
        }
        remove_symlink(&link).await?;
    }
    if let Some(parent) = link.parent() {
        tokio::fs::create_dir_all(parent).await?;
    }
    create_symlink(game_directory, &link, true).await
}

async fn leads_to(link: &Path, target: &Path) -> bool {
    match (tokio::fs::canonicalize(link).await, tokio::fs::canonicalize(target).await) {
        (Ok(current), Ok(wanted)) => current == wanted,
        _ => false,
    }
}
