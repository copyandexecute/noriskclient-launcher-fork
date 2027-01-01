use noriskclient_launcher_v3_lib::utils::deep_link_utils::{is_deep_link_launch, pack_file_from_args, PendingDeepLinks};

#[test]
fn queues_until_first_take_then_stops_queueing() {
    let pending = PendingDeepLinks::default();
    assert!(pending.queue_if_not_ready("a", serde_json::json!({"code": "X"})));
    assert!(pending.queue_if_not_ready("b", serde_json::json!(1)));

    let drained = pending.take();
    assert_eq!(drained.len(), 2);
    assert_eq!(drained[0].event, "a");
    assert_eq!(drained[1].event, "b");

    assert!(!pending.queue_if_not_ready("c", serde_json::json!(null)));
    assert!(pending.take().is_empty());
}

#[test]
fn keeps_only_newest_entry_per_event_type() {
    let pending = PendingDeepLinks::default();
    pending.queue_if_not_ready("support", serde_json::json!({"code": "OLD"}));
    pending.queue_if_not_ready("auth", serde_json::json!(1));
    pending.queue_if_not_ready("support", serde_json::json!({"code": "NEW"}));
    let drained = pending.take();
    assert_eq!(drained.len(), 2);
    assert_eq!(drained[0].event, "auth");
    assert_eq!(drained[1].payload["code"], "NEW");
}

#[test]
fn a_second_start_by_a_deep_link_is_recognised() {
    let exe = r"C:\launcher\noriskclient-launcher-v3.exe".to_string();
    assert!(is_deep_link_launch(&[exe.clone(), "norisk://support/request?code=ABC".into()]));
    assert!(!is_deep_link_launch(&[exe.clone(), "launch".into(), "--profile".into(), "x".into()]));
    assert!(!is_deep_link_launch(&[exe.clone(), "https://norisk.gg".into()]));
    assert!(!is_deep_link_launch(&[exe]));
}

fn started_with(arg: &str) -> Vec<String> {
    vec!["launcher".into(), arg.into()]
}

#[test]
fn a_start_with_a_modpack_file_opens_that_file() {
    let folder = tempfile::tempdir().unwrap();
    for name in ["My Pack.mrpack", "Shared.noriskpack", "UPPER.MRPACK"] {
        let pack = folder.path().join(name);
        std::fs::write(&pack, b"").unwrap();
        let url = url::Url::from_file_path(&pack).unwrap();

        assert_eq!(pack_file_from_args(&started_with(name), folder.path()), Some(pack.clone()));
        assert_eq!(pack_file_from_args(&started_with(pack.to_str().unwrap()), "/".as_ref()), Some(pack.clone()));
        assert_eq!(pack_file_from_args(&started_with(url.as_str()), "/".as_ref()), Some(pack));
    }
}

#[test]
fn other_starts_open_no_modpack() {
    let folder = tempfile::tempdir().unwrap();
    std::fs::write(folder.path().join("notes.txt"), b"").unwrap();
    std::fs::create_dir(folder.path().join("folder.mrpack")).unwrap();

    for arg in ["notes.txt", "missing.mrpack", "folder.mrpack", "launch", "norisk://auth/bridge?sessionId=a.mrpack"] {
        assert_eq!(pack_file_from_args(&started_with(arg), folder.path()), None);
    }
    assert_eq!(pack_file_from_args(&["launcher".into()], folder.path()), None);
}
