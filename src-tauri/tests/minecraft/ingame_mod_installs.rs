use noriskclient_launcher_v3_lib::commands::content_command::InstallContentPayload;
use noriskclient_launcher_v3_lib::integrations::unified_mod::UnifiedVersion;
use noriskclient_launcher_v3_lib::minecraft::ingame_mod_installs::InstallRequest;
use noriskclient_launcher_v3_lib::state::profile_state::Profile;
use serde_json::json;

fn profile() -> Profile {
    serde_json::from_value(json!({
        "id": "8f14e45f-ceea-467a-9575-4a1a0d0b2c33",
        "name": "test",
        "path": "test",
        "game_version": "1.21.11",
        "loader": "fabric",
    }))
    .unwrap()
}

fn sodium(changes: serde_json::Value) -> UnifiedVersion {
    let mut version = json!({
        "id": "tFw0iWAk",
        "project_id": "AANobbMI",
        "source": "Modrinth",
        "name": "Sodium 0.8.0",
        "version_number": "0.8.0",
        "dependencies": [],
        "game_versions": ["1.21.10", "1.21.11"],
        "loaders": ["fabric", "quilt"],
        "files": [
            { "filename": "sodium-sources.jar", "url": "https://cdn.modrinth.com/s.jar", "size": 1, "hashes": {}, "primary": false },
            { "filename": "sodium.jar", "url": "https://cdn.modrinth.com/a.jar", "size": 1, "hashes": { "sha1": "abc" }, "primary": true },
        ],
        "date_published": "",
        "downloads": 1,
        "release_type": "release",
        "url": "",
    });
    version.as_object_mut().unwrap().extend(changes.as_object().unwrap().clone());
    serde_json::from_value(version).unwrap()
}

fn request() -> InstallRequest {
    serde_json::from_str(
        r#"{"project_id":"AANobbMI","version_id":"tFw0iWAk","title":"Sodium","timestamp":1}"#,
    )
    .unwrap()
}

#[test]
fn only_a_version_made_for_the_profile_is_accepted() {
    let refusal = |changes| request().refusal(&sodium(changes), &profile());
    assert_eq!(refusal(json!({})), None);
    assert!(refusal(json!({ "game_versions": ["1.20.1"] })).is_some());
    assert!(refusal(json!({ "loaders": ["neoforge"] })).is_some());
    assert!(refusal(json!({ "project_id": "someoneElse" })).is_some());
}

#[test]
fn the_profile_gets_the_primary_file_and_the_name_from_the_game() {
    let profile = profile();
    let payload = InstallContentPayload::for_mod(profile.id, "Sodium".into(), &sodium(json!({})));
    assert_eq!(payload.file_name, "sodium.jar");
    assert_eq!(payload.download_url, "https://cdn.modrinth.com/a.jar");
    assert_eq!(payload.file_hash_sha1.as_deref(), Some("abc"));
    assert_eq!(payload.content_name.as_deref(), Some("Sodium"));
}
