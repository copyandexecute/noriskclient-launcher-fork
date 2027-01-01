use noriskclient_launcher_v3_lib::integrations::mrpack::{
    extract_bundled_mods, is_manifest_mod_path, is_replaced_by_client_override,
};
use std::collections::HashSet;
use std::io::Write;

#[test]
fn only_jars_in_mods_are_managed_mods() {
    assert!(is_manifest_mod_path("mods/sodium.jar"));
    assert!(is_manifest_mod_path("./mods\\Sodium.JAR"));
    assert!(is_manifest_mod_path("mods/sodium.jar.disabled"));
    assert!(!is_manifest_mod_path("mods/voxy-0.2.9-alpha-1.21.11.jar.source"));
    assert!(!is_manifest_mod_path("mods/readme.txt"));
    assert!(!is_manifest_mod_path("resourcepacks/pack.jar"));
}

#[tokio::test]
async fn only_the_jars_of_a_modpack_are_unpacked() {
    let dir = tempfile::tempdir().unwrap();
    let pack_path = dir.path().join("pack.mrpack");
    let mut writer = zip::ZipWriter::new(std::fs::File::create(&pack_path).unwrap());
    let options: zip::write::FileOptions<'_, ()> = zip::write::FileOptions::default();
    for (name, content) in [
        ("overrides/mods/own.jar", "own"),
        ("client-overrides/mods/client.jar", "client"),
        ("client-overrides/mods/both.jar", "client"),
        ("overrides/mods/both.jar", "everyone"),
        ("overrides/mods/off.jar.disabled", "off"),
        ("overrides/mods/../../escape.jar", "escape"),
        ("overrides/config/settings.json", "{}"),
        ("server-overrides/mods/server.jar", "server"),
    ] {
        writer.start_file(name, options).unwrap();
        writer.write_all(content.as_bytes()).unwrap();
    }
    writer.finish().unwrap();

    let target = dir.path().join("unpacked");
    std::fs::create_dir(&target).unwrap();
    let jars = extract_bundled_mods(&pack_path, &target).await.unwrap();

    assert_eq!(jars, [target.join("own.jar"), target.join("client.jar"), target.join("both.jar")]);
    assert_eq!(std::fs::read_to_string(&jars[0]).unwrap(), "own");
    assert_eq!(std::fs::read_to_string(&jars[2]).unwrap(), "client");
    assert_eq!(std::fs::read_dir(&target).unwrap().count(), 3);
    assert!(!dir.path().join("escape.jar").exists());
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
