use std::collections::HashMap;
use std::time::Duration;

use log::{info, warn};
use norisk_console::{Bridge, BridgeError, Destination, Status, WorldCard, DISCOVERY_PORT};
use once_cell::sync::Lazy;
use regex::Regex;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};
use tokio::sync::{watch, Mutex};
use tokio::task::JoinHandle;
use uuid::Uuid;

use crate::error::{CommandError, Result};
use crate::utils::api_base::api_url;
use crate::utils::http_client::nrc_get;

const STATE_EVENT: &str = "console_play:state";
const BEDROCK_PORT: u16 = 19132;
const WORLD_TIMEOUT: Duration = Duration::from_secs(5);

static WORLD_ADDRESS: Lazy<Regex> = Lazy::new(|| {
    Regex::new(concat!(
        r"^[a-z0-9]+\.(alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|omicron|pi|rho|",
        r"sigma|tau|upsilon|phi|chi|psi|omega|[a-z0-9-]+\.(hw|edge))\.norisk\.space$"
    ))
    .expect("the pattern for world addresses is valid")
});

static RUNNING: Lazy<Mutex<Option<Running>>> = Lazy::new(Mutex::default);

#[derive(Debug, thiserror::Error)]
pub enum ConsolePlayError {
    #[error("this is not the address of a hosted world")]
    NotAWorld,
    #[error("the world does not answer Bedrock players")]
    WorldUnreachable,
    #[error(transparent)]
    Bridge(#[from] BridgeError),
}

impl From<ConsolePlayError> for CommandError {
    fn from(error: ConsolePlayError) -> Self {
        let (key, args) = match &error {
            ConsolePlayError::NotAWorld => ("console_play.error.not_a_world", None),
            ConsolePlayError::WorldUnreachable => ("console_play.error.world_unreachable", None),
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
            name: info.name,
            level: info.level,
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

pub fn world_address(input: &str) -> Option<String> {
    let address = input.trim().to_ascii_lowercase();
    WORLD_ADDRESS.is_match(&address).then_some(address)
}

pub fn joinable_worlds(worlds: HashMap<Uuid, HostedWorld>) -> Vec<FriendWorld> {
    let mut joinable: Vec<_> = worlds
        .into_iter()
        .filter(|(_, world)| world.privacy == "PUBLIC")
        .filter_map(|(owner, world)| {
            let address = world_address(&format!("{}.{}", world.subdomain, world.domain))?;
            Some(FriendWorld { owner, address })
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
    let address = world_address(input).ok_or(ConsolePlayError::NotAWorld)?;
    let mut running = RUNNING.lock().await;
    let info = world_info(&address).await?;
    if let Some(previous) = running.take() {
        previous.close().await;
        tell(&app, None);
    }
    let destination = Destination { host: address.clone(), port: BEDROCK_PORT };
    let bridge = Bridge::open(info.into(), destination, DISCOVERY_PORT).await?;
    info!("[ConsolePlay] {address} is shown to consoles in the local network");
    let view = ConsolePlay { address: address.clone(), status: Status::Waiting };
    tell(&app, Some(&view));
    let reporter = tokio::spawn(report(app, address.clone(), bridge.status()));
    *running = Some(Running { address, bridge, reporter });
    Ok(view)
}

pub async fn stop(app: AppHandle) {
    if let Some(running) = RUNNING.lock().await.take() {
        running.close().await;
        tell(&app, None);
    }
}

fn tell(app: &AppHandle, view: Option<&ConsolePlay>) {
    let _ = app.emit(STATE_EVENT, view);
}

async fn report(app: AppHandle, address: String, mut status: watch::Receiver<Status>) {
    while status.changed().await.is_ok() {
        let status = *status.borrow_and_update();
        info!("[ConsolePlay] {address}: {status:?}");
        tell(&app, Some(&ConsolePlay { address: address.clone(), status }));
    }
}

async fn world_info(address: &str) -> std::result::Result<WorldInfo, ConsolePlayError> {
    for scheme in ["https", "http"] {
        let url = format!("{scheme}://{address}:{BEDROCK_PORT}/v1/join");
        match nrc_get(url).timeout(WORLD_TIMEOUT).json("Bedrock world info").await {
            Ok(info) => {
                if scheme == "http" {
                    warn!("[ConsolePlay] {address} answers without HTTPS, some consoles may refuse it");
                }
                return Ok(info);
            }
            Err(e) => info!("[ConsolePlay] {address} by {scheme}: {e}"),
        }
    }
    Err(ConsolePlayError::WorldUnreachable)
}
