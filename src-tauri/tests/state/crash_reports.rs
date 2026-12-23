use chrono::Utc;
use noriskclient_launcher_v3_lib::state::process_state::newest_crash_report;
use std::time::{Duration, SystemTime};

#[tokio::test]
async fn finds_the_newest_crash_report() {
    let folder = tempfile::tempdir().unwrap();
    let now = SystemTime::now();
    for (name, hours_ago) in [("crash-old.txt", 48), ("crash-new.txt", 2), ("notes.txt", 1)] {
        let file = std::fs::File::create(folder.path().join(name)).unwrap();
        file.set_modified(now - Duration::from_secs(hours_ago * 3600)).unwrap();
    }
    let hours_ago = |hours| Some(Utc::now() - chrono::Duration::hours(hours));

    let (newest, _) = newest_crash_report(folder.path(), None).await.unwrap().unwrap();
    assert_eq!(newest, folder.path().join("crash-new.txt"));
    assert!(newest_crash_report(folder.path(), hours_ago(3)).await.unwrap().is_some());
    assert!(newest_crash_report(folder.path(), hours_ago(1)).await.unwrap().is_none());
    assert!(newest_crash_report(&folder.path().join("missing"), None).await.unwrap().is_none());
}
