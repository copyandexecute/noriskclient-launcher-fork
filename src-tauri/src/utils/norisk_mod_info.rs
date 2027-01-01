use std::collections::HashMap;
use std::fs::File;
use std::io::Read;
use std::path::{Path, PathBuf};

use base64::{engine::general_purpose::STANDARD, Engine as _};
use log::warn;
use serde::Serialize;
use serde_json::Value;
use zip::ZipArchive;

use crate::error::Result;
use crate::utils::mod_config::{declared_mod_ids, open_jar, read_text_entry};
use crate::utils::mod_icon::{declared_icon_path, mcmod_entry, LEGACY_FORGE_METADATA_FILE, MOD_METADATA_FILES};

const MAX_ICON_BYTES: u64 = 512 * 1024;
const MAX_ICON_PIXELS: u32 = 1024;
const MAX_NAME_CHARS: usize = 60;
const MAX_DESCRIPTION_CHARS: usize = 300;
const PNG_SIGNATURE: &[u8] = b"\x89PNG\r\n\x1a\n";

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct NoriskModInfo {
    pub name: Option<String>,
    pub icon: Option<String>,
    pub description: Option<String>,
    pub translations: HashMap<String, String>,
}

pub fn read_norisk_mod_infos(jars: Vec<PathBuf>, languages: &[String]) -> HashMap<PathBuf, NoriskModInfo> {
    let mut infos = HashMap::new();
    for jar in jars {
        match read_norisk_mod_info(&jar, languages) {
            Ok(Some(info)) => {
                infos.insert(jar, info);
            }
            Ok(None) => {}
            Err(e) => warn!("Could not read the description of {}: {}", jar.display(), e),
        }
    }
    infos
}

pub fn read_norisk_mod_info(jar: &Path, languages: &[String]) -> Result<Option<NoriskModInfo>> {
    let Some(mut archive) = open_jar(jar)? else {
        return Ok(None);
    };
    for metadata_file in MOD_METADATA_FILES.into_iter().chain([LEGACY_FORGE_METADATA_FILE]) {
        let Some(metadata) = read_text_entry(&mut archive, metadata_file)? else {
            continue;
        };
        let Some(mod_id) = declared_mod_ids(metadata_file, &metadata).into_iter().next() else {
            continue;
        };
        let entry = mod_entry(metadata_file, &metadata).unwrap_or_default();
        let text = |field: &str, max_chars| plain_text(entry.get(field)?.as_str()?, max_chars);
        return Ok(Some(NoriskModInfo {
            name: text("name", MAX_NAME_CHARS).or_else(|| text("displayName", MAX_NAME_CHARS)),
            icon: declared_icon_path(metadata_file, &metadata).and_then(|path| read_icon(&mut archive, &path)),
            description: text("description", MAX_DESCRIPTION_CHARS),
            translations: read_translations(&mut archive, &mod_id, languages)?,
        }));
    }
    Ok(None)
}

fn mod_entry(metadata_file: &str, metadata: &str) -> Option<Value> {
    match metadata_file {
        "fabric.mod.json" => serde_json::from_str(metadata).ok(),
        "quilt.mod.json" => {
            let root: Value = serde_json::from_str(metadata).ok()?;
            root.pointer("/quilt_loader/metadata").cloned()
        }
        LEGACY_FORGE_METADATA_FILE => mcmod_entry(metadata),
        _ => {
            let root: Value = toml::from_str(metadata).ok()?;
            root.get("mods")?.get(0).cloned()
        }
    }
}

fn read_translations(
    archive: &mut ZipArchive<File>,
    mod_id: &str,
    languages: &[String],
) -> Result<HashMap<String, String>> {
    let keys = [
        format!("modmenu.descriptionTranslation.{mod_id}"),
        format!("fml.menu.mods.info.description.{mod_id}"),
    ];
    let mut translations = HashMap::new();
    for language in languages {
        let Some(content) = read_text_entry(archive, &format!("assets/{mod_id}/lang/{language}.json"))? else {
            continue;
        };
        let Ok(texts) = serde_json::from_str::<Value>(&content) else {
            continue;
        };
        let text = keys.iter().find_map(|key| texts.get(key)?.as_str());
        if let Some(description) = text.and_then(|text| plain_text(text, MAX_DESCRIPTION_CHARS)) {
            translations.insert(language.clone(), description);
        }
    }
    Ok(translations)
}

fn plain_text(text: &str, max_chars: usize) -> Option<String> {
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    let text: String = text.chars().filter(|c| !c.is_control()).collect();
    if text.chars().count() <= max_chars {
        return (!text.is_empty()).then_some(text);
    }
    let shortened: String = text.chars().take(max_chars).collect();
    Some(format!("{}…", shortened.trim_end()))
}

fn read_icon(archive: &mut ZipArchive<File>, path: &str) -> Option<String> {
    let mut bytes = Vec::new();
    archive.by_name(path).ok()?.take(MAX_ICON_BYTES + 1).read_to_end(&mut bytes).ok()?;
    let fits = bytes.len() as u64 <= MAX_ICON_BYTES && has_icon_size(&bytes);
    fits.then(|| format!("data:image/png;base64,{}", STANDARD.encode(&bytes)))
}

fn has_icon_size(png: &[u8]) -> bool {
    let side = |offset: usize| {
        let bytes = png.get(offset..offset + 4)?;
        Some(u32::from_be_bytes(bytes.try_into().ok()?))
    };
    png.starts_with(PNG_SIGNATURE)
        && [16, 20].into_iter().all(|offset| side(offset).is_some_and(|pixels| (1..=MAX_ICON_PIXELS).contains(&pixels)))
}
