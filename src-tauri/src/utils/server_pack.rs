use crate::config::{client_builder, ProjectDirsExt, LAUNCHER_DIRECTORY};
use crate::error::{AppError, Result};
use crate::utils::mc_utils::{dns_resolver, parse_minecraft_address};
use log::info;
use sanitize_filename::sanitize;
use serde::Serialize;
use std::net::IpAddr;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tempfile::NamedTempFile;
use tokio::fs;
use tokio::io::AsyncWriteExt;
use trust_dns_resolver::error::ResolveErrorKind;
use trust_dns_resolver::proto::op::ResponseCode;
use url::{Host, Url};

const RECORD_PREFIX: &str = "_norisk-pack";
const PACK_EXTENSION: &str = ".mrpack";
const PACKS_FOLDER: &str = "server_packs";
const MAX_PACK_BYTES: u64 = 512 * 1024 * 1024;
const STALL_TIMEOUT: Duration = Duration::from_secs(30);

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerPackOffer {
    pub download_host: String,
}

pub async fn find_offer(address: &str) -> Result<Option<ServerPackOffer>> {
    let url = lookup_pack_url(&server_domain(address)?).await?;
    Ok(url.and_then(|url| {
        url.host_str().map(|host| ServerPackOffer {
            download_host: host.to_string(),
        })
    }))
}

pub async fn download(address: &str) -> Result<PathBuf> {
    let domain = server_domain(address)?;
    let url = lookup_pack_url(&domain)
        .await?
        .ok_or_else(|| AppError::Download(format!("{} offers no modpack", domain)))?;

    let folder = LAUNCHER_DIRECTORY.meta_dir().join(PACKS_FOLDER);
    fs::create_dir_all(&folder).await?;
    let target = folder.join(sanitize(format!("{}{}", domain, PACK_EXTENSION)));
    info!("Downloading the modpack of {} from {}", domain, url);
    download_to(url, &target).await?;
    Ok(target)
}

pub fn server_domain(address: &str) -> Result<String> {
    let (host, _) = parse_minecraft_address(address.trim()).map_err(AppError::InvalidInput)?;
    Ok(host.trim_end_matches('.').to_lowercase())
}

pub fn pack_url<'a>(records: impl IntoIterator<Item = &'a str>) -> Option<Url> {
    records
        .into_iter()
        .filter_map(|record| Url::parse(record.trim()).ok())
        .find(is_allowed)
}

fn is_allowed(url: &Url) -> bool {
    url.scheme() == "https"
        && matches!(url.host(), Some(Host::Domain(_)))
        && url.username().is_empty()
        && url.password().is_none()
        && url.path().to_lowercase().ends_with(PACK_EXTENSION)
}

async fn lookup_pack_url(domain: &str) -> Result<Option<Url>> {
    if domain.is_empty() || domain.parse::<IpAddr>().is_ok() {
        return Ok(None);
    }
    match dns_resolver().txt_lookup(format!("{}.{}.", RECORD_PREFIX, domain)).await {
        Ok(lookup) => {
            let records: Vec<String> = lookup.iter().map(ToString::to_string).collect();
            Ok(pack_url(records.iter().map(String::as_str)))
        }
        Err(e) if has_no_record(e.kind()) => Ok(None),
        Err(e) => Err(AppError::Other(format!("Cannot look up the modpack of {}: {}", domain, e))),
    }
}

fn has_no_record(error: &ResolveErrorKind) -> bool {
    matches!(
        error,
        ResolveErrorKind::NoRecordsFound {
            response_code: ResponseCode::NoError | ResponseCode::NXDomain,
            ..
        }
    )
}

async fn download_to(url: Url, target: &Path) -> Result<()> {
    let client = client_builder().https_only(true).read_timeout(STALL_TIMEOUT).build()?;
    let mut response = client.get(url).send().await?.error_for_status()?;

    let folder = target.parent().unwrap_or(target);
    let (file, staged) = NamedTempFile::new_in(folder)?.into_parts();
    let mut file = fs::File::from_std(file);
    let mut written = 0;
    while let Some(chunk) = response.chunk().await? {
        written += chunk.len() as u64;
        if written > MAX_PACK_BYTES {
            return Err(AppError::Download("The modpack of the server is too large".to_string()));
        }
        file.write_all(&chunk).await?;
    }
    file.flush().await?;
    drop(file);
    fs::rename(&staged, target).await?;
    Ok(())
}
