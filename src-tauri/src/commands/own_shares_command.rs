use crate::commands::request_context::account_ctx;
use crate::error::CommandError;
use crate::minecraft::api::share_api::{OwnShare, ShareApi};

#[tauri::command]
pub async fn get_own_shares() -> Result<Vec<OwnShare>, CommandError> {
    let ctx = account_ctx(None).await?;
    Ok(ShareApi::mine(&ctx.token, ctx.is_experimental).await?)
}
