use noriskclient_launcher_v3_lib::state::skin_state::{SkinFolderImport, SkinManager};
use std::path::Path;

fn write_skin(path: &Path, shade: u8, slim: bool) {
    image::RgbaImage::from_fn(64, 64, |x, y| {
        let unused_by_slim_arms = (54..56).contains(&x) && (20..32).contains(&y);
        image::Rgba([shade, 20, 30, if slim && unused_by_slim_arms { 0 } else { 255 }])
    })
    .save(path)
    .unwrap();
}

fn names(import: &SkinFolderImport) -> Vec<&str> {
    import.added.iter().map(|skin| skin.name.as_str()).collect()
}

fn setup() -> (tempfile::TempDir, std::path::PathBuf, SkinManager) {
    let dir = tempfile::tempdir().unwrap();
    let folder = dir.path().join("skins");
    std::fs::create_dir(&folder).unwrap();
    let manager = SkinManager::new(dir.path().join("minecraft_skins.json")).unwrap();
    (dir, folder, manager)
}

#[tokio::test]
async fn several_skins_are_added_at_once_with_their_arms() {
    let (_dir, folder, manager) = setup();
    write_skin(&folder.join("Blue.png"), 1, false);
    write_skin(&folder.join("Green.PNG"), 2, true);

    let import = manager.import_folder(&folder).await.unwrap();

    assert_eq!(names(&import), ["Blue", "Green"]);
    let saved = manager.get_all_skins().await;
    assert_eq!(saved.iter().map(|skin| skin.variant.as_str()).collect::<Vec<_>>(), ["classic", "slim"]);
}

#[tokio::test]
async fn a_skin_deleted_in_the_launcher_stays_deleted_until_its_file_is_put_in_again() {
    let (_dir, folder, manager) = setup();
    let file = folder.join("Blue.png");
    write_skin(&file, 1, false);
    let id = manager.import_folder(&folder).await.unwrap().added[0].id.clone();
    manager.remove_skin(&id).await.unwrap();

    assert!(manager.import_folder(&folder).await.unwrap().added.is_empty());

    std::fs::remove_file(&file).unwrap();
    manager.import_folder(&folder).await.unwrap();
    write_skin(&file, 1, false);
    assert_eq!(names(&manager.import_folder(&folder).await.unwrap()), ["Blue"]);
}

#[tokio::test]
async fn a_picture_that_is_already_saved_is_not_added_twice() {
    let (_dir, folder, manager) = setup();
    write_skin(&folder.join("Blue.png"), 1, false);
    write_skin(&folder.join("Copy.png"), 1, false);
    manager.import_folder(&folder).await.unwrap();
    std::fs::rename(folder.join("Blue.png"), folder.join("Renamed.png")).unwrap();

    assert!(manager.import_folder(&folder).await.unwrap().added.is_empty());
    assert_eq!(manager.get_all_skins().await.len(), 1);
}

#[tokio::test]
async fn files_that_are_no_skin_are_named_once() {
    let (_dir, folder, manager) = setup();
    image::RgbaImage::new(300, 200).save(folder.join("Holiday.png")).unwrap();
    std::fs::write(folder.join("notes.txt"), "hi").unwrap();
    std::fs::write(folder.join("._Blue.png"), "hi").unwrap();

    assert_eq!(manager.import_folder(&folder).await.unwrap().unreadable, ["Holiday.png"]);
    assert!(manager.import_folder(&folder).await.unwrap().unreadable.is_empty());
}

#[tokio::test]
async fn a_missing_folder_changes_nothing() {
    let (dir, _, manager) = setup();

    let import = manager.import_folder(&dir.path().join("nothing")).await.unwrap();

    assert!(import.added.is_empty() && import.unreadable.is_empty());
}
