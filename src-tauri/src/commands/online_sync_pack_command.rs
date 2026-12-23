use log::info;
use uuid::Uuid;

use crate::commands::request_context::account_ctx;
use crate::commands::sync_pack_command::{import_pack_file, write_pack_file, SyncPackImport};
use crate::error::{AppError, CommandError};
use crate::minecraft::api::sync_pack_api::{OnlineSyncPack, OnlineSyncPacks, SyncPackApi};
use crate::state::state_manager::State;
use crate::sync::transfer;

const MAX_UNPACKED_BYTES: u64 = 64 * 1024 * 1024;

#[tauri::command]
pub async fn list_online_sync_packs() -> Result<OnlineSyncPacks, CommandError> {
    Ok(SyncPackApi::list(&account_ctx(None).await?).await?)
}

#[tauri::command]
pub async fn save_sync_pack_online(pack_id: Uuid) -> Result<OnlineSyncPack, CommandError> {
    let ctx = account_ctx(None).await?;
    let max_bytes = SyncPackApi::list(&ctx).await?.max_bytes;
    let pack = State::get().await?.sync_pack_manager.require_pack(pack_id).await?;
    let name = pack.name.clone();

    let folder = tempfile::tempdir().map_err(AppError::from)?;
    let file = folder.path().join("pack");
    write_pack_file(pack, file.clone(), Some(MAX_UNPACKED_BYTES)).await?;
    if tokio::fs::metadata(&file).await.map_err(AppError::from)?.len() > max_bytes {
        return Err(transfer::too_large_online().into());
    }

    let content = tokio::fs::read(&file).await.map_err(AppError::from)?;
    let saved = SyncPackApi::save(&ctx, pack_id, &name, content).await?;
    info!("Saved sync pack {} online ({} bytes)", pack_id, saved.size_bytes);
    Ok(saved)
}

#[tauri::command]
pub async fn load_online_sync_pack(pack_id: Uuid) -> Result<SyncPackImport, CommandError> {
    let content = SyncPackApi::content(&account_ctx(None).await?, pack_id).await?;
    let folder = tempfile::tempdir().map_err(AppError::from)?;
    let file = folder.path().join("pack");
    tokio::fs::write(&file, content).await.map_err(AppError::from)?;
    import_pack_file(file, pack_id).await
}

#[tauri::command]
pub async fn delete_online_sync_pack(pack_id: Uuid) -> Result<(), CommandError> {
    Ok(SyncPackApi::delete(&account_ctx(None).await?, pack_id).await?)
}
