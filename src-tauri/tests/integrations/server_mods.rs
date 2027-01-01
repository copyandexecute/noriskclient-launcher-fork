use noriskclient_launcher_v3_lib::integrations::server_mods::*;
use noriskclient_launcher_v3_lib::state::profile_state::ModLoader;
use std::io::{Cursor, Write};
use zip::write::SimpleFileOptions;

const RETURN: u8 = 0xb1;
const SKIP_IF_NULL: [u8; 4] = [0x01, 0xc6, 0x00, 0x07];
const MINECRAFT_CLIENT: &str = "net/minecraft/class_310";

#[derive(Default)]
struct ClassWriter {
    pool: Vec<u8>,
    count: u16,
}

impl ClassWriter {
    fn add(&mut self, tag: u8, content: &[u8]) -> u16 {
        self.pool.push(tag);
        self.pool.extend(content);
        self.count += 1;
        self.count
    }

    fn text(&mut self, text: &str) -> u16 {
        let mut content = (text.len() as u16).to_be_bytes().to_vec();
        content.extend(text.as_bytes());
        self.add(1, &content)
    }

    fn class(&mut self, name: &str) -> u16 {
        let name = self.text(name);
        self.add(7, &name.to_be_bytes())
    }

    fn create(&mut self, class: &str) -> Vec<u8> {
        let [high, low] = self.class(class).to_be_bytes();
        vec![0xbb, high, low, 0x57]
    }

    fn finish(mut self, name: &str, parent: &str, method: &str, code: &[u8], annotation: Option<Vec<u8>>) -> Vec<u8> {
        let (this, parent) = (self.class(name), self.class(parent));
        let (method, descriptor, code_name) = (self.text(method), self.text("()V"), self.text("Code"));
        let annotations_name = self.text("RuntimeVisibleAnnotations");

        let mut body = vec![0, 4, 0, 0];
        body.extend((code.len() as u32).to_be_bytes());
        body.extend(code);
        body.extend([0, 0, 0, 0]);

        let mut class = 0xCAFE_BABEu32.to_be_bytes().to_vec();
        class.extend([0, 0, 0, 52]);
        class.extend((self.count + 1).to_be_bytes());
        class.extend(&self.pool);
        for value in [1, this, parent, 0, 0, 1, 1, method, descriptor, 1, code_name] {
            class.extend(value.to_be_bytes());
        }
        class.extend((body.len() as u32).to_be_bytes());
        class.extend(body);
        class.extend(u16::from(annotation.is_some()).to_be_bytes());
        if let Some(annotation) = annotation {
            class.extend(annotations_name.to_be_bytes());
            class.extend((annotation.len() as u32).to_be_bytes());
            class.extend(annotation);
        }
        class
    }
}

fn entry_class(created: &str, only_sometimes: bool) -> Vec<u8> {
    let mut writer = ClassWriter::default();
    let mut code = if only_sometimes { SKIP_IF_NULL.to_vec() } else { Vec::new() };
    code.extend(writer.create(created));
    code.push(RETURN);
    writer.finish("test/Main", "java/lang/Object", "onInitialize", &code, None)
}

fn neoforge_mod_class(dist: &str) -> Vec<u8> {
    let mut writer = ClassWriter::default();
    let annotation_type = writer.text("Lnet/neoforged/fml/common/Mod;");
    let key = writer.text("dist");
    let (enum_type, value) = (writer.text("Lnet/neoforged/api/distmarker/Dist;"), writer.text(dist));
    let mut annotation = Vec::new();
    for number in [1, annotation_type, 1, key] {
        annotation.extend(number.to_be_bytes());
    }
    annotation.extend([b'[', 0, 1, b'e']);
    annotation.extend(enum_type.to_be_bytes());
    annotation.extend(value.to_be_bytes());
    writer.finish("test/Main", "java/lang/Object", "<init>", &[RETURN], Some(annotation))
}

fn jar_bytes(files: &[(&str, &[u8])]) -> Vec<u8> {
    let mut writer = zip::ZipWriter::new(Cursor::new(Vec::new()));
    for (name, content) in files {
        writer.start_file(*name, SimpleFileOptions::default()).unwrap();
        writer.write_all(content).unwrap();
    }
    writer.finish().unwrap().into_inner()
}

fn facts_of(content: &[u8], loader: ModLoader) -> JarFacts {
    let file = tempfile::NamedTempFile::new().unwrap();
    std::fs::write(file.path(), content).unwrap();
    read_jar_facts(file.path(), loader)
}

fn fabric_side(manifest: &str, files: &[(&str, &[u8])]) -> JarSide {
    let mut all = vec![("fabric.mod.json", manifest.as_bytes())];
    all.extend(files);
    facts_of(&jar_bytes(&all), ModLoader::Fabric).side
}

fn neoforge_side(manifest: &str, files: &[(&str, &[u8])]) -> JarSide {
    let mut all = vec![("META-INF/neoforge.mods.toml", manifest.as_bytes())];
    all.extend(files);
    facts_of(&jar_bytes(&all), ModLoader::NeoForge).side
}

const FABRIC_MAIN: &str = r#"{"id":"test","entrypoints":{"main":["test.Main"]}}"#;

#[test]
fn a_fabric_mod_names_its_side_itself() {
    assert_eq!(fabric_side(r#"{"id":"a","environment":"client"}"#, &[]), JarSide::DeclaredClient);
    assert_eq!(fabric_side(r#"{"id":"a","environment":"server"}"#, &[]), JarSide::Server);
    assert_eq!(fabric_side(r#"{"id":"a","environment":"*"}"#, &[]), JarSide::Unknown);
    assert_eq!(fabric_side("{\"id\":\"a\",\"description\":\"two\nlines\",\"environment\":\"client\"}", &[]), JarSide::DeclaredClient);
}

#[test]
fn a_quilt_mod_names_its_side_itself() {
    let manifest = br#"{"quilt_loader":{"id":"a"},"minecraft":{"environment":"client"}}"#;
    let facts = facts_of(&jar_bytes(&[("quilt.mod.json", manifest)]), ModLoader::Quilt);
    assert_eq!(facts.side, JarSide::DeclaredClient);
}

#[test]
fn a_neoforge_mod_with_only_client_classes_is_a_client_mod() {
    let manifest = "[[mods]]\nmodId=\"a\"";
    assert_eq!(neoforge_side(manifest, &[("test/Main.class", &neoforge_mod_class("CLIENT"))]), JarSide::DeclaredClient);
    assert_eq!(neoforge_side(manifest, &[("test/Main.class", &neoforge_mod_class("DEDICATED_SERVER"))]), JarSide::Unknown);
    assert_eq!(neoforge_side("clientSideOnly=true\n[[mods]]\nmodId=\"a\"", &[]), JarSide::DeclaredClient);
}

#[test]
fn a_neoforge_mod_that_prepares_the_game_window_would_crash_a_server() {
    let service = "META-INF/services/net.neoforged.neoforgespi.earlywindow.GraphicsBootstrapper";
    assert_eq!(neoforge_side("[[mods]]\nmodId=\"a\"", &[(service, b"test.Window")]), JarSide::LoadsClientCode);
}

#[test]
fn a_forge_mod_that_needs_minecraft_only_on_the_client_is_just_doubtful() {
    let manifest = "[[mods]]\nmodId=\"a\"\n[[dependencies.a]]\nmodId=\"minecraft\"\nside=\"CLIENT\"";
    assert_eq!(neoforge_side(manifest, &[]), JarSide::MaybeClient);
}

#[test]
fn client_code_that_always_runs_at_the_start_is_found() {
    for class in [MINECRAFT_CLIENT, "net/minecraft/client/Minecraft", "com/mojang/blaze3d/systems/RenderSystem"] {
        let main = entry_class(class, false);
        assert_eq!(fabric_side(FABRIC_MAIN, &[("test/Main.class", &main)]), JarSide::LoadsClientCode, "{class}");
    }
}

#[test]
fn client_code_behind_a_check_or_on_both_sides_is_no_reason() {
    let guarded = entry_class(MINECRAFT_CLIENT, true);
    assert_eq!(fabric_side(FABRIC_MAIN, &[("test/Main.class", &guarded)]), JarSide::Unknown);
    let shared = entry_class("net/minecraft/class_2378", false);
    assert_eq!(fabric_side(FABRIC_MAIN, &[("test/Main.class", &shared)]), JarSide::Unknown);
}

#[test]
fn a_mod_with_nothing_but_a_client_entry_does_nothing_on_a_server() {
    let manifest = r#"{"id":"a","entrypoints":{"client":["test.Client"],"modmenu":["test.Menu"]}}"#;
    assert_eq!(fabric_side(manifest, &[]), JarSide::OnlyClientEntry);
    assert_eq!(fabric_side(manifest, &[("data/a/recipe.json", b"{}")]), JarSide::Unknown);

    let nested = jar_bytes(&[("fabric.mod.json", FABRIC_MAIN.as_bytes())]);
    let with_nested = r#"{"id":"a","entrypoints":{"client":["test.Client"]},"jars":[{"file":"inner.jar"}]}"#;
    assert_eq!(fabric_side(with_nested, &[("inner.jar", &nested)]), JarSide::Unknown);
}

#[test]
fn nested_mods_satisfy_the_needs_of_their_jar() {
    let nested = jar_bytes(&[("fabric.mod.json", br#"{"id":"inner","depends":{"outside":"*"}}"#)]);
    let manifest = br#"{"id":"a","provides":["old-a"],"depends":{"inner":"*"},"jars":[{"file":"inner.jar"}]}"#;
    let facts = facts_of(&jar_bytes(&[("fabric.mod.json", manifest), ("inner.jar", &nested)]), ModLoader::Fabric);
    assert_eq!(facts.ids.into_iter().collect::<Vec<_>>(), ["a", "inner", "old-a"]);
    assert_eq!(facts.needs.into_iter().collect::<Vec<_>>(), ["outside"]);
}

#[test]
fn broken_files_are_neither_a_crash_nor_a_reason() {
    assert_eq!(facts_of(b"", ModLoader::Fabric).side, JarSide::Unknown);
    assert_eq!(facts_of(&[0xff; 5000], ModLoader::Forge).side, JarSide::Unknown);
    assert_eq!(fabric_side("{ not json", &[]), JarSide::Unknown);
    assert_eq!(neoforge_side("not = [toml", &[]), JarSide::Unknown);

    let jar = jar_bytes(&[("fabric.mod.json", FABRIC_MAIN.as_bytes())]);
    for length in 0..jar.len() {
        facts_of(&jar[..length], ModLoader::Fabric);
    }
    for class in [entry_class(MINECRAFT_CLIENT, false), neoforge_mod_class("CLIENT")] {
        for length in 0..class.len() {
            assert_ne!(fabric_side(FABRIC_MAIN, &[("test/Main.class", &class[..length])]), JarSide::LoadsClientCode);
            neoforge_side("[[mods]]\nmodId=\"a\"", &[("test/Main.class", &class[..length])]);
        }
        for position in 0..class.len() {
            let mut damaged = class.clone();
            damaged[position] = 0xff;
            fabric_side(FABRIC_MAIN, &[("test/Main.class", &damaged)]);
            neoforge_side("[[mods]]\nmodId=\"a\"", &[("test/Main.class", &damaged)]);
        }
    }
}

#[test]
fn deeply_nested_and_huge_jars_end_quickly() {
    let manifest = br#"{"id":"a","jars":[{"file":"inner.jar"}]}"#;
    let mut jar = jar_bytes(&[("fabric.mod.json", manifest)]);
    for _ in 0..50 {
        jar = jar_bytes(&[("fabric.mod.json", manifest), ("inner.jar", &jar)]);
    }
    let started = std::time::Instant::now();
    assert_eq!(facts_of(&jar, ModLoader::Fabric).side, JarSide::Unknown);

    let zeros = vec![0u8; 60 * 1024 * 1024];
    let huge = jar_bytes(&[("META-INF/neoforge.mods.toml", &zeros), ("test/Main.class", &zeros)]);
    assert_eq!(facts_of(&huge, ModLoader::NeoForge).side, JarSide::Unknown);
    assert!(started.elapsed().as_secs() < 20);
}

fn candidate(id: &str, side: JarSide, modrinth: ServerSupport, needs: &[&str]) -> ServerCandidate {
    ServerCandidate {
        file_name: format!("{id}.jar"),
        name: id.to_string(),
        facts: JarFacts {
            side,
            ids: [id.to_string()].into(),
            needs: needs.iter().map(|id| id.to_string()).collect(),
            ..JarFacts::default()
        },
        modrinth,
        is_library: false,
    }
}

fn library(id: &str) -> ServerCandidate {
    ServerCandidate {
        is_library: true,
        ..candidate(id, JarSide::Unknown, ServerSupport::Supported, &[])
    }
}

fn left_out(candidates: &[ServerCandidate]) -> Vec<(String, ServerModReason)> {
    choose_server_mods(candidates)
        .into_iter()
        .filter(|choice| choice.left_out)
        .map(|choice| (choice.name, choice.reason))
        .collect()
}

#[test]
fn the_mod_itself_counts_more_than_modrinth() {
    use ServerSupport::*;
    let mods = [
        candidate("declared", JarSide::DeclaredClient, Supported, &[]),
        candidate("crashes", JarSide::LoadsClientCode, Supported, &[]),
        candidate("has-server-part", JarSide::Server, Unsupported, &[]),
        candidate("modrinth", JarSide::Unknown, Unsupported, &[]),
        candidate("client-entry", JarSide::OnlyClientEntry, Unknown, &[]),
        candidate("client-entry-but-supported", JarSide::OnlyClientEntry, Supported, &[]),
        candidate("nothing-known", JarSide::Unknown, Unknown, &[]),
    ];
    assert_eq!(
        left_out(&mods),
        [
            ("client-entry".to_string(), ServerModReason::OnlyClientEntry),
            ("crashes".to_string(), ServerModReason::LoadsClientCode),
            ("declared".to_string(), ServerModReason::ClientOnlyMod),
            ("modrinth".to_string(), ServerModReason::ClientOnlyModrinth),
        ]
    );
}

#[test]
fn a_doubtful_mod_is_shown_but_stays() {
    let choices = choose_server_mods(&[
        candidate("doubt", JarSide::MaybeClient, ServerSupport::Unknown, &[]),
        candidate("cleared", JarSide::MaybeClient, ServerSupport::Supported, &[]),
    ]);
    assert_eq!(choices.len(), 1);
    assert_eq!((choices[0].reason, choices[0].left_out), (ServerModReason::MaybeClientOnly, false));
}

#[test]
fn what_a_server_mod_needs_stays() {
    let mods = [
        candidate("content", JarSide::Unknown, ServerSupport::Supported, &["ui"]),
        candidate("ui", JarSide::Unknown, ServerSupport::Unsupported, &["base"]),
        candidate("base", JarSide::Unknown, ServerSupport::Unsupported, &[]),
        candidate("zoom", JarSide::Unknown, ServerSupport::Unsupported, &[]),
    ];
    assert_eq!(left_out(&mods), [("zoom".to_string(), ServerModReason::ClientOnlyModrinth)]);
}

#[test]
fn libraries_go_with_the_last_mod_that_needed_them() {
    let zoom = candidate("zoom", JarSide::DeclaredClient, ServerSupport::Unsupported, &["config", "fabric-api"]);
    let content = candidate("content", JarSide::Unknown, ServerSupport::Supported, &["config"]);
    let (config, fabric_api, unused) = (library("config"), library("fabric-api"), library("unused"));

    let without_content = [zoom.clone(), config.clone(), fabric_api.clone(), unused.clone()];
    assert_eq!(
        left_out(&without_content),
        [
            ("config".to_string(), ServerModReason::UnneededLibrary),
            ("zoom".to_string(), ServerModReason::ClientOnlyMod),
        ]
    );
    let choices = choose_server_mods(&without_content);
    assert_eq!(choices[1].needs, ["config.jar"]);

    let with_content = [zoom, content, config, fabric_api, unused];
    assert_eq!(left_out(&with_content), [("zoom".to_string(), ServerModReason::ClientOnlyMod)]);
}
