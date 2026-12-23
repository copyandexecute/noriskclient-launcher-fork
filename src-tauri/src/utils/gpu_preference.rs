use std::path::Path;

#[cfg(windows)]
use winreg::{enums::HKEY_CURRENT_USER, RegKey};

#[cfg(windows)]
const WINDOWS_PREFERENCES: &str = r"Software\Microsoft\DirectX\UserGpuPreferences";
#[cfg(windows)]
const REPLACED_PREFERENCES: &str = r"Software\NoRiskClient\Launcher\ReplacedGpuPreferences";
const PREFERENCE_KEY: &str = "GpuPreference=";
const HIGH_PERFORMANCE: &str = "GpuPreference=2;";

pub fn with_high_performance(preferences: &str) -> String {
    let others = preferences
        .split_terminator(';')
        .filter(|entry| !entry.is_empty() && !entry.starts_with(PREFERENCE_KEY));
    others.flat_map(|entry| [entry, ";"]).chain([HIGH_PERFORMANCE]).collect()
}

pub fn registry_name(java: &Path) -> String {
    let path = java.to_string_lossy().replace('/', "\\");
    path.strip_prefix(r"\\?\").unwrap_or(&path).to_string()
}

#[cfg(windows)]
pub fn apply(java: &Path, high_performance: bool) -> std::io::Result<()> {
    let name = registry_name(java);
    if high_performance {
        prefer_high_performance(&name)
    } else {
        restore(&name)
    }
}

#[cfg(windows)]
fn prefer_high_performance(name: &str) -> std::io::Result<()> {
    let user = RegKey::predef(HKEY_CURRENT_USER);
    let (preferences, _) = user.create_subkey(WINDOWS_PREFERENCES)?;
    let current: String = preferences.get_value(name).unwrap_or_default();
    let wanted = with_high_performance(&current);
    if current == wanted {
        return Ok(());
    }
    let (replaced, _) = user.create_subkey(REPLACED_PREFERENCES)?;
    replaced.set_value(name, &current)?;
    preferences.set_value(name, &wanted)
}

#[cfg(windows)]
fn restore(name: &str) -> std::io::Result<()> {
    let user = RegKey::predef(HKEY_CURRENT_USER);
    let Ok(replaced) = user.open_subkey(REPLACED_PREFERENCES) else {
        return Ok(());
    };
    let Ok(previous) = replaced.get_value::<String, _>(name) else {
        return Ok(());
    };
    let (preferences, _) = user.create_subkey(WINDOWS_PREFERENCES)?;
    let current: String = preferences.get_value(name).unwrap_or_default();
    if current == with_high_performance(&previous) {
        if previous.is_empty() {
            preferences.delete_value(name)?;
        } else {
            preferences.set_value(name, &previous)?;
        }
    }
    user.create_subkey(REPLACED_PREFERENCES)?.0.delete_value(name)
}

#[cfg(target_os = "linux")]
#[derive(Debug, Clone)]
pub struct RenderDevice {
    pub driver: String,
    pub pci_address: String,
    pub video_memory: u64,
}

#[cfg(target_os = "linux")]
pub fn high_performance_env(devices: &[RenderDevice]) -> Vec<(&'static str, String)> {
    if devices.len() < 2 {
        return Vec::new();
    }
    if devices.iter().any(|device| device.driver == "nvidia") {
        return vec![
            ("__NV_PRIME_RENDER_OFFLOAD", "1".to_string()),
            ("__VK_LAYER_NV_optimus", "NVIDIA_only".to_string()),
            ("__GLX_VENDOR_LIBRARY_NAME", "nvidia".to_string()),
        ];
    }
    devices
        .iter()
        .filter(|device| device.video_memory > 0)
        .max_by_key(|device| device.video_memory)
        .map(|device| ("DRI_PRIME", format!("pci-{}", device.pci_address.replace([':', '.'], "_"))))
        .into_iter()
        .collect()
}

#[cfg(target_os = "linux")]
pub fn apply(command: &mut std::process::Command) {
    const CHOSEN_BY_USER: [&str; 3] = ["DRI_PRIME", "__NV_PRIME_RENDER_OFFLOAD", "__GLX_VENDOR_LIBRARY_NAME"];
    if CHOSEN_BY_USER.iter().any(|name| std::env::var_os(name).is_some()) {
        return;
    }
    let env = high_performance_env(&super::webkit_gpu_linux::render_devices());
    if env.is_empty() {
        log::info!("No second graphics card to choose for the game");
        return;
    }
    log::info!("Starting the game on the high-performance graphics card: {env:?}");
    command.envs(env);
}
