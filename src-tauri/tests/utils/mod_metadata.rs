use noriskclient_launcher_v3_lib::utils::mod_metadata::ModMetadata;

fn declared_icon_path(metadata_file: &str, content: &str) -> Option<String> {
    ModMetadata::parse(metadata_file, content).icon
}

#[test]
fn fabric_icon_string_is_used() {
    let json = r#"{"id":"nrc","icon":"assets/nrc/icon.png"}"#;
    assert_eq!(declared_icon_path("fabric.mod.json", json).as_deref(), Some("assets/nrc/icon.png"));
}

#[test]
fn fabric_icon_map_picks_largest_size() {
    let json = r#"{"icon":{"16":"small.png","128":"big.png","64":"mid.png"}}"#;
    assert_eq!(declared_icon_path("fabric.mod.json", json).as_deref(), Some("big.png"));
}

#[test]
fn quilt_icon_is_read_from_metadata() {
    let json = r#"{"quilt_loader":{"metadata":{"icon":"/assets/q/icon.png"}}}"#;
    assert_eq!(declared_icon_path("quilt.mod.json", json).as_deref(), Some("assets/q/icon.png"));
}

#[test]
fn forge_logo_file_is_read() {
    let toml = "modLoader=\"javafml\"\n[[mods]]\nmodId=\"x\"\nlogoFile = \"logo.png\" # comment\n";
    assert_eq!(declared_icon_path("META-INF/mods.toml", toml).as_deref(), Some("logo.png"));
}

#[test]
fn missing_or_non_png_icon_gives_none() {
    assert_eq!(declared_icon_path("fabric.mod.json", r#"{"id":"x"}"#), None);
    assert_eq!(declared_icon_path("fabric.mod.json", r#"{"icon":"icon.jpg"}"#), None);
    assert_eq!(declared_icon_path("fabric.mod.json", "not json"), None);
}

#[test]
fn a_shared_forge_logo_is_used() {
    let toml = "logoFile=\"shared.png\"\n[[mods]]\nmodId=\"x\"\n";
    assert_eq!(declared_icon_path("META-INF/mods.toml", toml).as_deref(), Some("shared.png"));
}

#[test]
fn multiline_forge_descriptions_are_read() {
    let toml = "[[mods]]\nmodId=\"x\"\ndisplayName=\"X\"\ndescription='''\nFirst line\n[second] line = 1\n'''\n";
    let metadata = ModMetadata::parse("META-INF/neoforge.mods.toml", toml);
    assert_eq!(metadata.name.as_deref(), Some("X"));
    assert_eq!(metadata.description.as_deref(), Some("First line\n[second] line = 1\n"));
    assert_eq!(metadata.into_ids(), ["x"]);
}

#[test]
fn broken_forge_metadata_still_gives_ids_and_icon() {
    let toml = "license=\n[[mods]]\nmodId=\"a\" # main\nversion=\"1.2\"\nlogoFile=\"a.png\"\n[[dependencies.a]]\nmodId=\"forge\"\n[[mods]]\nmodId='b'\n";
    let metadata = ModMetadata::parse("META-INF/mods.toml", toml);
    assert_eq!(metadata.icon.as_deref(), Some("a.png"));
    assert_eq!(metadata.mods[0].version, "1.2");
    assert_eq!(metadata.into_ids(), ["a", "b"]);
}
