use noriskclient_launcher_v3_lib::sync::model::{SyncPackModEntry, SyncTarget, SyncTargetKind};
use noriskclient_launcher_v3_lib::sync::transfer::{
    open_archive, unpacked_size, write_archive, SyncPackManifest,
};
use serde_json::json;
use std::fs;
use std::io::{Read, Write};
use std::path::Path;
use uuid::Uuid;

fn target(path: &str, external_path: Option<&str>) -> SyncTarget {
    SyncTarget {
        id: Uuid::new_v4(),
        path: path.to_string(),
        enabled: true,
        kind: SyncTargetKind::FileCopy,
        external_path: external_path.map(str::to_string),
    }
}

fn modrinth_mod(name: &str, download_url: &str) -> SyncPackModEntry {
    serde_json::from_value(json!({
        "source": {
            "type": "modrinth",
            "project_id": "AABBCC",
            "version_id": "v1",
            "file_name": "example.jar",
            "download_url": download_url,
            "file_hash_sha1": null
        },
        "enabled": true,
        "display_name": name,
        "version_overrides": { "1.21.11": { "type": "pin", "version_id": "abc123" } }
    }))
    .unwrap()
}

fn manifest(targets: Vec<SyncTarget>, mods: Vec<SyncPackModEntry>) -> SyncPackManifest {
    SyncPackManifest::new("My pack".to_string(), Some("Shared".to_string()), targets, mods)
}

fn write_zip(path: &Path, entries: &[(&str, &[u8])]) {
    let mut zip = zip::ZipWriter::new(fs::File::create(path).unwrap());
    for (name, data) in entries {
        zip.start_file(*name, zip::write::SimpleFileOptions::default()).unwrap();
        zip.write_all(data).unwrap();
    }
    zip.finish().unwrap();
}

#[test]
fn an_exported_pack_comes_back_with_files_jars_and_mods() {
    let dir = tempfile::tempdir().unwrap();
    let (master, jar, file) = (dir.path().join("master"), dir.path().join("own.jar"), dir.path().join("a.norisksync"));
    fs::create_dir_all(master.join("config/deep")).unwrap();
    fs::write(master.join("config/deep/a.json"), "{}").unwrap();
    fs::write(master.join("options.txt"), "fov:1").unwrap();
    fs::write(master.join("leftover.txt"), "old").unwrap();
    fs::write(&jar, "jar").unwrap();

    let sent = manifest(
        vec![target("config", None), target("options.txt", None)],
        vec![modrinth_mod("Example", "https://cdn.modrinth.com/example.jar")],
    );
    write_archive(sent, &master, &[jar], &file).unwrap();

    let mut archive = open_archive(&file).unwrap();
    let (files, mods) = (dir.path().join("new/files"), dir.path().join("new/mods"));
    archive.extract(&files, &mods).unwrap();

    assert_eq!(archive.manifest.name, "My pack");
    assert_eq!(archive.manifest.description.as_deref(), Some("Shared"));
    assert_eq!(archive.manifest.targets.len(), 2);
    assert_eq!(archive.manifest.mods[0].version_overrides.len(), 1);
    assert!(archive.rejected_mods.is_empty());
    assert_eq!(fs::read_to_string(files.join("config/deep/a.json")).unwrap(), "{}");
    assert_eq!(fs::read_to_string(files.join("options.txt")).unwrap(), "fov:1");
    assert_eq!(fs::read_to_string(mods.join("own.jar")).unwrap(), "jar");
    assert!(!files.join("leftover.txt").exists());
}

#[test]
fn a_linked_folder_is_exported_without_telling_where_it_was() {
    let dir = tempfile::tempdir().unwrap();
    let (linked, file) = (dir.path().join("private-name"), dir.path().join("a.norisksync"));
    fs::create_dir_all(&linked).unwrap();
    fs::write(linked.join("a.json"), "{}").unwrap();

    let sent = manifest(vec![target("config", linked.to_str())], vec![]);
    write_archive(sent, &dir.path().join("master"), &[], &file).unwrap();

    let mut archive = open_archive(&file).unwrap();
    let files = dir.path().join("new/files");
    archive.extract(&files, &dir.path().join("new/mods")).unwrap();
    assert_eq!(fs::read_to_string(files.join("config/a.json")).unwrap(), "{}");

    let mut json = String::new();
    let mut zip = zip::ZipArchive::new(fs::File::open(&file).unwrap()).unwrap();
    zip.by_name("syncpack.json").unwrap().read_to_string(&mut json).unwrap();
    assert!(!json.contains("private-name"));
}

#[test]
fn an_import_never_points_at_a_folder_outside_the_pack() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("a.norisksync");
    let json = serde_json::to_vec(&manifest(vec![target("config", Some("/etc"))], vec![])).unwrap();
    write_zip(&file, &[("syncpack.json", &json)]);
    assert_eq!(open_archive(&file).unwrap().manifest.targets[0].external_path, None);
}

#[test]
fn an_import_refuses_files_that_leave_the_pack() {
    let dir = tempfile::tempdir().unwrap();
    let json = serde_json::to_vec(&manifest(vec![target("config", None)], vec![])).unwrap();
    for name in ["files/../../evil.txt", "files/config/../../../evil.txt", "mods/../evil.jar", "mods/evil.exe"] {
        let file = dir.path().join("a.norisksync");
        write_zip(&file, &[("syncpack.json", &json), (name, b"x")]);
        let mut archive = open_archive(&file).unwrap();
        assert!(archive.extract(&dir.path().join("p/files"), &dir.path().join("p/mods")).is_err(), "{name}");
    }
}

#[test]
fn an_import_refuses_folders_the_launcher_manages() {
    let dir = tempfile::tempdir().unwrap();
    for path in ["mods", "../outside", "versions/1.21"] {
        let file = dir.path().join("a.norisksync");
        let json = serde_json::to_vec(&manifest(vec![target(path, None)], vec![])).unwrap();
        write_zip(&file, &[("syncpack.json", &json)]);
        assert!(open_archive(&file).is_err(), "{path}");
    }
}

#[test]
fn an_import_leaves_out_mods_from_a_wrong_address() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("a.norisksync");
    let mods = vec![
        modrinth_mod("Good", "https://cdn.modrinth.com/example.jar"),
        modrinth_mod("Bad", "https://example.com/example.jar"),
    ];
    write_zip(&file, &[("syncpack.json", &serde_json::to_vec(&manifest(vec![], mods)).unwrap())]);
    let archive = open_archive(&file).unwrap();
    assert_eq!(archive.manifest.mods.len(), 1);
    assert_eq!(archive.rejected_mods, ["Bad"]);
}

#[test]
fn the_unpacked_size_counts_shared_files_and_own_jars() {
    let dir = tempfile::tempdir().unwrap();
    let (master, jar) = (dir.path().join("master"), dir.path().join("own.jar"));
    fs::create_dir_all(master.join("config")).unwrap();
    fs::write(master.join("config/a.json"), "12345").unwrap();
    fs::write(master.join("leftover.txt"), "not shared").unwrap();
    fs::write(&jar, "123").unwrap();

    let sent = manifest(vec![target("config", None)], vec![]);
    assert_eq!(unpacked_size(&sent, &master, &[jar]).unwrap(), 8);
}
