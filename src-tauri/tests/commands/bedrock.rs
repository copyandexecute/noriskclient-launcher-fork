use noriskclient_launcher_v3_lib::bedrock::start_link;
use noriskclient_launcher_v3_lib::console_play::server_address;

fn link_to(input: &str) -> String {
    start_link(Some(&server_address(input).unwrap()))
}

#[test]
fn bedrock_starts_with_and_without_a_server() {
    assert_eq!(start_link(None), "minecraft://");
    assert_eq!(link_to("play.example.com"), "minecraft://connect/?serverUrl=play.example.com&serverPort=19132");
    assert_eq!(link_to("192.168.0.20:19140"), "minecraft://connect/?serverUrl=192.168.0.20&serverPort=19140");
}

#[test]
fn an_address_adds_nothing_to_the_link() {
    for input in ["a&b=c.example.com", "a\".example.com", "a;calc.example.com", "a$(b).example.com"] {
        let query = link_to(input);
        let parts: Vec<_> = query.split('&').collect();
        assert_eq!(parts.len(), 2, "{query}");
        assert!(query.chars().all(|c| c.is_ascii_alphanumeric() || ":/?=&.%-_".contains(c)), "{query}");
    }
}
