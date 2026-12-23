use crate::error::{AppError, CommandError};
use crate::utils::{startup_launch, updater_utils};
use tauri::AppHandle;
use tauri_plugin_autostart::ManagerExt;
use uuid::Uuid;

type Result<T> = std::result::Result<T, CommandError>;

#[tauri::command]
pub fn get_autostart_enabled(app: AppHandle) -> Result<Option<bool>> {
    if updater_utils::is_flatpak() {
        return Ok(None);
    }
    app.autolaunch().is_enabled().map(Some).map_err(autostart_error)
}

#[tauri::command]
pub fn set_autostart_enabled(app: AppHandle, enabled: bool) -> Result<()> {
    let autostart = app.autolaunch();
    let changed = if enabled { autostart.enable() } else { autostart.disable() };
    changed.map_err(autostart_error)
}

#[tauri::command]
pub async fn take_startup_profile(app: AppHandle) -> Result<Option<Uuid>> {
    Ok(startup_launch::take_profile(&app).await?)
}

fn autostart_error(error: tauri_plugin_autostart::Error) -> CommandError {
    AppError::Other(format!("Could not access the autostart entry: {error}")).into()
}
