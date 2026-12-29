#[cfg(not(target_os = "android"))]
use tauri::AppHandle;

use super::ConsolePlayError;

#[cfg(target_os = "android")]
mod android {
    use serde_json::{json, Value};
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

    pub async fn ask_for_local_network(app: &AppHandle) -> Result<(), ConsolePlayError> {
        run(app, "askForLocalNetwork", json!({})).await.map_err(|e| {
            log::warn!("[ConsolePlay] The local network is not available: {e}");
            ConsolePlayError::NotAllowed
        })
    }

    pub async fn stay_awake(app: &AppHandle, awake: bool) {
        if let Err(e) = run(app, "stayAwake", json!({ "awake": awake })).await {
            log::warn!("[ConsolePlay] The screen did not follow: {e}");
        }
    }

    async fn run(app: &AppHandle, command: &str, args: Value) -> Result<(), tauri::plugin::mobile::PluginInvokeError> {
        app.state::<Device>().0.run_mobile_plugin_async(command, args).await
    }
}

#[cfg(target_os = "android")]
pub use android::{ask_for_local_network, plugin, stay_awake};

#[cfg(not(target_os = "android"))]
pub async fn ask_for_local_network(_app: &AppHandle) -> Result<(), ConsolePlayError> {
    Ok(())
}

#[cfg(target_os = "ios")]
pub async fn stay_awake(app: &AppHandle, awake: bool) {
    let _ = app.run_on_main_thread(move || crate::ios::keep_screen_on(awake));
}

#[cfg(desktop)]
pub async fn stay_awake(_app: &AppHandle, _awake: bool) {}
