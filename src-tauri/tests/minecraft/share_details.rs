use noriskclient_launcher_v3_lib::minecraft::api::share_api::{OwnShares, ShareDetails};

fn details(json: &str) -> ShareDetails {
    serde_json::from_str(json).unwrap()
}

#[test]
fn nothing_picked_shares_with_the_server_and_the_default_expiry() {
    let picked = details("{}");
    assert_eq!(picked.title(), None);
    assert!(!picked.hide_server);
    assert_eq!(picked.expiry.days, None);
    assert!(!picked.expiry.permanent);
}

#[test]
fn the_dialog_choices_reach_the_share() {
    let picked = details(r#"{"title":"  Clutch on Hypixel  ","expiry":{"days":7},"hideServer":true}"#);
    assert_eq!(picked.title(), Some("Clutch on Hypixel"));
    assert!(picked.hide_server);
    assert_eq!(picked.expiry.days, Some(7));
}

#[test]
fn a_blank_title_falls_back_to_the_file_name() {
    assert_eq!(details(r#"{"title":"   "}"#).title(), None);
}

#[test]
fn own_shares_are_read_from_the_server_answer() {
    let shares: OwnShares = serde_json::from_str(
        r#"{
            "items": [
                {
                    "slug": "pinned", "title": "Base", "pageUrl": "https://norisk.gg/share/screenshot/pinned",
                    "createdAt": 1, "pinned": true, "views": 3,
                    "media": [{"id": "a", "kind": "image", "url": "https://ugc.norisk.gg/a.png", "previewUrl": "https://ugc.norisk.gg/a.jpg"}]
                },
                {
                    "slug": "log", "pageUrl": "https://norisk.gg/share/log/log", "createdAt": 2, "expiresAt": 9,
                    "media": [{"id": "b", "kind": "text", "url": "https://ugc.norisk.gg/b.txt"}]
                }
            ],
            "limits": {"expiryDays": 30},
            "pinned": 1
        }"#,
    )
    .unwrap();
    assert_eq!(shares.items[0].expires_at, None);
    assert_eq!(shares.items[0].media[0].preview_url.as_deref(), Some("https://ugc.norisk.gg/a.jpg"));
    assert_eq!(shares.items[1].title, None);
    assert_eq!(shares.items[1].media[0].kind, "text");
}
