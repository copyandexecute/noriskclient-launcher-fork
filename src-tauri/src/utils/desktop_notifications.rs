use std::borrow::Cow;

use tauri::{AppHandle, Manager};
use tauri_plugin_notification::NotificationExt;

use crate::error::{AppError, Result};
use crate::state::state_manager::State;
use crate::utils::{main_window, streaming_detect};

const TITLE: &str = "NoRisk Client";

pub fn open_launcher_on_click(app: &AppHandle) {
    let handle = app.clone();
    if let Err(e) = app.notification().on_action(move |_| main_window::show(&handle)) {
        log::warn!("Clicks on desktop notifications will not open the launcher: {e}");
    }
}

pub async fn show(app: &AppHandle, message: &str) -> Result<()> {
    let config = State::get().await?.config_manager.get_config().await;
    if !config.desktop_notifications
        || streaming_detect::streamer_mode_active(config.streamer_mode, streaming_detect::streaming_detected())
        || is_launcher_in_front(app)
    {
        return Ok(());
    }
    app.notification()
        .builder()
        .title(TITLE)
        .body(if cfg!(target_os = "linux") { escape_markup(message) } else { message.into() })
        .show()
        .map_err(|e| AppError::Other(format!("the desktop notification was refused: {e}")))
}

fn is_launcher_in_front(app: &AppHandle) -> bool {
    app.windows()
        .values()
        .any(|window| window.is_visible().unwrap_or(false) && window.is_focused().unwrap_or(false))
}

pub fn escape_markup(text: &str) -> Cow<'_, str> {
    if !text.contains(['&', '<', '>']) {
        return text.into();
    }
    text.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").into()
}
