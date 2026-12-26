use noriskclient_launcher_v3_lib::integrations::unified_mod::*;
use noriskclient_launcher_v3_lib::state::profile_state::Mod;
use serde_json::json;
use std::collections::HashMap;

#[test]
fn finds_files_whose_fingerprint_was_replaced_by_the_project_id() {
    let request: UnifiedUpdateCheckRequest = serde_json::from_value(json!({
        "hashes": ["419699", "3528719163"], "algorithm": "sha1",
        "loaders": ["neoforge"], "game_versions": ["1.21.1"],
        "hash_fingerprints": {"419699": 419699, "3528719163": 3528719163u64},
        "hash_installed_info": {
            "419699": {"project_id": 419699, "file_id": 9608862},
            "3528719163": {"project_id": 283644, "file_id": 9153039}
        }
    }))
    .unwrap();

    assert_eq!(
        request.files_with_lost_fingerprint(),
        HashMap::from([(9608862, "419699".to_string())])
    );
}

fn modrinth_mod(project_id: &str, version_id: &str, sha1: &str) -> Mod {
    serde_json::from_value(json!({
        "source": {
            "type": "modrinth", "project_id": project_id, "version_id": version_id,
            "file_name": format!("{project_id}.jar"), "download_url": "", "file_hash_sha1": sha1
        },
        "enabled": true, "display_name": project_id, "version": null, "game_versions": null,
        "file_name_override": null, "modpack_origin": "modrinth:pack", "updates_enabled": false
    }))
    .unwrap()
}

fn curseforge_mod(project_id: &str, sha1: &str) -> Mod {
    serde_json::from_value(json!({
        "source": {
            "type": "curse_forge", "project_id": project_id, "file_id": "1",
            "file_name": "a.jar", "download_url": "", "file_hash_sha1": sha1,
            "file_fingerprint": null
        },
        "enabled": true, "display_name": project_id, "version": null, "game_versions": null,
        "file_name_override": null, "modpack_origin": null, "updates_enabled": true
    }))
    .unwrap()
}

#[test]
fn a_modpack_only_adds_the_mods_a_profile_does_not_have() {
    let installed = [modrinth_mod("sodium", "own", "a"), curseforge_mod("7", "b")];
    let pack = vec![
        modrinth_mod("sodium", "pack", "c"),
        modrinth_mod("lithium", "pack", "b"),
        modrinth_mod("iris", "pack", "d"),
    ];

    let (missing, already_there) = split_modpack_mods(&installed, pack, &HashMap::new());

    assert_eq!(already_there, 2);
    assert_eq!(missing.len(), 1);
    assert_eq!(missing[0].display_name.as_deref(), Some("iris"));
}

#[test]
fn mods_added_from_a_modpack_belong_to_the_profile_and_get_updates() {
    let (missing, _) = split_modpack_mods(&[], vec![modrinth_mod("iris", "pack", "d")], &HashMap::new());

    assert_eq!(missing[0].modpack_origin, None);
    assert!(missing[0].updates_enabled);
}

#[test]
fn a_mod_from_the_other_platform_is_not_added_twice() {
    let projects = HashMap::from([("cf-file".to_string(), "sodium".to_string())]);
    let from_modrinth = modrinth_mod("sodium", "v1", "mr-file");
    let from_curseforge = curseforge_mod("394468", "cf-file");

    let (missing, _) = split_modpack_mods(
        &[from_modrinth.clone()],
        vec![from_curseforge.clone()],
        &projects,
    );
    assert!(missing.is_empty());

    let (missing, _) = split_modpack_mods(&[from_curseforge], vec![from_modrinth], &projects);
    assert!(missing.is_empty());
}
