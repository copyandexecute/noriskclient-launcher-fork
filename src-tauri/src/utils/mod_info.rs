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
use crate::utils::mod_config::{open_jar, read_text_entry};
use crate::utils::mod_metadata::{ModMetadata, LEGACY_FORGE_METADATA, MOD_METADATA_FILES};

const MAX_ICON_BYTES: u64 = 512 * 1024;
const MAX_ICON_PIXELS: u32 = 1024;
const MAX_NAME_CHARS: usize = 60;
const MAX_DESCRIPTION_CHARS: usize = 300;
const PNG_SIGNATURE: &[u8] = b"\x89PNG\r\n\x1a\n";

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct ModInfo {
    pub name: Option<String>,
    pub icon: Option<String>,
    pub description: Option<String>,
    pub translations: HashMap<String, String>,
}

pub fn read_mod_infos(jars: Vec<PathBuf>, languages: &[String]) -> HashMap<PathBuf, ModInfo> {
    let mut infos = HashMap::new();
    for jar in jars {
        match read_mod_info(&jar, languages) {
            Ok(Some(info)) => {
                infos.insert(jar, info);
            }
            Ok(None) => {}
            Err(e) => warn!("Could not read the description of {}: {}", jar.display(), e),
        }
    }
    infos
}

pub fn read_mod_info(jar: &Path, languages: &[String]) -> Result<Option<ModInfo>> {
    let Some(mut archive) = open_jar(jar)? else {
        return Ok(None);
    };
    for metadata_file in MOD_METADATA_FILES.into_iter().chain([LEGACY_FORGE_METADATA]) {
        let Some(content) = read_text_entry(&mut archive, metadata_file)? else {
            continue;
        };
        let metadata = ModMetadata::parse(metadata_file, &content);
        let Some(main) = metadata.mods.first() else {
            continue;
        };
        let plain = |text: &Option<String>, max_chars| plain_text(text.as_deref()?, max_chars);
        return Ok(Some(ModInfo {
            name: plain(&metadata.name, MAX_NAME_CHARS),
            icon: metadata.icon.as_deref().and_then(|path| read_icon(&mut archive, path)),
            description: plain(&metadata.description, MAX_DESCRIPTION_CHARS),
            translations: read_translations(&mut archive, &main.id, languages)?,
        }));
    }
    Ok(None)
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
