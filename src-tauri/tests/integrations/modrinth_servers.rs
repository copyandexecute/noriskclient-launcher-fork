use noriskclient_launcher_v3_lib::integrations::modrinth_servers::*;

fn hit(address: &str, content: &str, ping: &str) -> String {
    format!(
        r#"{{"project_id":"p","slug":"s","name":"Server","summary":"","display_categories":["pvp","smp","pvp"],"minecraft_java_server":{{"address":"{address}","content":{content},"ping":{ping}}}}}"#
    )
}

const VANILLA: &str = r#"{"kind":"vanilla","supported_game_versions":["1.21.11"],"recommended_game_version":"1.21.11"}"#;
const MODPACK: &str = r#"{"kind":"modpack","project_id":"pack","version_id":"v1"}"#;
const PING: &str = r#"{"data":{"players_online":32,"players_max":500}}"#;

fn page(hits: &[String], total: u32, offset: u32) -> ModrinthServerPage {
    let body = format!(r#"{{"hits":[{}],"total_hits":{total}}}"#, hits.join(","));
    parse_server_page(&body, offset).unwrap()
}

#[test]
fn reads_content_and_players() {
    let page = page(
        &[
            hit("a.example.com", VANILLA, PING),
            hit("b.example.com:25570", MODPACK, r#"{"data":null}"#),
            hit("c.example.com", MODPACK, "null"),
        ],
        3,
        0,
    );

    assert_eq!(page.servers.len(), 3);
    assert_eq!(page.servers[0].players_online, Some(32));
    assert_eq!(page.servers[0].categories, ["pvp", "smp"]);
    assert!(matches!(
        page.servers[0].content,
        ModrinthServerContent::Vanilla { .. }
    ));
    assert_eq!(page.servers[1].players_online, None);
    assert!(matches!(
        &page.servers[1].content,
        ModrinthServerContent::Modpack { project_id, version_id, .. } if project_id == "pack" && version_id == "v1"
    ));
    assert_eq!(page.servers[2].players_online, None);
}

#[test]
fn skips_hits_it_cannot_use() {
    let page = page(
        &[
            hit("a.example.com", r#"{"kind":"something_new"}"#, PING),
            hit("--accessToken", VANILLA, PING),
            hit("ok.example.com", VANILLA, PING),
        ],
        3,
        0,
    );

    assert_eq!(page.servers.len(), 1);
    assert_eq!(page.servers[0].address, "ok.example.com");
}

#[test]
fn offers_the_next_page_until_the_end() {
    assert_eq!(page(&[], 45, 0).next_offset, Some(20));
    assert_eq!(page(&[], 45, 20).next_offset, Some(40));
    assert_eq!(page(&[], 45, 40).next_offset, None);
    assert_eq!(page(&[], 40, 20).next_offset, None);
}

#[test]
fn accepts_only_server_addresses() {
    for address in ["donutsmp.net", "91.197.6.152:26207", "Ottonien.com", "my_server-1.example"] {
        assert!(is_server_address(address), "{address}");
    }
    for address in ["", "-x.example", "a b.example", "a.example:", "a.example:0", "a.example:99999", "http://a.example", "a.example/x"] {
        assert!(!is_server_address(address), "{address}");
    }
}
