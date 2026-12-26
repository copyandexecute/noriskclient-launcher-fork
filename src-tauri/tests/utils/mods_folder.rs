use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use noriskclient_launcher_v3_lib::utils::mods_folder::{list, switch_off, switch_on, SwitchedOffFile};

fn jar(dir: &Path, name: &str, id: &str) -> PathBuf {
    let path = dir.join(name);
    let mut zip = zip::ZipWriter::new(fs::File::create(&path).unwrap());
    zip.start_file("fabric.mod.json", zip::write::SimpleFileOptions::default()).unwrap();
    zip.write_all(format!(r#"{{"id":"{id}"}}"#).as_bytes()).unwrap();
    zip.finish().unwrap();
    path
}

fn names(dir: &Path) -> Vec<String> {
    let mut names: Vec<_> = fs::read_dir(dir).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
    names.sort();
    names
}

#[test]
fn only_active_jars_are_listed_with_their_ids() {
    let dir = tempfile::tempdir().unwrap();
    jar(dir.path(), "cool-mod.JAR", "coolmod");
    jar(dir.path(), "off.jar.disabled", "off");
    fs::write(dir.path().join("broken.jar"), "no zip").unwrap();
    fs::write(dir.path().join("notes.txt"), "").unwrap();
    fs::create_dir(dir.path().join("folder.jar")).unwrap();
    jar(dir.path(), "from-the-launcher.jar", "managed");
    fs::write(dir.path().join(".nrc-copied-mods"), "from-the-launcher.jar").unwrap();

    let found: Vec<_> = list(&[dir.path().to_path_buf(), dir.path().join("missing")]).into_iter().map(|m| (m.file_name, m.ids)).collect();

    assert_eq!(found, [("broken.jar".to_string(), vec![]), ("cool-mod.JAR".to_string(), vec!["coolmod".to_string()])]);
}

#[test]
fn switching_a_file_off_and_on_restores_the_folder() {
    let dir = tempfile::tempdir().unwrap();
    let path = jar(dir.path(), "coolmod-1.2.jar", "coolmod");

    let file = switch_off(&path).unwrap();
    assert_eq!(names(dir.path()), ["coolmod-1.2.jar.disabled"]);

    switch_on(&[dir.path().to_path_buf()], &file).unwrap();
    assert_eq!(names(dir.path()), ["coolmod-1.2.jar"]);
}

#[test]
fn an_older_switched_off_file_is_never_overwritten() {
    let dir = tempfile::tempdir().unwrap();
    let path = jar(dir.path(), "coolmod.jar", "coolmod");
    fs::write(dir.path().join("coolmod.jar.disabled"), "older").unwrap();

    let file = switch_off(&path).unwrap();
    assert_eq!(names(dir.path()), ["coolmod (2).jar.disabled", "coolmod.jar.disabled"]);
    assert_eq!(fs::read_to_string(dir.path().join("coolmod.jar.disabled")).unwrap(), "older");

    switch_on(&[dir.path().to_path_buf()], &file).unwrap();
    assert_eq!(names(dir.path()), ["coolmod.jar", "coolmod.jar.disabled"]);
}

#[test]
fn undo_stays_inside_the_mods_folder() {
    let root = tempfile::tempdir().unwrap();
    let mods = root.path().join("mods");
    fs::create_dir(&mods).unwrap();
    fs::write(root.path().join("evil.jar.disabled"), "").unwrap();
    fs::write(mods.join("a.jar.disabled"), "").unwrap();
    let dirs = [mods.clone()];
    let undo = |jar: &str, parked: &str| switch_on(&dirs, &SwitchedOffFile { jar: jar.to_string(), parked: parked.to_string() });

    assert!(undo("evil.jar", "../evil.jar.disabled").is_err());
    assert!(undo("../a.jar", "a.jar.disabled").is_err());
    assert!(undo("a.exe", "a.jar.disabled").is_err());
    fs::write(mods.join("a.jar"), "new").unwrap();
    assert!(undo("a.jar", "a.jar.disabled").is_err());
    assert_eq!(fs::read_to_string(mods.join("a.jar")).unwrap(), "new");
}
