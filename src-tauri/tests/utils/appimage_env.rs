#![cfg(target_os = "linux")]

use noriskclient_launcher_v3_lib::utils::appimage_env::overrides;

#[test]
fn strips_only_the_appimage_entries() {
    let vars = [
        ("LD_LIBRARY_PATH", "/tmp/.mount_x/usr/lib/:/tmp/.mount_x/usr/lib64"),
        ("XDG_DATA_DIRS", "/tmp/.mount_x/usr/share:/usr/share:/usr/local/share"),
        ("GST_PLUGIN_SYSTEM_PATH_1_0", "/tmp/.mount_x/usr/lib/gstreamer-1.0"),
        ("HOME", "/home/player"),
        ("APPIMAGE", "/home/player/NoRisk.AppImage"),
    ]
    .map(|(key, value)| (key.into(), value.into()));
    let mut found = overrides("/tmp/.mount_x/", vars.into_iter());
    found.sort();
    assert_eq!(
        found,
        vec![
            ("GST_PLUGIN_SYSTEM_PATH_1_0".into(), None),
            ("LD_LIBRARY_PATH".into(), None),
            ("XDG_DATA_DIRS".into(), Some("/usr/share:/usr/local/share".into())),
        ]
    );
}

#[test]
fn a_link_opens_without_the_appimage_entries() {
    use std::os::unix::fs::PermissionsExt;
    use std::process::Command;

    let folder = tempfile::tempdir().unwrap();
    let appdir = folder.path().join("appdir");
    let host = folder.path().join("host");
    std::fs::create_dir_all(appdir.join("usr/bin")).unwrap();
    std::fs::create_dir_all(&host).unwrap();

    let packaging = concat!(env!("CARGO_MANIFEST_DIR"), "/../packaging/appimage");
    let installed = Command::new("bash").arg(format!("{packaging}/install-xdg-open.sh")).arg(&appdir).status().unwrap();
    assert!(installed.success());
    std::fs::create_dir_all(appdir.join("usr/lib")).unwrap();
    std::fs::write(appdir.join("usr/lib/libselinux.so.1"), "does not fit the sed of the system").unwrap();
    let browser = host.join("xdg-open");
    std::fs::write(&browser, "#!/bin/sh\nprintf '%s|' \"$1\" \"$LD_LIBRARY_PATH\" \"${GTK_PATH-unset}\" \"${APPDIR-unset}\"").unwrap();
    std::fs::set_permissions(&browser, std::fs::Permissions::from_mode(0o755)).unwrap();

    let opened = Command::new(appdir.join("usr/bin/xdg-open"))
        .arg("https://norisk.gg/?a=1&b=*")
        .env("APPDIR", &appdir)
        .env("PATH", format!("{}/usr/bin/:{}:/usr/bin:/bin", appdir.display(), host.display()))
        .env("LD_LIBRARY_PATH", format!("{}/usr/lib/:/opt/mesa/lib", appdir.display()))
        .env("GTK_PATH", appdir.join("usr/lib/gtk-3.0"))
        .output()
        .unwrap();

    assert_eq!(String::from_utf8_lossy(&opened.stdout), "https://norisk.gg/?a=1&b=*|/opt/mesa/lib|unset|unset|");
}
