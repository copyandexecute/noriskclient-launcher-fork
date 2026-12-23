use noriskclient_launcher_v3_lib::utils::server_pack::{pack_url, server_domain};

const PACK: &str = "https://cdn.example.com/packs/server.mrpack";

#[test]
fn takes_the_first_usable_pack_link() {
    let found = pack_url(["v=spf1 -all", "http://cdn.example.com/old.mrpack", PACK]);
    assert_eq!(found.map(String::from).as_deref(), Some(PACK));
}

#[test]
fn refuses_links_that_are_not_a_public_modpack() {
    for record in [
        "",
        "http://cdn.example.com/server.mrpack",
        "https://cdn.example.com/server.jar",
        "https://127.0.0.1/server.mrpack",
        "https://[::1]/server.mrpack",
        "https://user:secret@cdn.example.com/server.mrpack",
        "file:///home/player/server.mrpack",
    ] {
        assert!(pack_url([record]).is_none(), "{record}");
    }
}

#[test]
fn looks_up_the_domain_without_the_port() {
    assert_eq!(server_domain(" Play.Example.com:25570 ").unwrap(), "play.example.com");
    assert_eq!(server_domain("play.example.com.").unwrap(), "play.example.com");
    assert!(server_domain("play.example.com:port").is_err());
}
