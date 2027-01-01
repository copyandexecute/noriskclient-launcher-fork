use serde_json::Value;

pub const MOD_METADATA_FILES: [&str; 4] = [
    "fabric.mod.json",
    "quilt.mod.json",
    "META-INF/neoforge.mods.toml",
    "META-INF/mods.toml",
];
pub const LEGACY_FORGE_METADATA_FILE: &str = "mcmod.info";

pub fn declared_icon_path(metadata_file: &str, content: &str) -> Option<String> {
    let path = match metadata_file {
        "fabric.mod.json" => json_icon(content, &["icon"]),
        "quilt.mod.json" => json_icon(content, &["quilt_loader", "metadata", "icon"]),
        LEGACY_FORGE_METADATA_FILE => mcmod_entry(content)?.get("logoFile")?.as_str().map(str::to_string),
        _ => toml_logo_file(content),
    }?;
    let normalized = path.trim().trim_start_matches('/').to_string();
    (!normalized.is_empty() && normalized.to_lowercase().ends_with(".png")).then_some(normalized)
}

pub(crate) fn mcmod_entry(content: &str) -> Option<Value> {
    let root: Value = serde_json::from_str(content).ok()?;
    root.get("modList").unwrap_or(&root).get(0).cloned()
}

fn json_icon(content: &str, keys: &[&str]) -> Option<String> {
    let root: Value = serde_json::from_str(content).ok()?;
    let icon = keys.iter().try_fold(&root, |node, key| node.get(key))?;
    match icon {
        Value::String(path) => Some(path.clone()),
        Value::Object(sizes) => sizes
            .iter()
            .filter_map(|(size, path)| Some((size.parse::<u32>().ok()?, path.as_str()?)))
            .max_by_key(|(size, _)| *size)
            .map(|(_, path)| path.to_string()),
        _ => None,
    }
}

fn toml_logo_file(content: &str) -> Option<String> {
    content.lines().find_map(|line| {
        let (key, value) = line.split_once('=')?;
        if key.trim() != "logoFile" {
            return None;
        }
        let value = value.split('#').next()?.trim();
        Some(value.trim_matches(|c| c == '"' || c == '\'').to_string())
    })
}
