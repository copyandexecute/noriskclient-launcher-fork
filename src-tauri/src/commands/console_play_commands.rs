use tauri::AppHandle;

use crate::commands::request_context::account_ctx;
use crate::console_play::{self, ConsolePlay, FriendWorld};
use crate::error::CommandError;

#[tauri::command]
pub async fn get_console_play() -> Option<ConsolePlay> {
    console_play::current().await
}

#[tauri::command]
pub async fn start_console_play(app: AppHandle, address: String) -> Result<(), CommandError> {
    Ok(console_play::start(app, &address).await?)
}

#[tauri::command]
pub async fn resume_console_play(app: AppHandle) -> Result<(), CommandError> {
    Ok(console_play::resume(app).await?)
}

#[tauri::command]
pub async fn stop_console_play(app: AppHandle) {
    console_play::stop(app).await;
}

#[tauri::command]
pub async fn get_console_play_worlds() -> Result<Vec<FriendWorld>, CommandError> {
    let ctx = account_ctx(None).await?;
    Ok(console_play::friend_worlds(&ctx.token, ctx.is_experimental).await?)
}
