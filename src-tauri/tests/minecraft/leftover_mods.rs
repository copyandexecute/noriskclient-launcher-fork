use noriskclient_launcher_v3_lib::minecraft::downloads::leftover_mods::find;
use noriskclient_launcher_v3_lib::minecraft::downloads::mod_resolver::TargetMod;
use std::fs::File;
use std::io::Write;
use std::path::{Path, PathBuf};
use tempfile::TempDir;
use zip::{write::FileOptions, ZipWriter};

const CLIENT: &str = "nrc-client-26.4.2-working+forge.1.8.9.jar";
const CLIENT_INFO: (&str, &str) = ("mcmod.info", r#"[{"modid": "nrcclient", "version": "26.4.2"}]"#);

struct Folders {
    root: TempDir,
}

impl Folders {
    fn new() -> Self {
        let folders = Self { root: tempfile::tempdir().unwrap() };
        std::fs::create_dir(folders.mods()).unwrap();
        std::fs::create_dir(folders.cache()).unwrap();
        folders
    }

    fn mods(&self) -> PathBuf {
        self.root.path().join("mods")
    }

    fn cache(&self) -> PathBuf {
        self.root.path().join("mod_cache")
    }

    fn pack_mod(&self, name: &str, metadata: (&str, &str)) -> TargetMod {
        target(jar(&self.cache(), name, metadata))
    }

    async fn leftovers(&self, pack: &[TargetMod]) -> Vec<String> {
        let mut names: Vec<String> = find(pack, &self.mods())
            .await
            .unwrap()
            .iter()
            .map(|path| path.file_name().unwrap().to_string_lossy().into_owned())
            .collect();
        names.sort();
        names
    }
}

fn jar(dir: &Path, name: &str, (metadata_file, content): (&str, &str)) -> PathBuf {
    let path = dir.join(name);
    let mut zip = ZipWriter::new(File::create(&path).unwrap());
    zip.start_file(metadata_file, FileOptions::<()>::default()).unwrap();
    zip.write_all(content.as_bytes()).unwrap();
    zip.finish().unwrap();
    path
}

fn target(cache_path: PathBuf) -> TargetMod {
    let filename = cache_path.file_name().unwrap().to_string_lossy().into_owned();
    TargetMod { filename, cache_path, sha1: None }
}

#[tokio::test]
async fn another_copy_of_a_norisk_mod_is_a_leftover_whatever_the_file_is_called() {
    let folders = Folders::new();
    let client = folders.pack_mod(CLIENT, CLIENT_INFO);
    for name in ["nrc-client-26.3.1-working+forge.1.8.9.jar", "10.jar", CLIENT] {
        jar(&folders.mods(), name, CLIENT_INFO);
    }

    assert_eq!(
        folders.leftovers(&[client]).await,
        ["10.jar", "nrc-client-26.3.1-working+forge.1.8.9.jar", CLIENT]
    );
}

#[tokio::test]
async fn a_norisk_mod_without_an_id_is_known_by_its_core_plugin() {
    let folders = Folders::new();
    let manifest = (
        "META-INF/MANIFEST.MF",
        "Manifest-Version: 1.0\r\nFMLCorePlugin: gg.norisk.legacymixin.NrcMixin\r\n CorePlugin\r\n",
    );
    let bootstrap = folders.pack_mod("nrc-mixin-bootstrap-26.4.2.jar", manifest);
    jar(&folders.mods(), "old.jar", manifest);

    assert_eq!(folders.leftovers(&[bootstrap]).await, ["old.jar"]);
}

#[tokio::test]
async fn a_norisk_mod_for_newer_forge_versions_is_known_by_its_toml() {
    let folders = Folders::new();
    let toml = ("META-INF/mods.toml", "[[mods]]\nmodId=\"nrcclient\"\nversion=\"1\"\n");
    let client = folders.pack_mod("nrc-client-26.4.2+forge.1.20.1.jar", toml);
    jar(&folders.mods(), "old.jar", toml);

    assert_eq!(folders.leftovers(&[client]).await, ["old.jar"]);
}

#[tokio::test]
async fn a_copy_of_a_pack_mod_with_the_same_name_is_a_leftover() {
    let folders = Folders::new();
    let skins = folders.pack_mod("3dskinlayers-a.jar", ("mcmod.info", "[]"));
    jar(&folders.mods(), "3dskinlayers-a.jar", ("mcmod.info", "[]"));

    assert_eq!(folders.leftovers(&[skins]).await, ["3dskinlayers-a.jar"]);
}

#[tokio::test]
async fn mods_of_the_player_stay() {
    let folders = Folders::new();
    let jei = ("mcmod.info", r#"{"modListVersion": 2, "modList": [{"modid": "jei"}]}"#);
    let pack = [folders.pack_mod(CLIENT, CLIENT_INFO), folders.pack_mod("jei-2.jar", jei)];
    jar(&folders.mods(), "jei-1.jar", jei);
    jar(&folders.mods(), "nrc-client-extras-1.0.jar", ("mcmod.info", r#"[{"modid": "extras"}]"#));
    jar(&folders.mods(), "bundle.jar", ("mcmod.info", r#"[{"modid": "nrcclient"}, {"modid": "extras"}]"#));
    jar(&folders.mods(), "nrc-client-26.3.1.jar.disabled", CLIENT_INFO);
    std::fs::write(folders.mods().join("nrc-client-damaged.jar"), "no zip").unwrap();

    assert!(folders.leftovers(&pack).await.is_empty());
}

#[tokio::test]
async fn a_jar_that_is_loaded_from_the_mods_folder_itself_stays() {
    let folders = Folders::new();
    let own = target(jar(&folders.mods(), CLIENT, CLIENT_INFO));

    assert!(folders.leftovers(&[own]).await.is_empty());
}

#[tokio::test]
async fn a_missing_mods_folder_has_no_leftovers() {
    let folders = Folders::new();
    let client = folders.pack_mod(CLIENT, CLIENT_INFO);
    std::fs::remove_dir(folders.mods()).unwrap();

    assert!(folders.leftovers(&[client]).await.is_empty());
}
