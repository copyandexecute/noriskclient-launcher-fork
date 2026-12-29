use crate::error::CommandError;
use crate::state::state_manager::State;
use crate::utils::storage_usage::{storage_report, StorageReport};
use crate::utils::trash_utils;

#[tauri::command]
pub async fn get_storage_report() -> Result<StorageReport, CommandError> {
    let state = State::get().await?;
    Ok(storage_report(&state).await?)
}

#[tauri::command]
pub async fn empty_trash() -> Result<u64, CommandError> {
    Ok(trash_utils::empty_trash(&trash_utils::get_trash_root()).await?)
}
