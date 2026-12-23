use noriskclient_launcher_v3_lib::utils::profile_utils::find_screenshots_recursive;

#[tokio::test]
async fn screenshots_include_player_folders_but_not_minecrafts_debug_textures() {
    let instance = tempfile::tempdir().unwrap();
    let screenshots = instance.path().join("screenshots");
    for file in ["a.png", "builds/b.png", "builds/debug/c.png", "debug/atlas.png"] {
        let path = screenshots.join(file);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, []).unwrap();
    }

    let mut found = Vec::new();
    find_screenshots_recursive(&screenshots, &mut found).await.unwrap();

    let mut names: Vec<_> = found.iter().map(|shot| shot.filename.as_str()).collect();
    names.sort_unstable();
    assert_eq!(names, ["a.png", "b.png", "c.png"]);
}
