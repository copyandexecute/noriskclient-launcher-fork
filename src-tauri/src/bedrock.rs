use log::{info, warn};
use norisk_console::Destination;
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;
use url::Url;

use crate::console_play::{server_address, ConsolePlayError};
use crate::error::CommandError;

const START: &str = "minecraft://";
const CONNECT: &str = "minecraft://connect/";

pub fn start_link(server: Option<&Destination>) -> String {
    let Some(server) = server else {
        return START.to_string();
    };
    let port = server.port.to_string();
    Url::parse_with_params(CONNECT, [("serverUrl", server.host.as_str()), ("serverPort", port.as_str())])
        .expect("the connect link is valid")
        .into()
}

pub fn start(app: &AppHandle, server: Option<&str>) -> Result<(), CommandError> {
    let server = server.map(|input| server_address(input).ok_or(ConsolePlayError::InvalidAddress)).transpose()?;
    info!("[Bedrock] Starting, {}", if server.is_some() { "straight to a server" } else { "title screen" });
    app.opener()
        .open_url(start_link(server.as_ref()), None::<&str>)
        .map_err(|e| did_not_start(&e.to_string()))
}

fn did_not_start(reason: &str) -> CommandError {
    warn!("[Bedrock] Did not start: {reason}");
    CommandError {
        message: format!("Minecraft Bedrock did not start: {reason}"),
        kind: "Bedrock".to_string(),
        translatable_key: Some("bedrock.error.not_started".to_string()),
        args: None,
        status: None,
    }
}

#[cfg(windows)]
pub fn is_installed() -> bool {
    use windows::core::w;
    use windows::Win32::Storage::Packaging::Appx::GetPackagesByPackageFamily;

    let (mut packages, mut names_length) = (0, 0);
    let _ = unsafe {
        GetPackagesByPackageFamily(
            w!("Microsoft.MinecraftUWP_8wekyb3d8bbwe"),
            &mut packages,
            None,
            &mut names_length,
            windows::core::PWSTR::null(),
        )
    };
    packages > 0
}

#[cfg(all(desktop, not(windows)))]
pub fn is_installed() -> bool {
    false
}
