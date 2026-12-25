use crate::commands::request_context::account_ctx;
use crate::error::CommandError;
use crate::minecraft::api::hideout_api::HideoutApi;
use crate::state::state_manager::State;
use crate::utils::api_base::service_origin;

#[tauri::command]
pub async fn get_hideout_server() -> Result<String, CommandError> {
    let is_experimental = State::get()
        .await?
        .config_manager
        .is_experimental_mode()
        .await;
    Ok(service_origin(is_experimental, "hideout"))
}

#[tauri::command]
pub async fn get_hideout_ticket() -> Result<String, CommandError> {
    let ctx = account_ctx(None).await?;
    Ok(HideoutApi::ticket(&ctx.token, ctx.is_experimental).await?)
}
