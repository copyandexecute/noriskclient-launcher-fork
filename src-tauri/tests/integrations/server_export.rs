use noriskclient_launcher_v3_lib::integrations::server_export::*;

#[test]
fn files_keep_the_place_a_server_expects() {
    assert_eq!(server_zip_path("config/a.toml").as_deref(), Some("config/a.toml"));
    assert_eq!(server_zip_path("mods/own.jar").as_deref(), Some("mods/own.jar"));
    assert_eq!(server_zip_path("custom_mods/old.jar").as_deref(), Some("mods/old.jar"));
}

#[test]
fn client_files_and_disabled_mods_stay_out() {
    for path in ["mods/nrc-1.21.11-fabric/client.jar", "mods/own.jar.disabled", "logs/latest.log"] {
        assert_eq!(server_zip_path(path), None, "{path}");
    }
}

#[tokio::test]
async fn own_jars_are_found_without_selecting_them() {
    let instance = tempfile::tempdir().unwrap();
    assert!(local_mod_jars(instance.path()).await.unwrap().is_empty());

    for file in ["mods/own.jar", "mods/off.jar.disabled", "mods/nrc-1.21.11-fabric/client.jar", "custom_mods/old.jar"] {
        let path = instance.path().join(file);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, b"jar").unwrap();
    }

    let jars = local_mod_jars(instance.path()).await.unwrap();
    assert_eq!(jars.keys().collect::<Vec<_>>(), ["mods/old.jar", "mods/own.jar"]);
}

#[test]
fn left_out_mods_are_gone_wherever_they_came_from() {
    let path = std::path::PathBuf::from("x");
    let mut files = ["config/zoom.jar", "mods/content.jar", "mods/zoom.jar"]
        .map(|name| (name.to_string(), path.clone()))
        .into();
    leave_out(&mut files, &["zoom.jar".to_string(), "unknown.jar".to_string()]);
    assert_eq!(files.keys().collect::<Vec<_>>(), ["config/zoom.jar", "mods/content.jar"]);
}
