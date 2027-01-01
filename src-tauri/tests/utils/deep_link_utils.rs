use noriskclient_launcher_v3_lib::utils::deep_link_utils::{
    is_deep_link_launch, parse_project_link, PendingDeepLinks,
};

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

fn project_link(link: &str) -> Option<(String, String)> {
    parse_project_link(&link.parse().unwrap()).map(|project| (project.source, project.project_id))
}

#[test]
fn a_launch_link_names_a_modrinth_or_curseforge_project() {
    assert_eq!(
        project_link("norisk://launch/modrinth/fabulously-optimized"),
        Some(("modrinth".into(), "fabulously-optimized".into()))
    );
    assert_eq!(
        project_link("norisk://launch/curseforge/396246/"),
        Some(("curseforge".into(), "396246".into()))
    );
}

#[test]
fn a_launch_link_with_anything_else_is_ignored() {
    for link in [
        "norisk://launch",
        "norisk://launch/modrinth",
        "norisk://launch/modrinth/",
        "norisk://launch/modrinth/a/b",
        "norisk://launch/modrinth/a%2F..%2Fb",
        "norisk://launch/curseforge/all-the-mods",
        "norisk://launch/elsewhere/abc",
    ] {
        assert_eq!(project_link(link), None, "{link}");
    }
}
