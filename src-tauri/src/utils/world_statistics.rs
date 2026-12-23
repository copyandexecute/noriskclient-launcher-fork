use std::collections::HashMap;
use std::path::{Path, PathBuf};

use serde::Serialize;
use serde_json::{Map, Value};

const STATS_FOLDERS: [&str; 2] = ["players/stats", "stats"];

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorldStatistics {
    pub jumps: i64,
    pub deaths: i64,
    pub mob_kills: i64,
    pub mined: HashMap<String, i64>,
}

impl WorldStatistics {
    fn add(&mut self, other: WorldStatistics) {
        self.jumps += other.jumps;
        self.deaths += other.deaths;
        self.mob_kills += other.mob_kills;
        for (block, count) in other.mined {
            *self.mined.entry(block).or_default() += count;
        }
    }
}

pub fn read_world(world: &Path, players: &[String]) -> Option<WorldStatistics> {
    let files = own_files(world, players);
    if files.is_empty() {
        return None;
    }
    let mut total = WorldStatistics::default();
    for file in files {
        match std::fs::read(&file).map_err(|e| e.to_string()).and_then(|bytes| {
            serde_json::from_slice::<Value>(&bytes).map_err(|e| e.to_string())
        }) {
            Ok(content) => total.add(parse(&content)),
            Err(e) => log::warn!("Skipping unreadable statistics {}: {e}", file.display()),
        }
    }
    Some(total)
}

fn own_files(world: &Path, players: &[String]) -> Vec<PathBuf> {
    let mut files = STATS_FOLDERS
        .iter()
        .map(|folder| stats_files(&world.join(folder)))
        .find(|files| !files.is_empty())
        .unwrap_or_default();
    if files.len() > 1 {
        files.retain(|file| {
            file.file_stem()
                .and_then(|name| name.to_str())
                .is_some_and(|name| players.iter().any(|player| player.eq_ignore_ascii_case(name)))
        });
    }
    files
}

fn stats_files(folder: &Path) -> Vec<PathBuf> {
    let Ok(entries) = std::fs::read_dir(folder) else {
        return Vec::new();
    };
    entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.extension().is_some_and(|extension| extension == "json"))
        .collect()
}

pub fn parse(content: &Value) -> WorldStatistics {
    match content.get("stats").and_then(Value::as_object) {
        Some(stats) => parse_grouped(stats),
        None => content.as_object().map(parse_flat).unwrap_or_default(),
    }
}

fn parse_grouped(stats: &Map<String, Value>) -> WorldStatistics {
    let custom = |name: &str| {
        stats
            .get("minecraft:custom")
            .and_then(|group| group.get(name))
            .and_then(Value::as_i64)
            .unwrap_or(0)
    };
    WorldStatistics {
        jumps: custom("minecraft:jump"),
        deaths: custom("minecraft:deaths"),
        mob_kills: custom("minecraft:mob_kills"),
        mined: stats
            .get("minecraft:mined")
            .and_then(Value::as_object)
            .into_iter()
            .flatten()
            .filter_map(|(block, count)| Some((block.clone(), count.as_i64()?)))
            .collect(),
    }
}

fn parse_flat(stats: &Map<String, Value>) -> WorldStatistics {
    let value = |name: &str| stats.get(name).and_then(Value::as_i64).unwrap_or(0);
    WorldStatistics {
        jumps: value("stat.jump"),
        deaths: value("stat.deaths"),
        mob_kills: value("stat.mobKills"),
        mined: stats
            .iter()
            .filter_map(|(name, count)| {
                let block = name.strip_prefix("stat.mineBlock.")?;
                Some((block.replacen('.', ":", 1), count.as_i64()?))
            })
            .collect(),
    }
}
