use serde_json::{Map, Value};

pub const FABRIC_METADATA: &str = "fabric.mod.json";
pub const QUILT_METADATA: &str = "quilt.mod.json";
pub const NEOFORGE_METADATA: &str = "META-INF/neoforge.mods.toml";
pub const FORGE_METADATA: &str = "META-INF/mods.toml";
pub const LEGACY_FORGE_METADATA: &str = "mcmod.info";

pub const MOD_METADATA_FILES: [&str; 4] = [FABRIC_METADATA, QUILT_METADATA, NEOFORGE_METADATA, FORGE_METADATA];

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct DeclaredMod {
    pub id: String,
    pub version: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ModMetadata {
    pub mods: Vec<DeclaredMod>,
    pub name: Option<String>,
    pub description: Option<String>,
    pub icon: Option<String>,
}

impl ModMetadata {
    pub fn parse(metadata_file: &str, content: &str) -> Self {
        let entries = mod_entries(metadata_file, content);
        let main = entries.first();
        Self {
            mods: entries.iter().filter_map(declared_mod).collect(),
            name: main.and_then(|entry| text(entry, &["name", "displayName"])),
            description: main.and_then(|entry| text(entry, &["description"])),
            icon: entries.iter().find_map(icon_path),
        }
    }

    pub fn into_ids(self) -> Vec<String> {
        self.mods.into_iter().map(|declared| declared.id).collect()
    }
}

fn mod_entries(metadata_file: &str, content: &str) -> Vec<Value> {
    match metadata_file {
        FABRIC_METADATA => json(content).into_iter().collect(),
        QUILT_METADATA => json(content).and_then(quilt_entry).into_iter().collect(),
        LEGACY_FORGE_METADATA => json(content).map(legacy_forge_entries).unwrap_or_default(),
        _ => toml_entries(content),
    }
}

fn json(content: &str) -> Option<Value> {
    serde_json::from_str(content).ok()
}

fn quilt_entry(root: Value) -> Option<Value> {
    let loader = root.get("quilt_loader")?.as_object()?;
    let mut entry = loader.get("metadata").and_then(Value::as_object).cloned().unwrap_or_default();
    entry.extend(loader.clone());
    Some(Value::Object(entry))
}

fn legacy_forge_entries(root: Value) -> Vec<Value> {
    root.get("modList").unwrap_or(&root).as_array().cloned().unwrap_or_default()
}

fn toml_entries(content: &str) -> Vec<Value> {
    let Ok(mut root) = toml::from_str::<Value>(content) else {
        return toml_tables(content)
            .into_iter()
            .filter(|(header, _)| header == "[[mods]]")
            .map(|(_, table)| Value::Object(table))
            .collect();
    };
    let shared_logo = root.get("logoFile").cloned();
    let Some(Value::Array(mut mods)) = root.get_mut("mods").map(Value::take) else {
        return Vec::new();
    };
    if let (Some(logo), Some(Value::Object(main))) = (shared_logo, mods.first_mut()) {
        main.entry("logoFile").or_insert(logo);
    }
    mods
}

fn toml_tables(content: &str) -> Vec<(String, Map<String, Value>)> {
    let mut tables: Vec<(String, Map<String, Value>)> = Vec::new();
    for line in content.lines().map(|line| line.split('#').next().unwrap_or_default().trim()) {
        if line.starts_with('[') {
            tables.push((line.replace(' ', ""), Map::new()));
        } else if let (Some((key, value)), Some((_, table))) = (line.split_once('='), tables.last_mut()) {
            let value = value.trim().trim_matches(|c| c == '"' || c == '\'');
            table.insert(key.trim().to_string(), value.into());
        }
    }
    tables
}

pub fn toml_required_ids(content: &str) -> Vec<String> {
    let is_required = |table: &Map<String, Value>| {
        let value = |key: &str| table.get(key).and_then(Value::as_str);
        value("mandatory").is_none_or(|mandatory| mandatory == "true")
            && value("type").is_none_or(|kind| kind.eq_ignore_ascii_case("required"))
            && value("side").is_none_or(|side| !side.eq_ignore_ascii_case("server"))
    };
    toml_tables(content)
        .into_iter()
        .filter(|(header, table)| header.starts_with("[[dependencies.") && is_required(table))
        .filter_map(|(_, table)| text(&Value::Object(table), &["modId"]))
        .collect()
}

fn text(entry: &Value, keys: &[&str]) -> Option<String> {
    let text = keys.iter().find_map(|key| entry.get(key)?.as_str())?;
    (!text.is_empty()).then(|| text.to_string())
}

fn declared_mod(entry: &Value) -> Option<DeclaredMod> {
    Some(DeclaredMod {
        id: text(entry, &["id", "modId", "modid"])?,
        version: text(entry, &["version"]).unwrap_or_default(),
    })
}

fn icon_path(entry: &Value) -> Option<String> {
    let path = match entry.get("icon").or_else(|| entry.get("logoFile"))? {
        Value::String(path) => path,
        Value::Object(sizes) => sizes
            .iter()
            .filter_map(|(size, path)| Some((size.parse::<u32>().ok()?, path.as_str()?)))
            .max_by_key(|(size, _)| *size)
            .map(|(_, path)| path)?,
        _ => return None,
    };
    let path = path.trim().trim_start_matches('/');
    path.to_lowercase().ends_with(".png").then(|| path.to_string())
}
