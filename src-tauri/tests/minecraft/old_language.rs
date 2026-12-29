use noriskclient_launcher_v3_lib::minecraft::launch::old_language::use_language_of_old_version;
use std::fs::{self, File};
use std::io::Write;
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

const OLD: &str = "pre-1.6";
const LANGUAGES: [&str; 4] = ["lang/languages.txt", "lang/en_US.lang", "lang/de_DE.lang", "lang/pt_BR.lang"];

async fn options_after_start(asset_index: &str, jar_files: &[&str], options: &[u8]) -> Vec<u8> {
    let game = tempfile::tempdir().unwrap();
    let jar = game.path().join("client.jar");
    let mut zip = ZipWriter::new(File::create(&jar).unwrap());
    for name in jar_files {
        zip.start_file(*name, SimpleFileOptions::default()).unwrap();
        zip.write_all(b"x").unwrap();
    }
    zip.finish().unwrap();
    let file = game.path().join("options.txt");
    fs::write(&file, options).unwrap();

    use_language_of_old_version(asset_index, jar, game.path()).await.unwrap();

    fs::read(&file).unwrap()
}

#[tokio::test]
async fn old_versions_get_the_language_in_their_own_spelling() {
    for (saved, expected) in [("de_de", "de_DE"), ("pt_br", "pt_BR"), ("de_DE", "de_DE"), ("en_us", "en_US")] {
        let options = format!("fov:0.5\nlang:{saved}\nguiScale:2\n");
        assert_eq!(
            options_after_start(OLD, &LANGUAGES, options.as_bytes()).await,
            format!("fov:0.5\nlang:{expected}\nguiScale:2\n").as_bytes()
        );
    }
}

#[tokio::test]
async fn a_language_the_old_version_does_not_have_becomes_english() {
    assert_eq!(options_after_start(OLD, &LANGUAGES, b"lang:lol_us\n").await, b"lang:en_US\n");
}

#[tokio::test]
async fn other_versions_keep_their_options() {
    let options = b"lang:de_de\n";
    assert_eq!(options_after_start("legacy", &LANGUAGES, options).await, options);
    assert_eq!(options_after_start(OLD, &["lang/en_US.lang"], options).await, options);
}

#[tokio::test]
async fn options_without_a_language_or_in_another_encoding_stay_untouched() {
    for options in [b"fov:0.5\n".as_slice(), b"skin:M\xfcll.zip\nlang:de_DE\n"] {
        assert_eq!(options_after_start(OLD, &LANGUAGES, options).await, options);
    }
}

#[tokio::test]
async fn a_new_profile_without_options_starts() {
    let game = tempfile::tempdir().unwrap();
    use_language_of_old_version(OLD, game.path().join("missing.jar"), game.path()).await.unwrap();
    assert!(!game.path().join("options.txt").exists());
}
