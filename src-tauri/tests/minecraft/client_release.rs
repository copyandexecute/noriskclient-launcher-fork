use noriskclient_launcher_v3_lib::minecraft::api::client_release_api::{ClientRelease, ClientReleaseList};
use serde_json::json;

fn cover_of(cover: Option<&str>) -> Option<String> {
    let release: ClientRelease =
        serde_json::from_value(json!({ "version": "26.4.1", "date": "2026-12-28", "cover": cover })).unwrap();
    release.with_absolute_cover(false).cover
}

#[test]
fn the_cover_gets_the_address_of_the_api() {
    assert_eq!(
        cover_of(Some("/api/v1/payback/content/releases/media/a/cover.png")).as_deref(),
        Some("https://api.norisk.gg/api/v1/payback/content/releases/media/a/cover.png")
    );
    assert_eq!(cover_of(Some("https://cdn.norisk.gg/cover.png")).as_deref(), Some("https://cdn.norisk.gg/cover.png"));
    assert_eq!(cover_of(None), None);
}

#[test]
fn a_broken_release_is_skipped_and_the_next_one_counts() {
    let list: ClientReleaseList = serde_json::from_value(json!({
        "releases": [{ "date": "2026-12-28" }, { "version": "26.4.1", "date": "2026-12-24", "cover": null }]
    }))
    .unwrap();
    assert_eq!(list.releases.len(), 1);
    assert_eq!(list.releases[0].version, "26.4.1");
}
