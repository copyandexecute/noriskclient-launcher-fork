use tauri::plugin::{Builder, TauriPlugin};
use tauri::Wry;

#[cfg(target_os = "android")]
mod platform {
    use serde::Deserialize;
    use std::sync::OnceLock;
    use tauri::plugin::{PluginApi, PluginHandle};
    use tauri::Wry;

    const PACKAGE: &str = "gg.norisk.NoRiskClientLauncherV3";

    static CALLS: OnceLock<PluginHandle<Wry>> = OnceLock::new();

    #[derive(Deserialize)]
    struct Begun {
        microphone: bool,
    }

    pub fn setup(api: PluginApi<Wry, ()>) -> Result<(), Box<dyn std::error::Error>> {
        let _ = CALLS.set(api.register_android_plugin(PACKAGE, "CallPlugin")?);
        Ok(())
    }

    pub async fn begin_call() -> bool {
        let Some(calls) = CALLS.get() else { return false };
        match calls.run_mobile_plugin_async::<Begun>("begin", ()).await {
            Ok(begun) => begun.microphone,
            Err(e) => {
                log::warn!("[Voice] Could not prepare the phone for a call: {e}");
                false
            }
        }
    }

    pub async fn end_call() {
        let Some(calls) = CALLS.get() else { return };
        if let Err(e) = calls.run_mobile_plugin_async::<()>("end", ()).await {
            log::warn!("[Voice] Could not release the phone after a call: {e}");
        }
    }
}

#[cfg(target_os = "ios")]
mod platform {
    use norisk_voice::device::{activate_session, ask_for_microphone, release_session};
    use std::sync::Mutex;
    use tauri::plugin::PluginApi;
    use tauri::Wry;
    use tokio::sync::oneshot;

    pub fn setup(_: PluginApi<Wry, ()>) -> Result<(), Box<dyn std::error::Error>> {
        Ok(())
    }

    async fn microphone_allowed() -> bool {
        let (answered, answer) = oneshot::channel();
        let answered = Mutex::new(Some(answered));
        ask_for_microphone(move |granted| {
            if let Some(answered) = answered.lock().ok().and_then(|mut waiting| waiting.take()) {
                let _ = answered.send(granted);
            }
        });
        answer.await.unwrap_or(false)
    }

    pub async fn begin_call() -> bool {
        let microphone = microphone_allowed().await;
        if let Err(e) = activate_session() {
            log::warn!("[Voice] Could not prepare the phone for a call: {e}");
        }
        microphone
    }

    pub async fn end_call() {
        release_session();
    }
}

pub use platform::{begin_call, end_call};

pub fn plugin() -> TauriPlugin<Wry> {
    Builder::new("calls").setup(|_, api| platform::setup(api)).build()
}
