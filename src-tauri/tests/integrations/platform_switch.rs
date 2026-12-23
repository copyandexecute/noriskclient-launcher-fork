use noriskclient_launcher_v3_lib::integrations::modrinth::{ModrinthFile, ModrinthHashes, ModrinthVersion};
use noriskclient_launcher_v3_lib::integrations::mod_lookup::mod_from_modrinth_version;
use noriskclient_launcher_v3_lib::integrations::platform_switch::is_same_file;
use noriskclient_launcher_v3_lib::state::profile_state::ModSource;

fn curseforge(sha1: Option<&str>) -> ModSource {
    ModSource::CurseForge {
        project_id: "394468".to_string(),
        file_id: "1".to_string(),
        file_name: "sodium.jar".to_string(),
        download_url: "https://example.invalid/sodium.jar".to_string(),
        file_hash_sha1: sha1.map(str::to_string),
        file_fingerprint: Some(1),
    }
}

fn file(name: &str, sha1: &str, primary: bool) -> ModrinthFile {
    ModrinthFile {
        hashes: ModrinthHashes {
            sha512: None,
            sha1: Some(sha1.to_string()),
        },
        url: format!("https://example.invalid/{name}"),
        filename: name.to_string(),
        primary,
        size: 1,
        file_type: None,
    }
}

#[test]
fn a_file_with_another_checksum_is_not_taken() {
    assert!(is_same_file(&curseforge(Some("aa")), &curseforge(Some("AA"))));
    assert!(!is_same_file(&curseforge(Some("aa")), &curseforge(Some("bb"))));
}

#[test]
fn the_file_with_the_searched_checksum_wins_over_the_primary_one() {
    let mut version: ModrinthVersion = serde_json::from_value(serde_json::json!({
        "id": "v", "project_id": "p", "author_id": "a", "featured": false,
        "name": "n", "version_number": "1", "changelog": null, "dependencies": [],
        "game_versions": [], "version_type": "release", "loaders": ["fabric"],
        "date_published": "2026-01-01T00:00:00Z", "downloads": 0, "files": []
    }))
    .expect("version");
    version.files = vec![file("main.jar", "aa", true), file("extra.jar", "bb", false)];

    let entry = mod_from_modrinth_version(&version, Some("bb".to_string())).expect("entry");

    assert!(matches!(entry.source, ModSource::Modrinth { ref file_name, .. } if file_name == "extra.jar"));
}
