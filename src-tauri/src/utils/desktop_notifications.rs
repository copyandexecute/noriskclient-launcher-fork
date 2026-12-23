use tauri::{AppHandle, Manager};
use tauri_plugin_notification::NotificationExt;

use crate::error::{AppError, Result};
use crate::utils::main_window;

pub fn open_launcher_on_click(app: &AppHandle) {
    let handle = app.clone();
    if let Err(e) = app.notification().on_action(move |_| main_window::show(&handle)) {
        log::warn!("Clicks on desktop notifications will not open the launcher: {e}");
    }
}

pub fn show_in_background(app: &AppHandle, title: &str, message: &str) -> Result<()> {
    if is_launcher_in_front(app) {
        return Ok(());
    }
    app.notification()
        .builder()
        .title(title)
        .body(message)
        .show()
        .map_err(|e| AppError::Other(format!("the desktop notification was refused: {e}")))
}

fn is_launcher_in_front(app: &AppHandle) -> bool {
    app.windows()
        .values()
        .any(|window| window.is_visible().unwrap_or(false) && window.is_focused().unwrap_or(false))
}
