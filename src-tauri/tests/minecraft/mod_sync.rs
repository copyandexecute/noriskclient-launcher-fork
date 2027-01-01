use noriskclient_launcher_v3_lib::minecraft::downloads::copied_mods;
use noriskclient_launcher_v3_lib::minecraft::downloads::mod_resolver::TargetMod;
use std::fs;

#[tokio::test]
async fn a_damaged_copy_is_replaced_at_the_next_start() {
    let root = tempfile::tempdir().unwrap();
    let cached = root.path().join("cached.jar");
    let mods_dir = root.path().join("mods");
    fs::write(&cached, "intact").unwrap();
    let mods = [TargetMod { filename: "mod.jar".into(), cache_path: cached, sha1: None }];

    copied_mods::copy(&mods, &mods_dir).await.unwrap();
    fs::write(mods_dir.join("mod.jar"), "broken").unwrap();
    copied_mods::remove(&mods_dir).await;
    copied_mods::copy(&mods, &mods_dir).await.unwrap();

    assert_eq!(fs::read_to_string(mods_dir.join("mod.jar")).unwrap(), "intact");
}
