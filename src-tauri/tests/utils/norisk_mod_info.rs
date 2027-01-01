use std::fs::File;
use std::io::{Cursor, Write};
use std::path::{Path, PathBuf};

use noriskclient_launcher_v3_lib::utils::norisk_mod_info::{read_norisk_mod_info, NoriskModInfo};

const FABRIC: &str = r#"{"id":"nrcnew","name":"NRC New","description":"New mod.","icon":"assets/nrcnew/icon.png"}"#;
const ICON_PATH: &str = "assets/nrcnew/icon.png";

fn png(side: u32) -> Vec<u8> {
    let mut bytes = Cursor::new(Vec::new());
    image::RgbaImage::new(side, 1).write_to(&mut bytes, image::ImageFormat::Png).unwrap();
    bytes.into_inner()
}

fn jar(dir: &Path, entries: &[(&str, &[u8])]) -> PathBuf {
    let path = dir.join("mod.jar");
    let mut zip = zip::ZipWriter::new(File::create(&path).unwrap());
    for (name, content) in entries {
        zip.start_file(*name, zip::write::SimpleFileOptions::default()).unwrap();
        zip.write_all(content).unwrap();
    }
    zip.finish().unwrap();
    path
}

fn read(entries: &[(&str, &[u8])]) -> Option<NoriskModInfo> {
    let dir = tempfile::tempdir().unwrap();
    let languages = ["en_us", "de_de", "fr_fr"].map(str::to_string);
    read_norisk_mod_info(&jar(dir.path(), entries), &languages).unwrap()
}

#[test]
fn fabric_jar_gives_name_icon_description_and_wanted_languages() {
    let info = read(&[
        ("fabric.mod.json", FABRIC.as_bytes()),
        (ICON_PATH, &png(256)),
        ("assets/nrcnew/lang/de_de.json", r#"{"modmenu.descriptionTranslation.nrcnew":"Neue Mod."}"#.as_bytes()),
        ("assets/nrcnew/lang/fr_fr.json", br#"{"other.key":"x"}"#),
        ("assets/nrcnew/lang/pl_pl.json", br#"{"modmenu.descriptionTranslation.nrcnew":"Nowy mod."}"#),
    ])
    .unwrap();
    assert_eq!(info.name.as_deref(), Some("NRC New"));
    assert!(info.icon.unwrap().starts_with("data:image/png;base64,iVBOR"));
    assert_eq!(info.description.as_deref(), Some("New mod."));
    assert_eq!(info.translations.len(), 1);
    assert_eq!(info.translations["de_de"], "Neue Mod.");
}

#[test]
fn forge_and_neoforge_jars_are_read() {
    let toml = "modLoader=\"javafml\"\n[[mods]]\nmodId=\"nrcnew\"\ndisplayName=\"NRC New\"\ndescription=\"Has a # and a \\\"quote\\\".\"\nlogoFile=\"nrcnew-icon.png\"\n";
    for metadata_file in ["META-INF/mods.toml", "META-INF/neoforge.mods.toml"] {
        let info = read(&[(metadata_file, toml.as_bytes()), ("nrcnew-icon.png", &png(256))]).unwrap();
        assert_eq!(info.name.as_deref(), Some("NRC New"));
        assert_eq!(info.description.as_deref(), Some("Has a # and a \"quote\"."));
        assert!(info.icon.is_some());
    }
}

#[test]
fn old_forge_jars_are_read_from_mcmod_info() {
    let entry = r#"{"modid":"nrcnew","name":"NRC New","description":"Old Forge.","logoFile":"nrcnew-icon.png"}"#;
    let language = br#"{"fml.menu.mods.info.description.nrcnew":"Altes Forge."}"#;
    for metadata in [format!("[{entry}]"), format!("{{\"modListVersion\":2,\"modList\":[{entry}]}}")] {
        let info = read(&[
            ("mcmod.info", metadata.as_bytes()),
            ("nrcnew-icon.png", &png(256)),
            ("assets/nrcnew/lang/de_de.json", language),
        ])
        .unwrap();
        assert_eq!(info.name.as_deref(), Some("NRC New"));
        assert_eq!(info.description.as_deref(), Some("Old Forge."));
        assert_eq!(info.translations["de_de"], "Altes Forge.");
        assert!(info.icon.is_some());
    }
}

#[test]
fn icons_that_are_too_large_or_no_png_are_left_out() {
    let heavy = [png(256), vec![0; 600 * 1024]].concat();
    for icon in [png(2048), heavy, b"<svg onload=alert(1)>".to_vec(), Vec::new()] {
        let info = read(&[("fabric.mod.json", FABRIC.as_bytes()), (ICON_PATH, &icon)]).unwrap();
        assert_eq!(info.icon, None);
        assert_eq!(info.description.as_deref(), Some("New mod."));
    }
}

#[test]
fn descriptions_become_one_short_line() {
    let describe = |text: &str| {
        let metadata = serde_json::json!({ "id": "nrcnew", "description": text }).to_string();
        read(&[("fabric.mod.json", metadata.as_bytes())]).unwrap().description
    };
    assert_eq!(describe("  Two\n\n lines\u{7} ").as_deref(), Some("Two lines"));
    assert_eq!(describe(" \n "), None);
    let long = describe(&"ü".repeat(5000)).unwrap();
    assert_eq!(long.chars().count(), 301);
    assert!(long.ends_with('…'));
}

#[test]
fn quilt_jars_are_read_and_long_names_are_cut() {
    let name = "N".repeat(500);
    let metadata = serde_json::json!({
        "quilt_loader": { "id": "nrcnew", "metadata": { "name": name, "description": "Quilt mod." } }
    });
    let info = read(&[("quilt.mod.json", metadata.to_string().as_bytes())]).unwrap();
    assert_eq!(info.name.unwrap().chars().count(), 61);
    assert_eq!(info.description.as_deref(), Some("Quilt mod."));
}

#[test]
fn missing_and_undescribed_jars_give_nothing() {
    assert_eq!(read(&[("readme.txt", b"hi")]), None);
    assert_eq!(read(&[("fabric.mod.json", b"not json")]), None);
    assert_eq!(read_norisk_mod_info(Path::new("/does/not/exist.jar"), &[]).unwrap(), None);
}
