use crate::commands::request_context::account_ctx;
use crate::error::CommandError;
use crate::minecraft::api::hideout_api::HideoutApi;

#[tauri::command]
pub async fn get_hideout_ticket() -> Result<String, CommandError> {
    let ctx = account_ctx(None).await?;
    Ok(HideoutApi::ticket(&ctx.token, ctx.is_experimental).await?)
}
