use std::ffi::OsString;

use once_cell::sync::Lazy;

type Override = (OsString, Option<OsString>);

const SYSTEM_LIBRARIES: &str = "NORISK_SYSTEM_LIBRARIES";

static HOST_OVERRIDES: Lazy<Vec<Override>> = Lazy::new(|| {
    if std::env::var_os("APPIMAGE").is_none() {
        return Vec::new();
    }
    let Some(appdir) = std::env::var("APPDIR").ok() else {
        return Vec::new();
    };
    let system_libraries = std::env::var(SYSTEM_LIBRARIES).ok();
    overrides(&appdir, system_libraries.as_deref(), std::env::vars_os())
});

pub fn overrides(
    appdir: &str,
    system_libraries: Option<&str>,
    vars: impl Iterator<Item = (OsString, OsString)>,
) -> Vec<Override> {
    let appdir = appdir.trim_end_matches('/');
    if appdir.is_empty() {
        return Vec::new();
    }
    vars.filter_map(|(key, value)| {
        let text = value.to_str()?;
        if key == "LD_LIBRARY_PATH" {
            if let Some(own) = system_libraries.and_then(|added| text.strip_prefix(added)) {
                let own = own.trim_start_matches(':');
                return Some((key, (!own.is_empty()).then(|| own.into())));
            }
        }
        if !text.contains(appdir) {
            return None;
        }
        let kept: Vec<&str> = text
            .split(':')
            .filter(|entry| !entry.is_empty() && !entry.starts_with(appdir))
            .collect();
        Some((key, (!kept.is_empty()).then(|| kept.join(":").into())))
    })
    .collect()
}

pub fn restore_host_std(command: &mut std::process::Command) {
    for (key, value) in HOST_OVERRIDES.iter() {
        match value {
            Some(value) => command.env(key, value),
            None => command.env_remove(key),
        };
    }
}

pub fn restore_host_tokio(command: &mut tokio::process::Command) {
    for (key, value) in HOST_OVERRIDES.iter() {
        match value {
            Some(value) => command.env(key, value),
            None => command.env_remove(key),
        };
    }
}
