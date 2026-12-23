use noriskclient_launcher_v3_lib::integrations::modrinth::*;
use std::collections::HashMap;

#[test]
fn reads_ids_from_a_cdn_link() {
    let url = "https://cdn.modrinth.com/data/4XJZeZbM/versions/kD7KNe4P/letsdo-API-fabric-1.2.15-fabric.jar";
    assert_eq!(
        ids_from_cdn_url(url),
        Some(("4XJZeZbM".to_string(), "kD7KNe4P".to_string()))
    );
}

#[test]
fn rejects_links_from_elsewhere() {
    assert_eq!(
        ids_from_cdn_url("https://example.com/data/a/versions/b/c.jar"),
        None
    );
    assert_eq!(
        ids_from_cdn_url("https://cdn.modrinth.com/other/a/versions/b/c.jar"),
        None
    );
    assert_eq!(
        ids_from_cdn_url("https://cdn.modrinth.com/data/a/files/b/c.jar"),
        None
    );
}

#[test]
fn rejects_a_truncated_link() {
    assert_eq!(
        ids_from_cdn_url("https://cdn.modrinth.com/data/4XJZeZbM"),
        None
    );
    assert_eq!(
        ids_from_cdn_url("https://cdn.modrinth.com/data/4XJZeZbM/versions"),
        None
    );
    assert_eq!(ids_from_cdn_url(""), None);
}

#[test]
fn accepts_the_hosts_modrinth_allows() {
    assert!(is_whitelisted_modpack_url(
        "https://cdn.modrinth.com/data/a/versions/b/c.jar"
    ));
    assert!(is_whitelisted_modpack_url(
        "https://github.com/o/r/releases/x.jar"
    ));
    assert!(is_whitelisted_modpack_url(
        "https://raw.githubusercontent.com/o/r/main/x.jar"
    ));
    assert!(is_whitelisted_modpack_url(
        "https://gitlab.com/o/r/-/raw/main/x.jar"
    ));
}

#[test]
fn rejects_other_hosts_and_plain_http() {
    assert!(!is_whitelisted_modpack_url("https://example.com/x.jar"));
    assert!(!is_whitelisted_modpack_url(
        "https://evil.cdn.modrinth.com.attacker.net/x.jar"
    ));
    assert!(!is_whitelisted_modpack_url(
        "http://cdn.modrinth.com/data/a/versions/b/c.jar"
    ));
    assert!(!is_whitelisted_modpack_url(""));
}

fn version_of(version_type: &str) -> ModrinthVersion {
    serde_json::from_value(serde_json::json!({
        "id": version_type,
        "project_id": "AANobbMI",
        "author_id": "author",
        "featured": false,
        "name": version_type,
        "version_number": version_type,
        "version_type": version_type,
        "dependencies": [],
        "game_versions": ["1.21.1"],
        "loaders": ["neoforge"],
        "files": [],
        "date_published": "2026-05-25T13:19:01Z"
    }))
    .unwrap()
}

fn versions(entries: &[(&str, &str)]) -> HashMap<String, ModrinthVersion> {
    entries
        .iter()
        .map(|(hash, version_type)| (hash.to_string(), version_of(version_type)))
        .collect()
}

#[test]
fn only_mods_offered_a_less_stable_version_leave_their_channel() {
    let installed = versions(&[("stable", "release"), ("current", "release"), ("beta", "beta")]);
    let updates = versions(&[("stable", "alpha"), ("current", "release"), ("beta", "beta")]);

    assert_eq!(
        hashes_leaving_channel(&updates, &installed, &ModrinthVersionType::Release),
        vec!["stable".to_string()]
    );
    assert!(hashes_leaving_channel(&updates, &installed, &ModrinthVersionType::Beta).is_empty());
}

#[test]
fn a_channel_accepts_updates_that_are_at_least_as_stable() {
    use ModrinthVersionType::*;
    assert_eq!(Release.update_channels(), vec![Release]);
    assert_eq!(Beta.update_channels(), vec![Release, Beta]);
    assert_eq!(Alpha.update_channels(), vec![Release, Beta, Alpha]);
}
