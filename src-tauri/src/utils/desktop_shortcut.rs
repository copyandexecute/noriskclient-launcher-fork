use crate::error::{AppError, Result};
use std::path::{Path, PathBuf};
use uuid::Uuid;

const EXTENSION: &str = if cfg!(windows) { "lnk" } else { "desktop" };
const MAX_SAME_NAME: usize = 50;

pub fn create(profile_id: Uuid, profile_name: &str, icon_dir: &Path) -> Result<PathBuf> {
    if crate::utils::updater_utils::is_flatpak() {
        return Err(AppError::Other(
            "the Flatpak version has no access to the desktop folder".into(),
        ));
    }
    let desktop = dirs::desktop_dir()
        .filter(|dir| dir.is_dir())
        .ok_or_else(|| AppError::Other("no desktop folder found".into()))?;
    let path = free_path(&desktop, profile_name, profile_id)?;
    write_shortcut(&path, &launcher_path()?, profile_id, profile_name, icon_dir)?;
    Ok(path)
}

fn launcher_path() -> Result<PathBuf> {
    match std::env::var_os("APPIMAGE") {
        Some(appimage) => Ok(PathBuf::from(appimage)),
        None => Ok(std::env::current_exe()?),
    }
}

pub fn free_path(desktop: &Path, profile_name: &str, profile_id: Uuid) -> Result<PathBuf> {
    let sanitized = sanitize_filename::sanitize(profile_name);
    let name = match sanitized.trim() {
        "" => "NoRisk Client",
        name => name,
    };
    (1..=MAX_SAME_NAME)
        .map(|number| match number {
            1 => desktop.join(format!("{name}.{EXTENSION}")),
            _ => desktop.join(format!("{name} ({number}).{EXTENSION}")),
        })
        .find(|path| !path.exists() || starts_profile(path, profile_id))
        .ok_or_else(|| AppError::Other(format!("too many files named {name} on the desktop")))
}

fn starts_profile(shortcut: &Path, profile_id: Uuid) -> bool {
    let Ok(content) = std::fs::read(shortcut) else {
        return false;
    };
    let id = profile_id.to_string();
    let wide: Vec<u8> = id.encode_utf16().flat_map(u16::to_le_bytes).collect();
    contains(&content, id.as_bytes()) || contains(&content, &wide)
}

fn contains(content: &[u8], part: &[u8]) -> bool {
    content.windows(part.len()).any(|window| window == part)
}

#[cfg(target_os = "linux")]
fn write_shortcut(
    path: &Path,
    launcher: &Path,
    profile_id: Uuid,
    profile_name: &str,
    icon_dir: &Path,
) -> Result<()> {
    use std::os::unix::fs::PermissionsExt;

    std::fs::create_dir_all(icon_dir)?;
    let icon = icon_dir.join("shortcut-icon.png");
    std::fs::write(&icon, include_bytes!("../../icons/128x128.png"))?;
    std::fs::write(path, desktop_entry(launcher, profile_id, profile_name, &icon))?;
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o755))?;
    Ok(())
}

#[cfg(target_os = "linux")]
pub fn desktop_entry(launcher: &Path, profile_id: Uuid, profile_name: &str, icon: &Path) -> String {
    format!(
        "[Desktop Entry]\nType=Application\nName={}\nExec={} launch --profile {profile_id}\nIcon={}\nCategories=Game;\nTerminal=false\n",
        escape_value(profile_name),
        escape_value(&quote_exec(&launcher.to_string_lossy())),
        escape_value(&icon.to_string_lossy()),
    )
}

#[cfg(target_os = "linux")]
fn quote_exec(program: &str) -> String {
    let mut quoted = String::from("\"");
    for c in program.chars() {
        match c {
            '"' | '`' | '$' | '\\' => quoted.extend(['\\', c]),
            '%' => quoted.push_str("%%"),
            _ => quoted.push(c),
        }
    }
    quoted.push('"');
    quoted
}

#[cfg(target_os = "linux")]
fn escape_value(value: &str) -> String {
    value
        .replace('\\', "\\\\")
        .replace('\n', "\\n")
        .replace('\r', "\\r")
        .replace('\t', "\\t")
}

#[cfg(windows)]
fn write_shortcut(
    path: &Path,
    launcher: &Path,
    profile_id: Uuid,
    _profile_name: &str,
    _icon_dir: &Path,
) -> Result<()> {
    use windows::core::{Interface, HSTRING};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, IPersistFile, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::{IShellLinkW, ShellLink};

    let save = || -> windows::core::Result<()> {
        unsafe {
            let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
            link.SetPath(&HSTRING::from(launcher))?;
            link.SetArguments(&HSTRING::from(format!("launch --profile {profile_id}")))?;
            if let Some(folder) = launcher.parent() {
                link.SetWorkingDirectory(&HSTRING::from(folder))?;
            }
            link.cast::<IPersistFile>()?.Save(&HSTRING::from(path), true)
        }
    };

    let initialized = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }.is_ok();
    let saved = save();
    if initialized {
        unsafe { CoUninitialize() };
    }
    saved.map_err(|e| AppError::Other(format!("Windows could not save the shortcut: {e}")))
}

#[cfg(not(any(windows, target_os = "linux")))]
fn write_shortcut(_: &Path, _: &Path, _: Uuid, _: &str, _: &Path) -> Result<()> {
    Err(AppError::Other(
        "desktop shortcuts are not available on this system".into(),
    ))
}
