use noriskclient_launcher_v3_lib::state::profile_groups::{can_rename_group, move_group_folder};
use std::fs;

const GROUPS: [&str; 3] = ["Farming", "farming", "PvP"];

#[test]
fn a_group_can_get_a_free_name() {
    assert!(can_rename_group(&GROUPS, "farming", "Building"));
    assert!(can_rename_group(&GROUPS, "farming", "FARMING"));
}

#[test]
fn a_group_cannot_take_the_name_or_folder_of_another_group() {
    assert!(!can_rename_group(&GROUPS, "farming", "pvp"));
    assert!(!can_rename_group(&GROUPS, "farming", "Pv:P"));
}

#[test]
fn built_in_and_unusable_names_are_refused() {
    for name in ["NRC", "NoRisk Client", "server", "Modpacks", "all", "", "..", "???"] {
        assert!(!can_rename_group(&GROUPS, "farming", name), "{name:?}");
        assert!(!can_rename_group(&GROUPS, name, "Building"), "{name:?}");
    }
}

#[tokio::test]
async fn the_shared_folder_moves_with_its_worlds() {
    let root = tempfile::tempdir().unwrap();
    let (from, to) = (root.path().join("farming"), root.path().join("building"));
    fs::create_dir_all(from.join("saves/World")).unwrap();
    fs::create_dir(&to).unwrap();

    move_group_folder(&from, &to).await.unwrap();

    assert!(to.join("saves/World").exists());
    assert!(!from.exists());
}

#[tokio::test]
async fn a_folder_with_files_is_never_replaced() {
    let root = tempfile::tempdir().unwrap();
    let (from, to) = (root.path().join("farming"), root.path().join("building"));
    fs::create_dir_all(from.join("saves/Mine")).unwrap();
    fs::create_dir_all(to.join("saves/Other")).unwrap();

    assert!(move_group_folder(&from, &to).await.is_err());

    assert!(from.join("saves/Mine").exists());
    assert!(to.join("saves/Other").exists());
}
