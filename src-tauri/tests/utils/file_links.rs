use noriskclient_launcher_v3_lib::utils::file_links::FileLinks;
use std::fs;
use std::path::PathBuf;

struct Setup {
    _root: tempfile::TempDir,
    links: FileLinks,
    profile: PathBuf,
    link: PathBuf,
    target: PathBuf,
}

async fn linked_file() -> Setup {
    let root = tempfile::tempdir().unwrap();
    let profile = root.path().join("profile");
    let link = profile.join("config").join("options.txt");
    let target = root.path().join("shared.txt");
    fs::create_dir_all(link.parent().unwrap()).unwrap();
    fs::write(&target, "fov:90").unwrap();
    fs::hard_link(&target, &link).unwrap();
    let links = FileLinks::new(root.path().join("file_links.json"));
    links.remember(&link, &target).await.unwrap();
    Setup { _root: root, links, profile, link, target }
}

#[tokio::test]
async fn a_linked_file_is_listed_in_its_profile_only() {
    let setup = linked_file().await;

    let listed = setup.links.list(&setup.profile).await.unwrap();
    assert_eq!(listed.len(), 1);
    assert_eq!(PathBuf::from(&listed[0].link_path), PathBuf::from("config").join("options.txt"));
    assert_eq!(PathBuf::from(&listed[0].target_path), setup.target);
    assert_eq!(listed[0].link_type, "hardlink");

    let other = setup.profile.with_file_name("other");
    assert!(setup.links.list(&other).await.unwrap().is_empty());
}

#[tokio::test]
async fn removing_a_linked_file_keeps_the_original() {
    let setup = linked_file().await;

    assert!(setup.links.remove(&setup.link).await.unwrap());

    assert!(!setup.link.exists());
    assert_eq!(fs::read_to_string(&setup.target).unwrap(), "fov:90");
    assert!(setup.links.list(&setup.profile).await.unwrap().is_empty());
}

#[tokio::test]
async fn a_file_that_replaced_the_link_is_neither_listed_nor_removed() {
    let setup = linked_file().await;
    fs::remove_file(&setup.link).unwrap();
    fs::write(&setup.link, "fov:70").unwrap();

    assert!(setup.links.list(&setup.profile).await.unwrap().is_empty());
    assert!(!setup.links.remove(&setup.link).await.unwrap());
    assert_eq!(fs::read_to_string(&setup.link).unwrap(), "fov:70");
}

#[cfg(unix)]
#[tokio::test]
async fn the_last_copy_is_never_removed() {
    let setup = linked_file().await;
    fs::remove_file(&setup.target).unwrap();
    std::os::unix::fs::symlink(&setup.link, &setup.target).unwrap();

    assert!(!setup.links.remove(&setup.link).await.unwrap());
    assert_eq!(fs::read_to_string(&setup.link).unwrap(), "fov:90");
}

#[tokio::test]
async fn an_unreadable_record_counts_as_empty() {
    let setup = linked_file().await;
    let record = setup.target.with_file_name("file_links.json");
    fs::write(&record, "{").unwrap();

    assert!(setup.links.list(&setup.profile).await.unwrap().is_empty());
}
