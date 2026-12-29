use tauri::AppHandle;

use crate::bedrock;
use crate::error::CommandError;

#[cfg(desktop)]
#[tauri::command]
pub async fn is_bedrock_installed() -> bool {
    bedrock::is_installed()
}

#[tauri::command]
pub async fn start_bedrock(app: AppHandle, server: Option<String>) -> Result<(), CommandError> {
    bedrock::start(&app, server.as_deref())
}
