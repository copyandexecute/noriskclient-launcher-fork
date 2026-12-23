use noriskclient_launcher_v3_lib::integrations::local_server::*;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use uuid::Uuid;

fn write(root: &Path, file: &str, content: &str) -> PathBuf {
    let path = root.join(file);
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(&path, content).unwrap();
    path
}

fn read(root: &Path, file: &str) -> String {
    std::fs::read_to_string(root.join(file)).unwrap()
}

#[test]
fn profiles_with_the_same_name_get_their_own_server() {
    let (first, second) = (Uuid::from_u128(1 << 100), Uuid::from_u128(2 << 100));
    assert_ne!(server_folder_name("SMP", first), server_folder_name("SMP", second));
    assert!(!server_folder_name("../a/b", first).contains('/'));
}

#[tokio::test]
async fn an_update_replaces_the_mods_of_the_profile_and_keeps_the_ones_of_the_player() {
    let (instance, server) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    let old = write(instance.path(), "old.jar", "old");
    let new = write(instance.path(), "new.jar", "new");

    place_mods(server.path(), &BTreeMap::from([("old.jar".to_string(), old)])).await.unwrap();
    write(server.path(), "mods/added-by-hand.jar", "mine");
    place_mods(server.path(), &BTreeMap::from([("new.jar".to_string(), new)])).await.unwrap();

    assert!(!server.path().join("mods/old.jar").exists());
    assert_eq!(read(server.path(), "mods/new.jar"), "new");
    assert_eq!(read(server.path(), "mods/added-by-hand.jar"), "mine");
}

#[tokio::test]
async fn settings_changed_on_the_server_are_kept() {
    let (instance, server) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    write(instance.path(), "config/a.json", "profile");
    write(instance.path(), "config/deep/b.toml", "profile");
    write(instance.path(), "options.txt", "profile");
    write(server.path(), "config/a.json", "server");

    copy_missing_configs(instance.path(), server.path()).await.unwrap();

    assert_eq!(read(server.path(), "config/a.json"), "server");
    assert_eq!(read(server.path(), "config/deep/b.toml"), "profile");
    assert!(!server.path().join("options.txt").exists());
}

#[tokio::test]
async fn own_mods_are_found_without_disabled_ones_and_the_client() {
    let instance = tempfile::tempdir().unwrap();
    for file in ["mods/own.jar", "mods/off.jar.disabled", "mods/nrc-1.21.11-fabric/client.jar", "custom_mods/older.jar"] {
        write(instance.path(), file, "jar");
    }
    let jars = own_mod_jars(instance.path()).await.unwrap();
    assert_eq!(jars.keys().collect::<Vec<_>>(), ["older.jar", "own.jar"]);
}

#[test]
fn start_scripts_survive_special_characters_in_the_path() {
    let unix = unix_start_script("/home/o'neil/java", 2048);
    assert!(unix.contains(r"'/home/o'\''neil/java' -Xmx2048M -jar server.jar nogui"), "{unix}");
    let windows = windows_start_script(r"C:\100%\bin\javaw.exe", 2048);
    assert!(windows.contains(r#""C:\100%%\bin\java.exe" -Xmx2048M"#), "{windows}");
}
