use noriskclient_launcher_v3_lib::minecraft::api::client_release_api::ClientRelease;
use serde_json::{json, Value};

fn release(features: Vec<Value>) -> ClientRelease {
    let release: ClientRelease = serde_json::from_value(json!({
        "product": "client",
        "version": "26.4.1",
        "date": "2026-12-28",
        "title": "Quick search",
        "intro": "Find everything",
        "cover": "/api/v1/payback/content/releases/media/a/cover.png",
        "features": features,
        "changes": [],
        "fixes": []
    }))
    .unwrap();
    release.with_absolute_media(false)
}

#[test]
fn pictures_get_the_address_of_the_api() {
    let release = release(vec![
        json!({ "id": "a", "title": "A", "text": "", "media": "/api/v1/payback/content/releases/media/b/demo.gif" }),
        json!({ "id": "b", "title": "B", "text": "", "media": "https://cdn.norisk.gg/demo.gif" }),
        json!({ "id": "c", "title": "C", "text": "", "media": null }),
    ]);
    let media: Vec<_> = release.features.iter().map(|feature| feature.media.as_deref()).collect();
    assert_eq!(release.cover.as_deref(), Some("https://api.norisk.gg/api/v1/payback/content/releases/media/a/cover.png"));
    assert_eq!(
        media,
        [
            Some("https://api.norisk.gg/api/v1/payback/content/releases/media/b/demo.gif"),
            Some("https://cdn.norisk.gg/demo.gif"),
            None,
        ]
    );
}

#[test]
fn a_broken_feature_is_skipped_and_the_rest_stays() {
    let release = release(vec![json!({ "id": "a" }), json!({ "id": "b", "title": "B", "media": null })]);
    assert_eq!(release.features.len(), 1);
    assert_eq!(release.features[0].title, "B");
}
