use noriskclient_launcher_v3_lib::error::AppError;
use noriskclient_launcher_v3_lib::utils::world_archive::WorldArchive;
use std::io::Write;
use std::path::{Path, PathBuf};
use tempfile::TempDir;
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

fn archive_with(dir: &TempDir, files: &[(&str, &str)]) -> PathBuf {
    let path = dir.path().join("world.zip");
    let mut zip = ZipWriter::new(std::fs::File::create(&path).unwrap());
    for (name, content) in files {
        zip.start_file(*name, SimpleFileOptions::default()).unwrap();
        zip.write_all(content.as_bytes()).unwrap();
    }
    zip.finish().unwrap();
    path
}

fn extract(archive: &Path, target: &Path) {
    WorldArchive::open(archive).unwrap().extract_into(target).unwrap();
}

#[test]
fn extracts_a_world_at_the_top_of_the_archive() {
    let dir = tempfile::tempdir().unwrap();
    let archive = archive_with(&dir, &[("level.dat", "level"), ("region/r.0.0.mca", "region")]);
    let target = dir.path().join("target");

    extract(&archive, &target);

    assert_eq!(std::fs::read_to_string(target.join("level.dat")).unwrap(), "level");
    assert_eq!(std::fs::read_to_string(target.join("region/r.0.0.mca")).unwrap(), "region");
}

#[test]
fn extracts_only_the_world_folder_inside_the_archive() {
    let dir = tempfile::tempdir().unwrap();
    let archive = archive_with(
        &dir,
        &[
            ("readme.txt", "read me"),
            ("Castle/backup/level.dat", "old"),
            ("Castle/level.dat", "level"),
            ("Castle 2/notes.txt", "notes"),
        ],
    );
    let target = dir.path().join("target");

    extract(&archive, &target);

    assert_eq!(std::fs::read_to_string(target.join("level.dat")).unwrap(), "level");
    assert_eq!(std::fs::read_to_string(target.join("backup/level.dat")).unwrap(), "old");
    assert!(!target.join("readme.txt").exists());
    assert!(!target.join("notes.txt").exists());
}

#[test]
fn counts_only_the_files_of_the_world() {
    let dir = tempfile::tempdir().unwrap();
    let archive = archive_with(&dir, &[("readme.txt", "read me"), ("Castle/level.dat", "level")]);

    assert_eq!(WorldArchive::open(&archive).unwrap().unpacked_size().unwrap(), 5);
}

#[test]
fn never_writes_outside_the_target() {
    let dir = tempfile::tempdir().unwrap();
    let archive = archive_with(&dir, &[("level.dat", "level"), ("../escape.txt", "x"), ("a/../../escape.txt", "x")]);
    let target = dir.path().join("target");

    extract(&archive, &target);

    assert!(target.join("level.dat").is_file());
    assert!(!dir.path().join("escape.txt").exists());
}

#[test]
fn rejects_an_archive_without_a_world() {
    let dir = tempfile::tempdir().unwrap();
    let archive = archive_with(&dir, &[("readme.txt", "read me")]);

    assert!(matches!(WorldArchive::open(&archive), Err(AppError::InvalidInput(_))));
}
