use std::io;
use std::net::{IpAddr, SocketAddr};
use std::time::{Duration, Instant};

use str0m::change::{SdpAnswer, SdpOffer};
use str0m::channel::ChannelId;
use str0m::net::{Protocol, Receive};
use str0m::{Candidate, Event, IceConnectionState, Input, Output, Rtc};
use tokio::net::UdpSocket;
use tokio::time::timeout;

use crate::greeter::Greeter;
use crate::Destination;

const RELIABLE_CHANNEL: &str = "ReliableDataChannel";
const MAX_DATAGRAM: usize = 2000;
const MAX_MESSAGE: usize = 4 << 20;
const CONNECT_TIME: Duration = Duration::from_secs(10);
const GREET_TIME: Duration = Duration::from_secs(45);
const TRANSFER_TIME: Duration = Duration::from_secs(3);

#[derive(Debug, thiserror::Error)]
pub enum VisitError {
    #[error("network: {0}")]
    Network(#[from] io::Error),
    #[error("connection: {0}")]
    Connection(#[from] str0m::RtcError),
    #[error("offer: {0}")]
    Offer(String),
    #[error("conversation: {0}")]
    Conversation(#[from] crate::greeter::GreetError),
    #[error("the console sent too much")]
    TooMuch,
    #[error("the console left before it was sent on")]
    Left,
    #[error("the console did not finish joining")]
    TimedOut,
}

pub struct Visit {
    rtc: Rtc,
    socket: UdpSocket,
    local: SocketAddr,
    channel: Option<ChannelId>,
    incoming: Vec<u8>,
    greeter: Greeter,
}

impl Visit {
    pub async fn accept(console: SocketAddr, offer: &str, destination: Destination) -> Result<(Self, String), VisitError> {
        let ip = address_facing(console).await?;
        let socket = UdpSocket::bind((ip, 0)).await?;
        let local = socket.local_addr()?;
        let mut rtc = Rtc::builder().set_ice_lite(true).clear_codecs().build(Instant::now());
        rtc.add_local_candidate(Candidate::host(local, "udp").map_err(|e| VisitError::Offer(e.to_string()))?);
        let offer = SdpOffer::from_sdp_string(offer).map_err(|e| VisitError::Offer(e.to_string()))?;
        let answer: SdpAnswer = rtc.sdp_api().accept_offer(offer)?;
        let visit = Self { rtc, socket, local, channel: None, incoming: Vec::new(), greeter: Greeter::new(destination) };
        Ok((visit, answer.to_sdp_string()))
    }

    pub async fn send_on(mut self) -> Result<(), VisitError> {
        let talked = self.talk().await;
        if self.greeter.transferred() {
            return Ok(());
        }
        talked
    }

    async fn talk(&mut self) -> Result<(), VisitError> {
        let mut limit = CONNECT_TIME;
        let mut until = Instant::now() + limit;
        let mut buffer = vec![0; MAX_DATAGRAM];
        loop {
            let wake = self.drain().await?;
            let limit_now = self.limit();
            if limit_now != limit {
                limit = limit_now;
                until = Instant::now() + limit;
            }
            if !self.rtc.is_alive() {
                return Err(VisitError::Left);
            }
            let now = Instant::now();
            if now >= until {
                return Err(VisitError::TimedOut);
            }
            self.receive(&mut buffer, wake.min(until).saturating_duration_since(now)).await?;
        }
    }

    fn limit(&self) -> Duration {
        match self.channel {
            _ if self.greeter.transferred() => TRANSFER_TIME,
            Some(_) => GREET_TIME,
            None => CONNECT_TIME,
        }
    }

    async fn receive(&mut self, buffer: &mut [u8], wait: Duration) -> Result<(), VisitError> {
        let received = timeout(wait, self.socket.recv_from(buffer)).await;
        let now = Instant::now();
        let input = match received {
            Ok(Ok((length, source))) => match Receive::new(Protocol::Udp, source, self.local, &buffer[..length]) {
                Ok(receive) => Input::Receive(now, receive),
                Err(_) => Input::Timeout(now),
            },
            Ok(Err(e)) if e.kind() != io::ErrorKind::ConnectionReset => return Err(e.into()),
            _ => Input::Timeout(now),
        };
        Ok(self.rtc.handle_input(input)?)
    }

    async fn drain(&mut self) -> Result<Instant, VisitError> {
        loop {
            match self.rtc.poll_output()? {
                Output::Timeout(wake) => return Ok(wake),
                Output::Transmit(packet) => {
                    self.socket.send_to(&packet.contents, packet.destination).await?;
                }
                Output::Event(Event::ChannelOpen(id, name)) if name == RELIABLE_CHANNEL => self.channel = Some(id),
                Output::Event(Event::ChannelData(data)) if Some(data.id) == self.channel => self.hear(&data.data)?,
                Output::Event(Event::ChannelClose(id)) if Some(id) == self.channel => self.rtc.disconnect(),
                Output::Event(Event::IceConnectionStateChange(IceConnectionState::Disconnected)) => self.rtc.disconnect(),
                Output::Event(_) => {}
            }
        }
    }

    fn hear(&mut self, segment: &[u8]) -> Result<(), VisitError> {
        let Some((&segments_left, data)) = segment.split_first() else {
            return Ok(());
        };
        if self.incoming.len() + data.len() > MAX_MESSAGE {
            return Err(VisitError::TooMuch);
        }
        self.incoming.extend_from_slice(data);
        if segments_left > 0 {
            return Ok(());
        }
        let message = std::mem::take(&mut self.incoming);
        for answer in self.greeter.answer(&message)? {
            self.say(&answer)?;
        }
        Ok(())
    }

    fn say(&mut self, message: &[u8]) -> Result<(), VisitError> {
        let Some(mut channel) = self.channel.and_then(|id| self.rtc.channel(id)) else {
            return Err(VisitError::Left);
        };
        let mut only_segment = vec![0];
        only_segment.extend_from_slice(message);
        match channel.write(true, &only_segment)? {
            true => Ok(()),
            false => Err(VisitError::TooMuch),
        }
    }
}

async fn address_facing(console: SocketAddr) -> io::Result<IpAddr> {
    let probe = UdpSocket::bind(("0.0.0.0", 0)).await?;
    probe.connect(console).await?;
    Ok(probe.local_addr()?.ip())
}
