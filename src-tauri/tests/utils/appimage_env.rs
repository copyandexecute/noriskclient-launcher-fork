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
    let mut found = overrides("/tmp/.mount_x/", None, vars.into_iter());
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
fn the_game_does_not_get_the_system_libraries_the_appimage_put_first() {
    let restored = |path: &str| {
        let vars = [("LD_LIBRARY_PATH".into(), path.into()), ("HOME".into(), "/home/player".into())];
        overrides("/tmp/.mount_x", Some("/usr/lib"), vars.into_iter())
    };
    assert_eq!(restored("/usr/lib"), vec![("LD_LIBRARY_PATH".into(), None)]);
    assert_eq!(
        restored("/usr/lib:/opt/mesa/lib"),
        vec![("LD_LIBRARY_PATH".into(), Some("/opt/mesa/lib".into()))]
    );
}
