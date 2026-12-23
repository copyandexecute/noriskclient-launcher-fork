use crate::error::Result;
use crate::state::State;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::LazyLock;
use tauri::AppHandle;
use tauri_plugin_deep_link::DeepLinkExt;
use tokio::sync::watch;
use uuid::Uuid;

static LAUNCHER_OPENED: LazyLock<watch::Sender<bool>> = LazyLock::new(|| watch::Sender::new(false));
static TAKEN: AtomicBool = AtomicBool::new(false);

pub fn launcher_opened() {
    LAUNCHER_OPENED.send_replace(true);
}

pub async fn take_profile(app: &AppHandle) -> Result<Option<Uuid>> {
    if TAKEN.swap(true, Ordering::Relaxed) {
        return Ok(None);
    }
    let _ = LAUNCHER_OPENED.subscribe().wait_for(|opened| *opened).await;

    let state = State::get().await?;
    let config = state.config_manager.get_config().await;
    if !config.launch_last_profile_on_open || opened_for_something_else(app) {
        return Ok(None);
    }
    if state.process_manager.is_game_active().await {
        log::info!("Not starting the last profile, a game is already running");
        return Ok(None);
    }
    Ok(config.last_played_profile)
}

fn opened_for_something_else(app: &AppHandle) -> bool {
    std::env::args().len() > 1 || matches!(app.deep_link().get_current(), Ok(Some(_)))
}
