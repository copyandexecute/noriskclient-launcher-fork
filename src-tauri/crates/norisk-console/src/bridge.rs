use std::collections::{HashSet, VecDeque};
use std::io;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use futures_util::stream::{FuturesUnordered, StreamExt};
use serde::Serialize;
use tokio::net::UdpSocket;
use tokio::sync::watch;
use tokio::time::sleep;

use crate::discovery::{Body, Delivery, Packet, WorldCard};
use crate::visit::{Visit, VisitError};
use crate::Destination;

pub const DISCOVERY_PORT: u16 = 7551;

const OFFER: &str = "CONNECTREQUEST";
const ANSWER: &str = "CONNECTRESPONSE";
const MAX_DATAGRAM: usize = u16::MAX as usize;
const MAX_VISITS: usize = 8;
const REMEMBERED_OFFERS: usize = 64;
const FIRST_SEQUENCE: u64 = 1;
const PAUSE_AFTER_ERROR: Duration = Duration::from_secs(1);
const RESEND_AFTER_MS: [u64; 7] = [100, 200, 400, 500, 500, 500, 500];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Status {
    Waiting,
    Found,
    Joining,
    SentOn,
    Failed,
}

#[derive(Debug, thiserror::Error)]
pub enum BridgeError {
    #[error("another program already uses the port for LAN games")]
    PortTaken,
    #[error("the port for LAN games could not be opened: {0}")]
    Port(io::Error),
}

pub struct Bridge {
    task: tokio::task::JoinHandle<()>,
    status: watch::Receiver<Status>,
    port: u16,
}

impl Bridge {
    pub async fn open(card: WorldCard, destination: Destination, port: u16) -> Result<Self, BridgeError> {
        let socket = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, port)).await.map_err(|e| match e.kind() {
            io::ErrorKind::AddrInUse => BridgeError::PortTaken,
            _ => BridgeError::Port(e),
        })?;
        let port = socket.local_addr().map_err(BridgeError::Port)?.port();
        let (sender, status) = watch::channel(Status::Waiting);
        let host = Host {
            card: card.encode(&format!("{:016x}", rand::random::<u64>())),
            destination,
            mailbox: Mailbox { socket, me: rand::random(), session: rand::random(), sequence: AtomicU64::new(FIRST_SEQUENCE), unconfirmed: Mutex::default() },
            status: sender,
        };
        Ok(Self { task: tokio::spawn(host.run()), status, port })
    }

    pub fn status(&self) -> watch::Receiver<Status> {
        self.status.clone()
    }

    pub fn port(&self) -> u16 {
        self.port
    }

    pub async fn close(mut self) {
        self.task.abort();
        let _ = (&mut self.task).await;
    }
}

impl Drop for Bridge {
    fn drop(&mut self) {
        self.task.abort();
    }
}

struct Host {
    card: Vec<u8>,
    destination: Destination,
    mailbox: Mailbox,
    status: watch::Sender<Status>,
}

struct Offer {
    connection: u64,
    sdp: String,
}

impl Offer {
    fn parse(text: &str) -> Option<Self> {
        let (connection, sdp) = text.strip_prefix(OFFER)?.strip_prefix(' ')?.split_once(' ')?;
        Some(Self { connection: connection.parse().ok()?, sdp: sdp.to_owned() })
    }
}

#[derive(Clone, Copy)]
struct Console {
    id: u64,
    address: SocketAddr,
    reliable: bool,
}

impl Host {
    async fn run(self) {
        let mut buffer = vec![0; MAX_DATAGRAM];
        let mut answered = Answered::default();
        let mut visits = FuturesUnordered::new();
        loop {
            let received = tokio::select! {
                Some(()) = visits.next() => continue,
                received = self.mailbox.socket.recv_from(&mut buffer) => received,
            };
            let (length, address) = match received {
                Ok(received) => received,
                Err(e) if e.kind() == io::ErrorKind::ConnectionReset => continue,
                Err(e) => {
                    log::debug!("[Console] LAN port: {e}");
                    sleep(PAUSE_AFTER_ERROR).await;
                    continue;
                }
            };
            let Some((console, offer)) = self.read(&buffer[..length], address).await else {
                continue;
            };
            if visits.len() < MAX_VISITS && answered.is_new(console.id, offer.connection) {
                visits.push(self.welcome(console, offer));
            }
        }
    }

    async fn read(&self, datagram: &[u8], address: SocketAddr) -> Option<(Console, Offer)> {
        if !is_local(address.ip()) {
            return None;
        }
        let me = self.mailbox.me;
        let Packet { sender, body } = Packet::open(datagram).ok()?;
        let (text, reliable) = match body {
            Body::Request => {
                self.introduce(address).await;
                return None;
            }
            Body::Receipt(delivery) if delivery.recipient == me => {
                self.mailbox.confirmed(delivery);
                return None;
            }
            Body::Reliable { delivery, text } if delivery.recipient == me => {
                let receipt = Delivery { recipient: sender, ..delivery };
                self.mailbox.send(address, Body::Receipt(receipt)).await;
                (text, true)
            }
            Body::Message { recipient, text } if recipient == me => (text, false),
            _ => return None,
        };
        Some((Console { id: sender, address, reliable }, Offer::parse(&text)?))
    }

    async fn introduce(&self, address: SocketAddr) {
        self.mailbox.send(address, Body::Response { card: self.card.clone() }).await;
        self.status.send_if_modified(|status| {
            let is_first = *status == Status::Waiting;
            if is_first {
                *status = Status::Found;
            }
            is_first
        });
    }

    async fn welcome(&self, console: Console, offer: Offer) {
        self.status.send_replace(Status::Joining);
        let status = match self.visit(console, offer).await {
            Ok(()) => Status::SentOn,
            Err(e) => {
                log::warn!("[Console] A console could not join: {e}");
                Status::Failed
            }
        };
        self.status.send_replace(status);
    }

    async fn visit(&self, console: Console, offer: Offer) -> Result<(), VisitError> {
        let (visit, answer) = Visit::accept(console.address, &offer.sdp, self.destination.clone()).await?;
        let answer = format!("{ANSWER} {} {answer}", offer.connection);
        let ((), result) = tokio::join!(self.mailbox.deliver(console, answer), visit.send_on());
        result
    }
}

struct Mailbox {
    socket: UdpSocket,
    me: u64,
    session: u64,
    sequence: AtomicU64,
    unconfirmed: Mutex<HashSet<u64>>,
}

impl Mailbox {
    async fn send(&self, to: SocketAddr, body: Body) {
        let packet = Packet { sender: self.me, body }.seal();
        if let Err(e) = self.socket.send_to(&packet, to).await {
            log::debug!("[Console] Answer not sent: {e}");
        }
    }

    async fn deliver(&self, to: Console, text: String) {
        if !to.reliable {
            return self.send(to.address, Body::Message { recipient: to.id, text }).await;
        }
        let sequence = self.sequence.fetch_add(1, Ordering::Relaxed);
        self.waiting().insert(sequence);
        let body = Body::Reliable { delivery: Delivery { recipient: to.id, session: self.session, sequence }, text };
        self.send(to.address, body.clone()).await;
        for pause in RESEND_AFTER_MS {
            sleep(Duration::from_millis(pause)).await;
            if !self.waiting().contains(&sequence) {
                return;
            }
            self.send(to.address, body.clone()).await;
        }
        self.waiting().remove(&sequence);
    }

    fn confirmed(&self, delivery: Delivery) {
        if delivery.session == self.session {
            self.waiting().remove(&delivery.sequence);
        }
    }

    fn waiting(&self) -> std::sync::MutexGuard<'_, HashSet<u64>> {
        self.unconfirmed.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

#[derive(Default)]
struct Answered(VecDeque<(u64, u64)>);

impl Answered {
    fn is_new(&mut self, console: u64, connection: u64) -> bool {
        if self.0.contains(&(console, connection)) {
            return false;
        }
        self.0.truncate(REMEMBERED_OFFERS - 1);
        self.0.push_front((console, connection));
        true
    }
}

fn is_local(ip: IpAddr) -> bool {
    matches!(ip, IpAddr::V4(ip) if ip.is_private() || ip.is_link_local() || ip.is_loopback())
}
