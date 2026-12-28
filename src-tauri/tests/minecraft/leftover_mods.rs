use noriskclient_launcher_v3_lib::minecraft::downloads::leftover_mods::find;
use noriskclient_launcher_v3_lib::minecraft::downloads::mod_resolver::TargetMod;
use std::path::Path;

fn target(cache_dir: &Path, filename: &str) -> TargetMod {
    TargetMod { filename: filename.to_string(), cache_path: cache_dir.join(filename), sha1: None }
}

async fn leftovers(files: &[&str], pack: &[&str]) -> Vec<String> {
    let mods = tempfile::tempdir().unwrap();
    for file in files {
        std::fs::write(mods.path().join(file), "jar").unwrap();
    }
    let pack: Vec<_> = pack.iter().map(|name| target(Path::new("cache"), name)).collect();
    let mut names: Vec<String> = find(&pack, mods.path())
        .await
        .unwrap()
        .iter()
        .map(|path| path.file_name().unwrap().to_string_lossy().into_owned())
        .collect();
    names.sort();
    names
}

const CLIENT: &str = "nrc-client-26.4.2-working+forge.1.8.9.jar";

#[tokio::test]
async fn other_versions_of_a_norisk_mod_of_the_pack_are_leftovers() {
    let old = "nrc-client-26.3.1-working+forge.1.8.9.jar";
    let other_minecraft = "nrc-client-26.3.1-working+forge.1.12.2.jar";
    assert_eq!(leftovers(&[old, other_minecraft, CLIENT], &[CLIENT]).await, [other_minecraft, old, CLIENT]);
}

#[tokio::test]
async fn a_copy_of_a_pack_mod_with_the_same_name_is_a_leftover() {
    assert_eq!(leftovers(&["3dskinlayers-a.jar"], &["3dskinlayers-a.jar"]).await, ["3dskinlayers-a.jar"]);
}

#[tokio::test]
async fn mods_of_the_player_stay() {
    let own = [
        "sodium-0.5.0.jar",
        "nrc-client-extras-1.0.jar",
        "nrc-friends-26.3.1.jar",
        "nrc-client-26.3.1.jar.disabled",
        "nrc-client.jar",
    ];
    assert!(leftovers(&own, &["sodium-0.6.0.jar", CLIENT]).await.is_empty());
}

#[tokio::test]
async fn a_jar_that_is_loaded_from_the_mods_folder_itself_stays() {
    let mods = tempfile::tempdir().unwrap();
    let own = target(mods.path(), CLIENT);
    std::fs::write(&own.cache_path, "jar").unwrap();
    assert!(find(&[own], mods.path()).await.unwrap().is_empty());
}

#[tokio::test]
async fn a_missing_mods_folder_has_no_leftovers() {
    let missing = tempfile::tempdir().unwrap().path().join("mods");
    assert!(find(&[target(Path::new("cache"), CLIENT)], &missing).await.unwrap().is_empty());
}
