use noriskclient_launcher_v3_lib::minecraft::downloads::mod_resolver::TargetMod;
use noriskclient_launcher_v3_lib::minecraft::downloads::roxy::take_voxy;
use std::io::Write;
use std::path::Path;

const ROXY_CLASS: &str = "net/rasanovum/roxy/loader/RoxyLocator.class";

fn jar(dir: &Path, name: &str, entry: &str, content: &str) -> TargetMod {
    let path = dir.join(name);
    let mut zip = zip::ZipWriter::new(std::fs::File::create(&path).unwrap());
    zip.start_file(entry, zip::write::SimpleFileOptions::default()).unwrap();
    zip.write_all(content.as_bytes()).unwrap();
    zip.finish().unwrap();
    TargetMod { filename: name.to_string(), cache_path: path, sha1: None }
}

fn fabric_mod(dir: &Path, name: &str, id: &str) -> TargetMod {
    jar(dir, name, "fabric.mod.json", &format!(r#"{{"id": "{id}", "version": "1"}}"#))
}

fn names(mods: &[TargetMod]) -> Vec<&str> {
    mods.iter().map(|entry| entry.filename.as_str()).collect()
}

#[tokio::test]
async fn voxy_is_left_to_roxy() {
    let dir = tempfile::tempdir().unwrap();
    let mut mods = vec![
        fabric_mod(dir.path(), "voxy-0.2.16-beta+1.21.11.jar", "voxy"),
        fabric_mod(dir.path(), "voxyseedgen.jar", "voxyseedgen"),
        jar(dir.path(), "roxy-1.21.1-NeoForge-0.4.1.jar", ROXY_CLASS, ""),
    ];

    let taken = take_voxy(&mut mods, &[]).await;

    assert_eq!(names(&taken), ["voxy-0.2.16-beta+1.21.11.jar"]);
    assert_eq!(names(&mods), ["voxyseedgen.jar", "roxy-1.21.1-NeoForge-0.4.1.jar"]);
}

#[tokio::test]
async fn roxy_in_the_mods_folder_counts_too() {
    let dir = tempfile::tempdir().unwrap();
    let roxy = jar(dir.path(), "roxy.jar", ROXY_CLASS, "").cache_path;
    let mut mods = vec![fabric_mod(dir.path(), "voxy.jar", "voxy")];

    assert_eq!(take_voxy(&mut mods, &[roxy]).await.len(), 1);
    assert!(mods.is_empty());
}

#[tokio::test]
async fn voxy_without_roxy_is_a_normal_mod() {
    let dir = tempfile::tempdir().unwrap();
    let mut mods = vec![
        fabric_mod(dir.path(), "voxy.jar", "voxy"),
        fabric_mod(dir.path(), "proxy.jar", "proxy"),
    ];

    assert!(take_voxy(&mut mods, &[]).await.is_empty());
    assert_eq!(names(&mods), ["voxy.jar", "proxy.jar"]);
}
