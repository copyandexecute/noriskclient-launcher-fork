use crate::error::Result;
use crate::sync::model::MergeFormat;
use crate::sync::options_format::{separator_for, OptionsDocument, LANGUAGE_KEY};
use crate::utils::file_utils::write_atomic;
use log::info;
use std::fs::File;
use std::io::{BufReader, ErrorKind};
use std::path::{Path, PathBuf};
use zip::ZipArchive;

const OLD_ASSET_INDEX: &str = "pre-1.6";
const OPTIONS_FILE: &str = "options.txt";
const LANGUAGE_LIST: &str = "lang/languages.txt";
const DEFAULT_LANGUAGE: &str = "en_US";

pub async fn use_language_of_old_version(asset_index: &str, client_jar: PathBuf, game_directory: &Path) -> Result<()> {
    if asset_index != OLD_ASSET_INDEX {
        return Ok(());
    }

    let options_file = game_directory.join(OPTIONS_FILE);
    let text = match tokio::fs::read_to_string(&options_file).await {
        Ok(text) => text,
        Err(e) if matches!(e.kind(), ErrorKind::NotFound | ErrorKind::InvalidData) => return Ok(()),
        Err(e) => return Err(e.into()),
    };
    let mut options = OptionsDocument::parse(&text, separator_for(MergeFormat::MinecraftOptions));
    let Some(language) = options.get(LANGUAGE_KEY).map(str::to_string) else {
        return Ok(());
    };

    let wanted = language.clone();
    let Some(known) = tokio::task::spawn_blocking(move || language_in_jar(&client_jar, &wanted)).await?? else {
        return Ok(());
    };
    if known == language {
        return Ok(());
    }

    info!("This Minecraft version has no language '{language}', using '{known}'");
    options.set(LANGUAGE_KEY, &known);
    write_atomic(&options_file, options.render()).await
}

fn language_in_jar(client_jar: &Path, wanted: &str) -> Result<Option<String>> {
    let archive = ZipArchive::new(BufReader::new(File::open(client_jar)?))?;
    if archive.index_for_name(LANGUAGE_LIST).is_none() {
        return Ok(None);
    }
    let known = archive
        .file_names()
        .filter_map(|name| name.strip_prefix("lang/")?.strip_suffix(".lang"))
        .find(|language| language.eq_ignore_ascii_case(wanted))
        .unwrap_or(DEFAULT_LANGUAGE);
    Ok(Some(known.to_string()))
}
