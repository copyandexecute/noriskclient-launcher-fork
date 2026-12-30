use std::net::{Ipv4Addr, SocketAddr, UdpSocket};
use std::time::{Duration, Instant};

use norisk_console::discovery::{Body, Delivery, Packet, WorldCard};
use norisk_console::greeter::{decode_batch, encode_batch, id};
use norisk_console::wire::Reader;
use norisk_console::{Bridge, Destination};
use str0m::change::SdpAnswer;
use str0m::channel::ChannelId;
use str0m::net::{Protocol, Receive};
use str0m::{Candidate, Event, Input, Output, Rtc};

pub const WORLD: &str = "abcde.alpha.norisk.space";
pub const PORT: u16 = 19132;
const SESSION: u64 = 5;
const CONNECTION: u64 = 4242;
const PATIENCE: Duration = Duration::from_secs(15);
const SEGMENT: usize = 10_000;

pub fn card() -> WorldCard {
    WorldCard {
        name: "Testwelt".into(),
        level: "NoRisk Client".into(),
        version: "1.26.70".into(),
        protocol: 2259,
        players: 2,
        max_players: 8,
        game_type: 0,
    }
}

pub fn destination() -> Destination {
    Destination { host: WORLD.into(), port: PORT }
}

pub async fn open_bridge() -> Bridge {
    Bridge::open(card(), destination(), 0).await.unwrap()
}

pub struct FakeConsole {
    discovery: UdpSocket,
    id: u64,
    protocol: u32,
}

impl FakeConsole {
    pub fn new(bridge: &Bridge, protocol: u32) -> Self {
        let discovery = UdpSocket::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        discovery.connect((Ipv4Addr::LOCALHOST, bridge.port())).unwrap();
        discovery.set_read_timeout(Some(PATIENCE)).unwrap();
        let id = discovery.local_addr().unwrap().port().into();
        Self { discovery, id, protocol }
    }

    pub fn send(&self, body: Body) {
        self.discovery.send(&Packet { sender: self.id, body }.seal()).unwrap();
    }

    pub fn send_raw(&self, bytes: &[u8]) {
        self.discovery.send(bytes).unwrap();
    }

    pub fn hears_nothing(&self) -> bool {
        self.discovery.set_read_timeout(Some(Duration::from_millis(300))).unwrap();
        let silent = self.discovery.recv(&mut [0; 4096]).is_err();
        self.discovery.set_read_timeout(Some(PATIENCE)).unwrap();
        silent
    }

    pub fn receive(&self) -> Packet {
        let mut buffer = [0; 4096];
        let length = self.discovery.recv(&mut buffer).unwrap();
        Packet::open(&buffer[..length]).unwrap()
    }

    pub fn find_world(&self) -> (u64, Vec<u8>) {
        self.send(Body::Request);
        let packet = self.receive();
        let Body::Response { card } = packet.body else {
            panic!("expected the world, got {:?}", packet.body);
        };
        (packet.sender, card)
    }

    pub fn offer_text(&self, connection: u64) -> String {
        let mut rtc = Rtc::builder().clear_codecs().build(Instant::now());
        let mut api = rtc.sdp_api();
        api.add_channel("ReliableDataChannel".into());
        let (offer, _) = api.apply().unwrap();
        format!("CONNECTREQUEST {connection} {}", offer.to_sdp_string())
    }

    pub fn offer(&self, world: u64, connection: u64) {
        self.send(Body::Message { recipient: world, text: self.offer_text(connection) });
    }

    pub fn join(&self, world: u64) -> (String, u16) {
        let socket = UdpSocket::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let mut rtc = Rtc::builder().clear_codecs().build(Instant::now());
        rtc.add_local_candidate(Candidate::host(socket.local_addr().unwrap(), "udp").unwrap());
        let mut api = rtc.sdp_api();
        api.add_channel("ReliableDataChannel".into());
        api.add_channel("UnreliableDataChannel".into());
        let (offer, pending) = api.apply().unwrap();
        let answer = self.exchange(world, offer.to_sdp_string());
        rtc.sdp_api().accept_answer(pending, SdpAnswer::from_sdp_string(&answer).unwrap()).unwrap();
        Visitor { rtc, socket, channel: None, protocol: self.protocol, compressed: false }.play()
    }

    fn exchange(&self, world: u64, offer: String) -> String {
        let text = format!("CONNECTREQUEST {CONNECTION} {offer}");
        let is_new = self.protocol >= 2259;
        let delivery = Delivery { recipient: world, session: SESSION, sequence: 1 };
        let offer = if is_new { Body::Reliable { delivery, text } } else { Body::Message { recipient: world, text } };
        self.send(offer.clone());
        self.send(offer);
        let mut confirmed = false;
        loop {
            let text = match self.receive().body {
                Body::Receipt(receipt) => {
                    assert_eq!(receipt, Delivery { recipient: self.id, ..delivery });
                    confirmed = true;
                    continue;
                }
                Body::Reliable { delivery, text } => {
                    assert!(is_new);
                    assert!(delivery.sequence > 0, "consoles drop the sequence 0");
                    self.send(Body::Receipt(Delivery { recipient: world, ..delivery }));
                    text
                }
                Body::Message { recipient, text } => {
                    assert!(!is_new);
                    assert_eq!(recipient, self.id);
                    text
                }
                other => panic!("unexpected {other:?}"),
            };
            assert_eq!(confirmed, is_new);
            assert!(text.len() < 1140, "consoles drop longer answers, this has {}", text.len());
            let answer = text.strip_prefix(&format!("CONNECTRESPONSE {CONNECTION} ")).unwrap();
            assert!(!answer.contains("a=identity"));
            return answer.to_owned();
        }
    }
}

struct Visitor {
    rtc: Rtc,
    socket: UdpSocket,
    channel: Option<ChannelId>,
    protocol: u32,
    compressed: bool,
}

impl Visitor {
    fn play(mut self) -> (String, u16) {
        let started = Instant::now();
        let mut buffer = [0; 2000];
        while started.elapsed() < PATIENCE {
            let wake = loop {
                match self.rtc.poll_output().unwrap() {
                    Output::Timeout(wake) => break wake,
                    Output::Transmit(packet) => {
                        self.socket.send_to(&packet.contents, packet.destination).unwrap();
                    }
                    Output::Event(Event::ChannelOpen(id, name)) if name == "ReliableDataChannel" => {
                        self.channel = Some(id);
                        self.say(id::NETWORK_SETTINGS_REQUEST, &self.protocol.to_be_bytes());
                    }
                    Output::Event(Event::ChannelData(data)) => {
                        if let Some(target) = self.hear(&data.data) {
                            return target;
                        }
                    }
                    Output::Event(_) => {}
                }
            };
            let wait = wake.saturating_duration_since(Instant::now()).max(Duration::from_millis(1));
            self.socket.set_read_timeout(Some(wait)).unwrap();
            let local = self.socket.local_addr().unwrap();
            let received: Option<(usize, SocketAddr)> = self.socket.recv_from(&mut buffer).ok();
            let input = match received {
                Some((length, source)) => {
                    Input::Receive(Instant::now(), Receive::new(Protocol::Udp, source, local, &buffer[..length]).unwrap())
                }
                None => Input::Timeout(Instant::now()),
            };
            self.rtc.handle_input(input).unwrap();
        }
        panic!("the console was never sent on");
    }

    fn hear(&mut self, segment: &[u8]) -> Option<(String, u16)> {
        assert_eq!(segment[0], 0);
        for (id, payload) in decode_batch(&segment[1..], self.compressed).unwrap() {
            match id {
                id::NETWORK_SETTINGS => {
                    assert_eq!(payload.len(), if self.protocol >= 2259 { 11 } else { 10 });
                    self.compressed = true;
                    self.say(id::LOGIN, &vec![7; 3 * SEGMENT]);
                }
                id::RESOURCE_PACKS => self.say(id::RESOURCE_PACK_ANSWER, &[2]),
                id::RESOURCE_PACK_STACK => self.say(id::RESOURCE_PACK_ANSWER, &[3]),
                id::START_GAME => self.say(id::CHUNK_RADIUS_REQUEST, &[0x20]),
                id::PLAY_STATUS if payload == [0, 0, 0, 3] => self.say(id::PLAYER_READY, &[0]),
                id::TRANSFER => return Some(self.read_transfer(&payload)),
                _ => {}
            }
        }
        None
    }

    fn read_transfer(&self, payload: &[u8]) -> (String, u16) {
        let mut reader = Reader(payload);
        let length = reader.var_u32().unwrap() as usize;
        let host = String::from_utf8(reader.take(length).unwrap().to_vec()).unwrap();
        let port = reader.u16().unwrap();
        assert_eq!(reader.rest().len(), if self.protocol >= 2259 { 3 } else { 2 });
        (host, port)
    }

    fn say(&mut self, id: u32, payload: &[u8]) {
        let message = match self.compressed {
            true => [vec![0xff], encode_batch(&[(id, payload.to_vec())], false)].concat(),
            false => encode_batch(&[(id, payload.to_vec())], false),
        };
        let segments = message.len().div_ceil(SEGMENT);
        for (index, part) in message.chunks(SEGMENT).enumerate() {
            let left = (segments - 1 - index) as u8;
            let mut channel = self.rtc.channel(self.channel.unwrap()).unwrap();
            assert!(channel.write(true, &[&[left], part].concat()).unwrap());
        }
    }
}
