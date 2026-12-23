use uuid::Uuid;

use crate::commands::profile_command::{create_profile, CreateProfileParams};
use crate::error::CommandError;
use crate::shared_packs::service::{SharedPacks, SyncResult};

const NORISK_PACK: &str = "norisk-prod";

#[tauri::command]
pub async fn sync_shared_packs() -> Result<SyncResult, CommandError> {
    Ok(SharedPacks::open().await?.sync().await?)
}

#[tauri::command]
pub async fn share_profile_as_pack(profile_id: Uuid) -> Result<(), CommandError> {
    Ok(SharedPacks::open().await?.share(profile_id).await?)
}

#[tauri::command]
pub async fn invite_to_shared_pack(pack_id: String, username: String) -> Result<(), CommandError> {
    Ok(SharedPacks::open().await?.invite(&pack_id, &username).await?)
}

#[tauri::command]
pub async fn accept_shared_pack(pack_id: String) -> Result<Uuid, CommandError> {
    let packs = SharedPacks::open().await?;
    let pack = packs.accept(&pack_id).await?;
    let profile_id = create_profile(CreateProfileParams {
        name: pack.name.clone(),
        game_version: pack.game_version.clone(),
        loader: pack.loader.clone(),
        loader_version: pack.loader_version.clone(),
        selected_norisk_pack_id: Some(NORISK_PACK.to_string()),
        use_shared_minecraft_folder: Some(false),
    })
    .await?;
    packs.join(&pack, profile_id).await?;
    Ok(profile_id)
}

#[tauri::command]
pub async fn remove_shared_pack_member(pack_id: String, member: Uuid) -> Result<(), CommandError> {
    Ok(SharedPacks::open().await?.remove_member(&pack_id, member).await?)
}

#[tauri::command]
pub async fn delete_shared_pack(pack_id: String) -> Result<(), CommandError> {
    Ok(SharedPacks::open().await?.delete(&pack_id).await?)
}
