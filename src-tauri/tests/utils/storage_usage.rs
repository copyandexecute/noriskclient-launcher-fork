use noriskclient_launcher_v3_lib::utils::path_utils::dir_size_without;
use noriskclient_launcher_v3_lib::utils::storage_usage::measure_profiles;
use noriskclient_launcher_v3_lib::utils::trash_utils::empty_trash;
use std::path::Path;
use uuid::Uuid;

fn write(path: &Path, bytes: usize) {
    std::fs::create_dir_all(path.parent().expect("parent")).expect("folder");
    std::fs::write(path, vec![0; bytes]).expect("file");
}

#[test]
fn profiles_are_listed_from_large_to_small_with_their_folders() {
    let root = tempfile::tempdir().expect("tempdir");
    let (small, large) = (root.path().join("small"), root.path().join("large"));
    write(&small.join("saves/world/level.dat"), 10);
    write(&large.join("options.txt"), 5);
    write(&large.join("screenshots/one.png"), 20);
    write(&large.join("saves/world/region/r.0.0.mca"), 100);
    std::fs::create_dir(large.join("mods")).expect("mods");

    let measured = measure_profiles(vec![
        (small, Uuid::new_v4(), "Small".into()),
        (large, Uuid::new_v4(), "Large".into()),
    ]);

    assert_eq!(measured.iter().map(|p| (p.names[0].as_str(), p.bytes)).collect::<Vec<_>>(), [("Large", 125), ("Small", 10)]);
    let folders: Vec<_> = measured[0].folders.iter().map(|f| (f.name.as_str(), f.bytes)).collect();
    assert_eq!(folders, [("saves", 100), ("screenshots", 20)]);
}

#[test]
fn profiles_that_share_a_folder_are_counted_once() {
    let root = tempfile::tempdir().expect("tempdir");
    let shared = root.path().join("new");
    write(&shared.join("options.txt"), 7);

    let measured = measure_profiles(vec![
        (shared.clone(), Uuid::new_v4(), "B".into()),
        (shared, Uuid::new_v4(), "A".into()),
    ]);

    assert_eq!(measured.len(), 1);
    assert_eq!((measured[0].names.clone(), measured[0].bytes), (vec!["A".to_string(), "B".to_string()], 7));
}

#[test]
fn a_profile_without_a_folder_takes_no_space() {
    let measured = measure_profiles(vec![("/does/not/exist".into(), Uuid::new_v4(), "New".into())]);
    assert_eq!((measured[0].bytes, measured[0].folders.len()), (0, 0));
}

#[test]
fn skipped_folders_are_not_counted() {
    let root = tempfile::tempdir().expect("tempdir");
    write(&root.path().join("logs/latest.log"), 3);
    write(&root.path().join("meta/java/bin"), 50);
    assert_eq!(dir_size_without(root.path(), &[root.path().join("meta/java")]), 3);
}

#[tokio::test]
async fn emptying_the_trash_leaves_everything_next_to_it() {
    let root = tempfile::tempdir().expect("tempdir");
    let trash = root.path().join("trash");
    let world = root.path().join("profiles/one/saves/world/level.dat");
    write(&trash.join("worlds/item/old/level.dat"), 10);
    write(&trash.join("profiles/item/.trashed_at"), 1);
    write(&world, 10);

    assert_eq!(empty_trash(&trash).await.expect("emptied"), 0);
    assert_eq!(dir_size_without(&trash, &[]), 0);
    assert!(world.is_file());
}

#[tokio::test]
async fn a_missing_trash_is_already_empty() {
    let root = tempfile::tempdir().expect("tempdir");
    assert_eq!(empty_trash(&root.path().join("trash")).await.expect("nothing to do"), 0);
}
