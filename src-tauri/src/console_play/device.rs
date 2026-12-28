#[cfg(not(target_os = "android"))]
use tauri::AppHandle;

use super::ConsolePlayError;

#[cfg(target_os = "android")]
mod android {
    use serde_json::json;
    use tauri::plugin::{Builder, PluginHandle, TauriPlugin};
    use tauri::{AppHandle, Manager, Wry};

    use super::ConsolePlayError;

    struct Device(PluginHandle<Wry>);

    pub fn plugin() -> TauriPlugin<Wry> {
        Builder::new("console-play")
            .setup(|app, api| {
                app.manage(Device(api.register_android_plugin("gg.norisk.NoRiskClientLauncherV3", "ConsolePlayPlugin")?));
                Ok(())
            })
            .build()
    }

    pub async fn prepare(app: &AppHandle) -> Result<(), ConsolePlayError> {
        run(app, "prepare").await.map_err(|e| {
            log::warn!("[ConsolePlay] The local network is not available: {e}");
            ConsolePlayError::NotAllowed
        })
    }

    pub async fn rest(app: &AppHandle) {
        if let Err(e) = run(app, "rest").await {
            log::warn!("[ConsolePlay] The screen may stay on: {e}");
        }
    }

    async fn run(app: &AppHandle, command: &str) -> Result<(), tauri::plugin::mobile::PluginInvokeError> {
        app.state::<Device>().0.run_mobile_plugin_async(command, json!({})).await
    }
}

#[cfg(target_os = "android")]
pub use android::{plugin, prepare, rest};

#[cfg(target_os = "ios")]
pub async fn prepare(app: &AppHandle) -> Result<(), ConsolePlayError> {
    keep_screen_on(app, true);
    Ok(())
}

#[cfg(target_os = "ios")]
pub async fn rest(app: &AppHandle) {
    keep_screen_on(app, false);
}

#[cfg(target_os = "ios")]
fn keep_screen_on(app: &AppHandle, on: bool) {
    let _ = app.run_on_main_thread(move || crate::ios::keep_screen_on(on));
}

#[cfg(desktop)]
pub async fn prepare(_app: &AppHandle) -> Result<(), ConsolePlayError> {
    Ok(())
}

#[cfg(desktop)]
pub async fn rest(_app: &AppHandle) {}
