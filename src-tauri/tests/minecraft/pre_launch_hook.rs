use noriskclient_launcher_v3_lib::minecraft::run_pre_launch_hook;

#[test]
fn a_missing_program_names_the_hook_and_where_to_change_it() {
    let error = run_pre_launch_hook("nrc-missing-program --now", &std::env::temp_dir())
        .unwrap_err()
        .to_string();

    assert!(error.contains("Pre-launch hook \"nrc-missing-program\""), "{error}");
    assert!(error.contains("Settings > Advanced > Game Hooks"), "{error}");
}

#[cfg(unix)]
#[test]
fn a_hook_runs_with_its_arguments_in_the_game_folder() {
    let folder = tempfile::tempdir().unwrap();

    run_pre_launch_hook("touch first second", folder.path()).unwrap();

    assert!(folder.path().join("first").exists());
    assert!(folder.path().join("second").exists());
}

#[cfg(unix)]
#[test]
fn a_failing_hook_reports_its_exit_code() {
    let error = run_pre_launch_hook("false", &std::env::temp_dir()).unwrap_err().to_string();

    assert!(error.contains("exit code: 1"), "{error}");
}

#[cfg(windows)]
#[test]
fn the_example_shown_on_windows_starts() {
    run_pre_launch_hook("cmd /c echo Starting game...", &std::env::temp_dir()).unwrap();
}

#[cfg(target_os = "linux")]
#[test]
fn a_hook_does_not_get_the_libraries_of_the_appimage() {
    let folder = tempfile::tempdir().unwrap();
    let hook = folder.path().join("hook.sh");
    std::fs::write(&hook, "printf %s \"$LD_LIBRARY_PATH\" > libraries").unwrap();

    let status = std::process::Command::new(std::env::current_exe().unwrap())
        .args(["--ignored", "--exact", "pre_launch_hook::hook_started_from_an_appimage"])
        .env("APPIMAGE", "/home/player/NoRisk.AppImage")
        .env("APPDIR", "/tmp/.mount_x")
        .env("LD_LIBRARY_PATH", "/tmp/.mount_x/usr/lib:/opt/mesa/lib")
        .env("NRC_TEST_HOOK_FOLDER", folder.path())
        .status()
        .unwrap();

    assert!(status.success());
    assert_eq!(std::fs::read_to_string(folder.path().join("libraries")).unwrap(), "/opt/mesa/lib");
}

#[cfg(target_os = "linux")]
#[test]
#[ignore = "started by a_hook_does_not_get_the_libraries_of_the_appimage"]
fn hook_started_from_an_appimage() {
    let folder = std::env::var("NRC_TEST_HOOK_FOLDER").unwrap();
    run_pre_launch_hook("sh hook.sh", folder.as_ref()).unwrap();
}
