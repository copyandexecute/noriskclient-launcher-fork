use crate::error::{AppError, Result};
use crate::integrations::lenient;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

const SEARCH_URL: &str = "https://api.modrinth.com/v3/search";
const SERVER_FACETS: &str = r#"[["project_types:minecraft_java_server"]]"#;
const PAGE_SIZE: u32 = 20;

#[derive(Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ModrinthServerSort {
    Popular,
    Players,
    Newest,
    Updated,
}

impl ModrinthServerSort {
    fn index(self) -> &'static str {
        match self {
            Self::Popular => "minecraft_java_server.verified_plays_2w",
            Self::Players => "minecraft_java_server.ping.data.players_online",
            Self::Newest => "newest",
            Self::Updated => "updated",
        }
    }
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum ModrinthServerContent {
    Vanilla {
        #[serde(default)]
        supported_game_versions: Vec<String>,
        #[serde(default)]
        recommended_game_version: Option<String>,
    },
    Modpack {
        project_id: String,
        version_id: String,
        #[serde(default)]
        project_name: Option<String>,
        #[serde(default)]
        project_icon: Option<String>,
    },
}

#[derive(Serialize, Debug, Clone, PartialEq, Eq)]
pub struct ModrinthServer {
    pub project_id: String,
    pub slug: String,
    pub name: String,
    pub author: Option<String>,
    pub summary: String,
    pub icon_url: Option<String>,
    pub categories: Vec<String>,
    pub address: String,
    pub players_online: Option<u32>,
    pub players_max: Option<u32>,
    pub game_versions: Vec<String>,
    pub loaders: Vec<String>,
    pub content: ModrinthServerContent,
}

#[derive(Serialize, Debug, Clone, PartialEq, Eq)]
pub struct ModrinthServerPage {
    pub servers: Vec<ModrinthServer>,
    pub next_offset: Option<u32>,
}

#[derive(Deserialize)]
struct SearchResponse {
    #[serde(default, deserialize_with = "lenient::vec")]
    hits: Vec<SearchHit>,
    total_hits: u32,
}

#[derive(Deserialize)]
struct SearchHit {
    project_id: String,
    slug: String,
    name: String,
    author: Option<String>,
    #[serde(default)]
    summary: String,
    icon_url: Option<String>,
    #[serde(default)]
    display_categories: Vec<String>,
    #[serde(default)]
    game_versions: Vec<String>,
    #[serde(default)]
    mrpack_loaders: Vec<String>,
    minecraft_java_server: JavaServer,
}

#[derive(Deserialize)]
struct JavaServer {
    address: String,
    content: ModrinthServerContent,
    ping: Option<Ping>,
}

#[derive(Deserialize)]
struct Ping {
    data: Option<PingData>,
}

#[derive(Deserialize)]
struct PingData {
    players_online: Option<u32>,
    players_max: Option<u32>,
}

impl From<SearchHit> for ModrinthServer {
    fn from(hit: SearchHit) -> Self {
        let ping = hit.minecraft_java_server.ping.and_then(|ping| ping.data);
        let mut seen = HashSet::new();
        let mut categories = hit.display_categories;
        categories.retain(|category| seen.insert(category.clone()));
        Self {
            project_id: hit.project_id,
            slug: hit.slug,
            name: hit.name,
            author: hit.author,
            summary: hit.summary,
            icon_url: hit.icon_url,
            categories,
            address: hit.minecraft_java_server.address,
            players_online: ping.as_ref().and_then(|data| data.players_online),
            players_max: ping.as_ref().and_then(|data| data.players_max),
            game_versions: hit.game_versions,
            loaders: hit.mrpack_loaders,
            content: hit.minecraft_java_server.content,
        }
    }
}

pub fn is_server_address(address: &str) -> bool {
    let (host, port) = match address.split_once(':') {
        Some((host, port)) => (host, Some(port)),
        None => (address, None),
    };
    let valid_host = !host.is_empty()
        && !host.starts_with(['-', '.'])
        && host
            .chars()
            .all(|c| c.is_alphanumeric() || matches!(c, '.' | '-' | '_'));
    valid_host && port.is_none_or(|port| port.parse::<u16>().is_ok_and(|port| port > 0))
}

pub fn parse_server_page(body: &str, offset: u32) -> Result<ModrinthServerPage> {
    let response: SearchResponse = serde_json::from_str(body)
        .map_err(|e| AppError::Other(format!("Failed to parse Modrinth servers: {}", e)))?;
    let end = offset + PAGE_SIZE;
    Ok(ModrinthServerPage {
        servers: response
            .hits
            .into_iter()
            .map(ModrinthServer::from)
            .filter(|server| is_server_address(&server.address))
            .collect(),
        next_offset: (end < response.total_hits).then_some(end),
    })
}

pub async fn search_servers(
    query: &str,
    sort: ModrinthServerSort,
    offset: u32,
) -> Result<ModrinthServerPage> {
    let body = crate::config::HTTP_CLIENT
        .get(SEARCH_URL)
        .query(&[
            ("query", query),
            ("facets", SERVER_FACETS),
            ("index", sort.index()),
            ("limit", &PAGE_SIZE.to_string()),
            ("offset", &offset.to_string()),
        ])
        .send()
        .await
        .and_then(|response| response.error_for_status())
        .map_err(|e| AppError::Other(format!("Modrinth server search failed: {}", e)))?
        .text()
        .await
        .map_err(|e| AppError::Other(format!("Failed to read Modrinth servers: {}", e)))?;
    parse_server_page(&body, offset)
}
