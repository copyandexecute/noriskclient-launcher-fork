use std::collections::HashMap;

use noriskclient_launcher_v3_lib::console_play::{joinable_worlds, server_address, FriendWorld, HostedWorld};
use norisk_console::WorldCard;
use serde_json::json;
use uuid::Uuid;

const PUBLIC: Uuid = Uuid::from_u128(1);

fn server(input: &str) -> Option<(String, u16)> {
    server_address(input).map(|destination| (destination.host, destination.port))
}

#[test]
fn every_server_can_be_entered_with_or_without_a_port() {
    for (input, host, port) in [
        ("abcde.alpha.norisk.space", "abcde.alpha.norisk.space", 19132),
        ("  Play.Example.COM\n", "play.example.com", 19132),
        ("play.example.com:19140", "play.example.com", 19140),
        ("203.0.113.7", "203.0.113.7", 19132),
        ("192.168.0.20:25565", "192.168.0.20", 25565),
    ] {
        assert_eq!(server(input), Some((host.to_string(), port)), "{input}");
    }
}

#[test]
fn anything_else_is_not_an_address() {
    for input in [
        "",
        ":19132",
        "localhost",
        "127.0.0.1",
        "0.0.0.0",
        "192.168.1",
        "300.1.1.1",
        "play..example.com",
        "play.example.com:",
        "play.example.com:0",
        "play.example.com:70000",
        "play.example.com/v1",
        "user@play.example.com",
        "https://play.example.com",
        "::1",
        "2001:db8::7",
        "[2001:db8::7]:19132",
        "play.example.com:-1",
        "play.example.com:19132:1",
        "play example.com",
    ] {
        assert_eq!(server(input), None, "{input}");
    }
}

#[test]
fn only_public_worlds_of_friends_are_offered() {
    let world = |subdomain: &str, domain: &str, privacy: &str| json!({ "subdomain": subdomain, "domain": domain, "privacy": privacy });
    let worlds: HashMap<Uuid, HostedWorld> = serde_json::from_value(json!({
        PUBLIC.to_string(): world("abcde", "alpha.norisk.space", "PUBLIC"),
        Uuid::from_u128(2).to_string(): world("fghij", "alpha.norisk.space", "INVITE_ONLY"),
        Uuid::from_u128(3).to_string(): world("klmno", "alpha.norisk.space", "CLOSED"),
        Uuid::from_u128(5).to_string(): json!({ "subdomain": "uvwxy", "domain": "alpha.norisk.space" }),
    }))
    .unwrap();
    assert_eq!(joinable_worlds(worlds), [FriendWorld { owner: PUBLIC, address: "abcde.alpha.norisk.space".into() }]);
}

#[test]
fn the_world_info_of_geyser_becomes_the_card_for_the_console() {
    let card: WorldCard = serde_json::from_str(
        r#"{"dataVersion":7,"name":"Lenas Welt","protocol":2259,"version":"1.26.70","level":"NoRisk","players":2,"maxPlayers":8,"gameType":1,"editor":false,"hardcore":false,"onlineAuth":true,"selfSignedAuth":false,"nonce":"5e8847d28d66f877","transportLayer":2,"connection":4}"#,
    )
    .unwrap();
    assert_eq!((card.name.as_str(), card.level.as_str(), card.version.as_str()), ("Lenas Welt", "NoRisk", "1.26.70"));
    assert_eq!((card.protocol, card.players, card.max_players, card.game_type), (2259, 2, 8, 1));
}
