use noriskclient_launcher_v3_lib::minecraft::launch::applet_game_folder::{
    may_ignore_game_directory, point_default_folder_at,
};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

fn default_folder(home: &Path) -> PathBuf {
    home.join(if cfg!(target_os = "macos") { "Library/Application Support/minecraft" } else { ".minecraft" })
}

#[test]
fn only_vanilla_versions_before_1_6_are_affected() {
    let wrapper = "net.minecraft.launchwrapper.Launch";
    assert!(may_ignore_game_directory(wrapper, "pre-1.6"));
    assert!(!may_ignore_game_directory(wrapper, "1.8"));
    assert!(!may_ignore_game_directory("net.minecraft.client.main.Main", "pre-1.6"));
}

#[tokio::test]
async fn files_in_the_default_folder_land_in_the_profile() {
    let dir = tempfile::tempdir().unwrap();
    let home = dir.path().join("home");

    for profile in ["first", "first", "moved"] {
        let game = dir.path().join(profile);
        fs::create_dir_all(&game).unwrap();
        point_default_folder_at(&mut Command::new("java"), &home, &game).await.unwrap();
        fs::write(default_folder(&home).join("options.txt"), profile).unwrap();
        assert_eq!(fs::read_to_string(game.join("options.txt")).unwrap(), profile);
    }

    assert_eq!(fs::read_to_string(dir.path().join("first/options.txt")).unwrap(), "first");
}

#[tokio::test]
async fn a_deleted_profile_folder_does_not_block_the_next_start() {
    let dir = tempfile::tempdir().unwrap();
    let (home, old, new) = (dir.path().join("home"), dir.path().join("old"), dir.path().join("new"));
    fs::create_dir_all(&old).unwrap();
    fs::create_dir_all(&new).unwrap();
    point_default_folder_at(&mut Command::new("java"), &home, &old).await.unwrap();
    fs::remove_dir_all(&old).unwrap();

    point_default_folder_at(&mut Command::new("java"), &home, &new).await.unwrap();
    fs::write(default_folder(&home).join("a"), "a").unwrap();
    assert!(new.join("a").exists());
}

#[tokio::test]
async fn a_real_folder_in_the_way_is_never_deleted() {
    let dir = tempfile::tempdir().unwrap();
    let world = default_folder(dir.path()).join("saves/world");
    fs::create_dir_all(&world).unwrap();

    assert!(point_default_folder_at(&mut Command::new("java"), dir.path(), dir.path()).await.is_err());
    assert!(world.exists());
}
