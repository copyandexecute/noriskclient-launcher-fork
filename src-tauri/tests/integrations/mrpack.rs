use noriskclient_launcher_v3_lib::integrations::mrpack::{
    is_manifest_mod_path, is_replaced_by_client_override,
};
use std::collections::HashSet;

#[test]
fn only_jars_in_mods_are_managed_mods() {
    assert!(is_manifest_mod_path("mods/sodium.jar"));
    assert!(is_manifest_mod_path("./mods\\Sodium.JAR"));
    assert!(is_manifest_mod_path("mods/sodium.jar.disabled"));
    assert!(!is_manifest_mod_path("mods/voxy-0.2.9-alpha-1.21.11.jar.source"));
    assert!(!is_manifest_mod_path("mods/readme.txt"));
    assert!(!is_manifest_mod_path("resourcepacks/pack.jar"));
}

#[test]
fn a_client_override_replaces_the_same_file_of_the_overrides() {
    let names: HashSet<String> = ["overrides/options.txt", "client-overrides/options.txt", "overrides/config/a.toml", "client-overrides/config/"]
        .map(str::to_string)
        .into();

    assert!(is_replaced_by_client_override("overrides/options.txt", &names));
    assert!(!is_replaced_by_client_override("client-overrides/options.txt", &names));
    assert!(!is_replaced_by_client_override("overrides/config/a.toml", &names));
    assert!(!is_replaced_by_client_override("overrides/", &names));
}
