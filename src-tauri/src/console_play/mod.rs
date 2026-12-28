mod device;
#[cfg(target_os = "android")]
pub use device::plugin as device_plugin;

use std::collections::HashMap;
use std::time::Duration;

use log::{info, warn};
use norisk_console::{Bridge, BridgeError, Destination, Status, WorldCard, DISCOVERY_PORT};
use once_cell::sync::Lazy;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};
use tokio::sync::{watch, Mutex};
use tokio::task::JoinHandle;
use tokio::time::timeout;
use url::Host;
use uuid::Uuid;

use crate::error::{CommandError, Result};
use crate::utils::api_base::api_url;
use crate::utils::http_client::nrc_get;

const STATE_EVENT: &str = "console_play:state";
const BEDROCK_PORT: u16 = 19132;
const WORLD_TIMEOUT: Duration = Duration::from_secs(5);
const AWAKE_LIMIT: Duration = Duration::from_secs(10 * 60);
const MAX_NAME: usize = 64;

static RUNNING: Lazy<Mutex<Option<Running>>> = Lazy::new(Mutex::default);

#[derive(Debug, thiserror::Error)]
pub enum ConsolePlayError {
    #[error("this is not a server address")]
    InvalidAddress,
    #[error("the server does not answer Bedrock players")]
    Unreachable,
    #[cfg_attr(not(target_os = "android"), allow(dead_code))]
    #[error("the app may not use the local network")]
    NotAllowed,
    #[error(transparent)]
    Bridge(#[from] BridgeError),
}

impl From<ConsolePlayError> for CommandError {
    fn from(error: ConsolePlayError) -> Self {
        let (key, args) = match &error {
            ConsolePlayError::InvalidAddress => ("console_play.error.invalid_address", None),
            ConsolePlayError::Unreachable => ("console_play.error.unreachable", None),
            ConsolePlayError::NotAllowed => ("console_play.error.not_allowed", None),
            ConsolePlayError::Bridge(BridgeError::PortTaken) => ("console_play.error.port_taken", None),
            ConsolePlayError::Bridge(BridgeError::Port(reason)) => ("console_play.error.port", Some(vec![reason.to_string()])),
        };
        CommandError {
            message: error.to_string(),
            kind: "ConsolePlay".to_string(),
            translatable_key: Some(key.to_string()),
            args,
            status: None,
        }
    }
}

#[derive(Serialize, Clone)]
pub struct ConsolePlay {
    pub address: String,
    pub status: Status,
}

struct Running {
    address: String,
    bridge: Bridge,
    reporter: JoinHandle<()>,
}

impl Running {
    async fn close(self) {
        self.reporter.abort();
        let _ = self.reporter.await;
        self.bridge.close().await;
        info!("[ConsolePlay] {} is no longer shown", self.address);
    }

    fn view(&self) -> ConsolePlay {
        ConsolePlay { address: self.address.clone(), status: *self.bridge.status().borrow() }
    }
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct WorldInfo {
    pub name: String,
    pub level: String,
    pub version: String,
    pub protocol: i32,
    pub players: i32,
    pub max_players: i32,
    pub game_type: i32,
}

impl From<WorldInfo> for WorldCard {
    fn from(info: WorldInfo) -> Self {
        Self {
            name: info.name.chars().take(MAX_NAME).collect(),
            level: info.level.chars().take(MAX_NAME).collect(),
            version: info.version,
            protocol: info.protocol,
            players: info.players,
            max_players: info.max_players,
            game_type: info.game_type,
        }
    }
}

#[derive(Deserialize)]
pub struct HostedWorld {
    subdomain: String,
    domain: String,
    #[serde(default)]
    privacy: String,
}

#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct FriendWorld {
    pub owner: Uuid,
    pub address: String,
}

pub fn server_address(input: &str) -> Option<Destination> {
    let input = input.trim();
    let (host, port) = match input.rsplit_once(':') {
        Some((host, port)) => (host, port.parse().ok().filter(|port| *port > 0)?),
        None => (input, BEDROCK_PORT),
    };
    let host = match Host::parse(host).ok()? {
        Host::Ipv4(ip) if ip.to_string() == host && !ip.is_loopback() && !ip.is_unspecified() => ip.to_string(),
        Host::Domain(name) if name.contains('.') && name.split('.').all(|label| !label.is_empty()) => name,
        _ => return None,
    };
    Some(Destination { host, port })
}

fn shown(destination: &Destination) -> String {
    match destination.port {
        BEDROCK_PORT => destination.host.clone(),
        port => format!("{}:{port}", destination.host),
    }
}

pub fn joinable_worlds(worlds: HashMap<Uuid, HostedWorld>) -> Vec<FriendWorld> {
    let mut joinable: Vec<_> = worlds
        .into_iter()
        .filter(|(_, world)| world.privacy == "PUBLIC")
        .filter_map(|(owner, world)| {
            let destination = server_address(&format!("{}.{}", world.subdomain, world.domain))?;
            Some(FriendWorld { owner, address: shown(&destination) })
        })
        .collect();
    joinable.sort_by(|a, b| a.address.cmp(&b.address));
    joinable
}

pub async fn friend_worlds(token: &str, is_experimental: bool) -> Result<Vec<FriendWorld>> {
    let worlds = nrc_get(api_url(is_experimental, "launcher/custom-servers/open-to-lan"))
        .bearer(token)
        .json("hosted worlds of friends")
        .await?;
    Ok(joinable_worlds(worlds))
}

pub async fn current() -> Option<ConsolePlay> {
    RUNNING.lock().await.as_ref().map(Running::view)
}

pub async fn start(app: AppHandle, input: &str) -> std::result::Result<ConsolePlay, ConsolePlayError> {
    let destination = server_address(input).ok_or(ConsolePlayError::InvalidAddress)?;
    let mut running = RUNNING.lock().await;
    if let Some(previous) = running.take() {
        previous.close().await;
        tell(&app, None);
    }
    device::prepare(&app).await?;
    match show(&app, destination).await {
        Ok(started) => {
            let view = started.view();
            *running = Some(started);
            Ok(view)
        }
        Err(e) => {
            device::rest(&app).await;
            Err(e)
        }
    }
}

async fn show(app: &AppHandle, destination: Destination) -> std::result::Result<Running, ConsolePlayError> {
    let info = world_info(&destination).await?;
    let address = shown(&destination);
    let bridge = Bridge::open(info.into(), destination, DISCOVERY_PORT).await?;
    info!("[ConsolePlay] {address} is shown to consoles in the local network");
    tell(app, Some(&ConsolePlay { address: address.clone(), status: Status::Waiting }));
    let reporter = tokio::spawn(report(app.clone(), address.clone(), bridge.status()));
    Ok(Running { address, bridge, reporter })
}

pub async fn stop(app: AppHandle) {
    if let Some(running) = RUNNING.lock().await.take() {
        running.close().await;
        device::rest(&app).await;
        tell(&app, None);
    }
}

fn tell(app: &AppHandle, view: Option<&ConsolePlay>) {
    let _ = app.emit(STATE_EVENT, view);
}

async fn report(app: AppHandle, address: String, mut status: watch::Receiver<Status>) {
    loop {
        match timeout(AWAKE_LIMIT, status.changed()).await {
            Ok(Ok(())) => {}
            Ok(Err(_)) => return,
            Err(_) => {
                device::rest(&app).await;
                continue;
            }
        }
        let status = *status.borrow_and_update();
        info!("[ConsolePlay] {address}: {status:?}");
        tell(&app, Some(&ConsolePlay { address: address.clone(), status }));
        if status == Status::SentOn {
            device::rest(&app).await;
        }
    }
}

async fn world_info(server: &Destination) -> std::result::Result<WorldInfo, ConsolePlayError> {
    for scheme in ["https", "http"] {
        let url = format!("{scheme}://{}:{}/v1/join", server.host, server.port);
        match nrc_get(url).timeout(WORLD_TIMEOUT).json("Bedrock world info").await {
            Ok(info) => {
                if scheme == "http" {
                    warn!("[ConsolePlay] {} answers without HTTPS, some consoles may refuse it", server.host);
                }
                return Ok(info);
            }
            Err(e) => info!("[ConsolePlay] {} by {scheme}: {e}", server.host),
        }
    }
    Err(ConsolePlayError::Unreachable)
}
