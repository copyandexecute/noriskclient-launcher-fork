use std::collections::HashMap;

use noriskclient_launcher_v3_lib::console_play::{joinable_worlds, world_address, FriendWorld, HostedWorld, WorldInfo};
use norisk_console::WorldCard;
use serde_json::json;
use uuid::Uuid;

const PUBLIC: Uuid = Uuid::from_u128(1);

#[test]
fn hosted_worlds_are_accepted_in_every_spelling() {
    for (input, address) in [
        ("abcde.alpha.norisk.space", "abcde.alpha.norisk.space"),
        ("  ABCDE.Omega.NoRisk.Space\n", "abcde.omega.norisk.space"),
        ("abcde.eu-1.edge.norisk.space", "abcde.eu-1.edge.norisk.space"),
        ("abcde.eu1.hw.norisk.space", "abcde.eu1.hw.norisk.space"),
    ] {
        assert_eq!(world_address(input).as_deref(), Some(address), "{input}");
    }
}

#[test]
fn every_other_target_is_refused() {
    for input in [
        "",
        "192.168.0.1",
        "localhost",
        "play.example.com",
        "norisk.space",
        "alpha.norisk.space",
        "api.norisk.space",
        "abcde.alpha.norisk.space.example.com",
        "abcde.alpha.norisk.space:80",
        "abcde.alpha.norisk.space/v1",
        "user@abcde.alpha.norisk.space",
        "https://abcde.alpha.norisk.space",
        "example.com#abcde.alpha.norisk.space",
    ] {
        assert_eq!(world_address(input), None, "{input}");
    }
}

#[test]
fn only_public_worlds_of_friends_are_offered() {
    let world = |subdomain: &str, domain: &str, privacy: &str| json!({ "subdomain": subdomain, "domain": domain, "privacy": privacy });
    let worlds: HashMap<Uuid, HostedWorld> = serde_json::from_value(json!({
        PUBLIC.to_string(): world("abcde", "alpha.norisk.space", "PUBLIC"),
        Uuid::from_u128(2).to_string(): world("fghij", "alpha.norisk.space", "INVITE_ONLY"),
        Uuid::from_u128(3).to_string(): world("klmno", "alpha.norisk.space", "CLOSED"),
        Uuid::from_u128(4).to_string(): world("pqrst", "example.com", "PUBLIC"),
        Uuid::from_u128(5).to_string(): json!({ "subdomain": "uvwxy", "domain": "alpha.norisk.space" }),
    }))
    .unwrap();
    assert_eq!(joinable_worlds(worlds), [FriendWorld { owner: PUBLIC, address: "abcde.alpha.norisk.space".into() }]);
}

#[test]
fn the_world_info_of_geyser_becomes_the_card_for_the_console() {
    let info: WorldInfo = serde_json::from_str(
        r#"{"dataVersion":7,"name":"Lenas Welt","protocol":2259,"version":"1.26.70","level":"NoRisk","players":2,"maxPlayers":8,"gameType":1,"editor":false,"hardcore":false,"onlineAuth":true,"selfSignedAuth":false,"nonce":"5e8847d28d66f877","transportLayer":2,"connection":4}"#,
    )
    .unwrap();
    let card = WorldCard::from(info);
    assert_eq!((card.name.as_str(), card.level.as_str(), card.version.as_str()), ("Lenas Welt", "NoRisk", "1.26.70"));
    assert_eq!((card.protocol, card.players, card.max_players, card.game_type), (2259, 2, 8, 1));
}
