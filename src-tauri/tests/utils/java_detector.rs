use noriskclient_launcher_v3_lib::utils::java_detector::find_custom_java;
use std::os::unix::fs::PermissionsExt;
use std::path::PathBuf;
use tempfile::TempDir;

fn java(folder: &TempDir, major: u32) -> PathBuf {
    let bin = folder.path().join(format!("jdk-{major}"));
    std::fs::create_dir_all(&bin).unwrap();
    let path = bin.join("java");
    let script = format!("#!/bin/sh\necho 'openjdk version \"{major}.0.1\"' >&2\necho '    os.arch = amd64' >&2\n");
    std::fs::write(&path, script).unwrap();
    std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).unwrap();
    path
}

#[tokio::test]
async fn the_java_of_the_profile_comes_before_the_java_of_the_launcher() {
    let folder = TempDir::new().unwrap();
    let (newer, same) = (java(&folder, 25), java(&folder, 21));

    let found = find_custom_java(Some(&newer), Some(&same), 21, false).await.unwrap();

    assert_eq!(found.path, newer);
}

#[tokio::test]
async fn the_java_of_the_launcher_is_used_when_the_profile_has_none_that_fits() {
    let folder = TempDir::new().unwrap();
    let (too_old, same) = (java(&folder, 17), java(&folder, 21));

    assert_eq!(find_custom_java(None, Some(&same), 21, false).await.unwrap().path, same);
    assert_eq!(find_custom_java(Some(&too_old), Some(&same), 21, false).await.unwrap().path, same);
}

#[tokio::test]
async fn a_java_of_the_launcher_with_another_version_or_gone_is_ignored() {
    let folder = TempDir::new().unwrap();
    let newer = java(&folder, 25);

    assert!(find_custom_java(None, Some(&newer), 21, false).await.is_none());
    assert!(find_custom_java(None, Some(&folder.path().join("java")), 21, false).await.is_none());
}
