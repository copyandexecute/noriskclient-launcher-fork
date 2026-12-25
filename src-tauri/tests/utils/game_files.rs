use std::path::Path;
use std::time::Duration;

use noriskclient_launcher_v3_lib::utils::game_files::{
    is_expired, json_files, now_ms, read, remove_leftovers_in, write,
};

fn names(dir: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(dir)
        .unwrap()
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    names
}

fn make_older(path: &Path, age: Duration) {
    let file = std::fs::File::options().write(true).open(path).unwrap();
    file.set_modified(std::time::SystemTime::now() - age).unwrap();
}

#[test]
fn writing_creates_the_folder_and_leaves_only_the_file_behind() {
    let root = tempfile::tempdir().unwrap();
    let dir = root.path().join("discord");
    let file = dir.join("launcher.json");
    write(&file, &serde_json::json!({ "state": "Idling" })).unwrap();
    write(&file, &serde_json::json!({ "state": "In Game" })).unwrap();

    assert_eq!(read::<serde_json::Value>(&file).unwrap()["state"], "In Game");
    assert_eq!(names(&dir), ["launcher.json"]);
}

#[test]
fn an_unreadable_file_gets_a_second_chance_and_is_removed_later() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("handback.1.json");
    std::fs::write(&file, "{\"account_id\":").unwrap();

    assert!(read::<serde_json::Value>(&file).is_none());
    assert!(file.exists(), "it may still be written");

    make_older(&file, Duration::from_secs(120));
    assert!(read::<serde_json::Value>(&file).is_none());
    assert!(!file.exists());
}

#[test]
fn only_finished_files_of_the_asked_kind_are_listed() {
    let dir = tempfile::tempdir().unwrap();
    for name in ["client.1.json", "client.2.json.99.tmp", "launcher.json", "client.txt"] {
        std::fs::write(dir.path().join(name), "{}").unwrap();
    }
    assert_eq!(json_files(dir.path(), "client."), [dir.path().join("client.1.json")]);
    assert!(json_files(&dir.path().join("missing"), "").is_empty());
}

#[tokio::test]
async fn leftovers_of_crashed_games_go_and_waiting_requests_stay() {
    let dir = tempfile::tempdir().unwrap();
    let old = ["client.1.json", "client.1.json.5.tmp", ".tmpAb12", "AANobbMI.failed", "AANobbMI.json", "launcher.json"];
    for name in old {
        let path = dir.path().join(name);
        std::fs::write(&path, "{}").unwrap();
        make_older(&path, Duration::from_secs(7200));
    }
    std::fs::write(dir.path().join("client.2.json"), "{}").unwrap();

    assert_eq!(remove_leftovers_in(dir.path(), Duration::from_secs(3600)).await, 4);
    assert_eq!(names(dir.path()), ["AANobbMI.json", "client.2.json", "launcher.json"]);
}

#[test]
fn a_timestamp_from_a_clock_that_runs_ahead_is_not_expired() {
    assert!(is_expired(now_ms() - 31_000, Duration::from_secs(30)));
    assert!(!is_expired(now_ms() - 29_000, Duration::from_secs(30)));
    assert!(!is_expired(now_ms() + 60_000, Duration::from_secs(30)));
}
