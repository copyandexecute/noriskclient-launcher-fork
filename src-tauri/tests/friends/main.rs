use noriskclient_launcher_v3_lib::friends::models::{ApiFriendsFriendUser, FriendsFriendUser};
use serde_json::{json, Value};

fn friend(other_user: Value) -> FriendsFriendUser {
    let api: ApiFriendsFriendUser = serde_json::from_value(json!({
        "noriskUser": {"uuid": other_user["uuid"], "ign": "Alex"},
        "otherUser": other_user,
        "onlineState": "ONLINE",
        "server": null
    }))
    .unwrap();
    api.into()
}

const UUID: &str = "26a4fcde-de39-4ff0-8ea1-786582b7d8ee";

#[test]
fn the_favorite_comes_from_the_backend() {
    for favorite in [true, false] {
        let friend = friend(json!({"uuid": UUID, "hasPingNotification": true, "isFavorite": favorite}));
        assert_eq!(serde_json::to_value(friend).unwrap()["favorite"], json!(favorite));
    }
}

#[test]
fn a_backend_without_favorites_leaves_the_favorite_unknown() {
    let friend = friend(json!({"uuid": UUID, "hasPingNotification": true}));
    assert_eq!(serde_json::to_value(friend).unwrap()["favorite"], Value::Null);
}
