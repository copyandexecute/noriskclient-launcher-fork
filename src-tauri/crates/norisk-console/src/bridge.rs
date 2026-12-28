use std::collections::{HashSet, VecDeque};
use std::io;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::Serialize;
use tokio::net::UdpSocket;
use tokio::sync::{watch, Semaphore};
use tokio::task::JoinSet;
use tokio::time::sleep;

use crate::discovery::{Body, Delivery, Packet, WorldCard};
use crate::signal::{Signal, SignalKind};
use crate::visit::{Visit, VisitError};
use crate::Destination;

pub const DISCOVERY_PORT: u16 = 7551;

const MAX_DATAGRAM: usize = 4096;
const MAX_VISITS: usize = 4;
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
        let me = rand::random();
        let host = Arc::new(Host {
            me,
            card: card.encode(&format!("{:016x}", rand::random::<u64>())),
            destination,
            mailbox: Mailbox { socket, me, session: rand::random(), sequence: AtomicU64::new(FIRST_SEQUENCE), unconfirmed: Mutex::default() },
            status: sender,
            seats: Arc::new(Semaphore::new(MAX_VISITS)),
        });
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
    me: u64,
    card: Vec<u8>,
    destination: Destination,
    mailbox: Mailbox,
    status: watch::Sender<Status>,
    seats: Arc<Semaphore>,
}

#[derive(Clone, Copy)]
struct Console {
    id: u64,
    address: SocketAddr,
    reliable: bool,
}

impl Host {
    async fn run(self: Arc<Self>) {
        let mut buffer = vec![0; MAX_DATAGRAM];
        let mut answered = Answered::default();
        let mut visits = JoinSet::new();
        loop {
            while visits.try_join_next().is_some() {}
            let (length, address) = match self.mailbox.socket.recv_from(&mut buffer).await {
                Ok(received) => received,
                Err(e) if e.kind() == io::ErrorKind::ConnectionReset => continue,
                Err(e) => {
                    log::debug!("[Console] LAN port: {e}");
                    sleep(PAUSE_AFTER_ERROR).await;
                    continue;
                }
            };
            if !is_local(address.ip()) {
                continue;
            }
            let Ok(Packet { sender, body }) = Packet::open(&buffer[..length]) else {
                continue;
            };
            if sender == self.me {
                continue;
            }
            let (text, reliable) = match body {
                Body::Request => {
                    self.introduce(address).await;
                    continue;
                }
                Body::Receipt(delivery) if delivery.recipient == self.me => {
                    self.mailbox.confirmed(delivery);
                    continue;
                }
                Body::Reliable { delivery, text } if delivery.recipient == self.me => {
                    let receipt = Delivery { recipient: sender, ..delivery };
                    self.mailbox.send(address, Body::Receipt(receipt)).await;
                    (text, true)
                }
                Body::Message { recipient, text } if recipient == self.me => (text, false),
                _ => continue,
            };
            let console = Console { id: sender, address, reliable };
            match Signal::parse(&text) {
                Ok(signal) if signal.kind == SignalKind::Offer && answered.is_new(sender, signal.connection) => {
                    visits.spawn(self.clone().welcome(console, signal));
                }
                _ => {}
            }
        }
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

    async fn welcome(self: Arc<Self>, console: Console, offer: Signal) {
        let Ok(_seat) = self.seats.clone().try_acquire_owned() else {
            log::warn!("[Console] Too many consoles join at once");
            return;
        };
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

    async fn visit(&self, console: Console, offer: Signal) -> Result<(), VisitError> {
        let (visit, answer) = Visit::accept(console.address, &offer.data, self.destination.clone()).await?;
        let answer = Signal { kind: SignalKind::Answer, data: answer, ..offer }.text();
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
