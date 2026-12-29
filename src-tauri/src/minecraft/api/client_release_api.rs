use crate::error::Result;
use crate::integrations::lenient;
use crate::state::content_cache_state::ContentCacheManager;
use crate::utils::api_base::api_url;
use crate::utils::http_client::nrc_get;
use serde::{Deserialize, Serialize};
use std::time::Duration;

const RELEASES_PATH: &str = "payback/content/releases";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);
const CACHE_KIND: &str = "client_release";
const CACHE_TTL_MS: u64 = 30 * 60 * 1000;

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct ClientRelease {
    pub version: String,
    pub date: String,
    pub cover: Option<String>,
}

impl ClientRelease {
    pub fn with_absolute_cover(mut self, is_experimental: bool) -> Self {
        self.cover = self.cover.map(|path| match path.strip_prefix("/api/v1/") {
            Some(rest) => api_url(is_experimental, rest),
            None => path,
        });
        self
    }
}

#[derive(Deserialize, Debug)]
pub struct ClientReleaseList {
    #[serde(deserialize_with = "lenient::vec")]
    pub releases: Vec<ClientRelease>,
}

pub struct ClientReleaseApi;

impl ClientReleaseApi {
    async fn get_latest(is_experimental: bool, locale: &str) -> Result<Option<ClientRelease>> {
        let list = nrc_get(&api_url(is_experimental, RELEASES_PATH))
            .query(&[("product", "client"), ("locale", locale)])
            .timeout(REQUEST_TIMEOUT)
            .json::<ClientReleaseList>("Client releases")
            .await?;
        let newest = list.releases.into_iter().next();
        Ok(newest.map(|release| release.with_absolute_cover(is_experimental)))
    }

    pub async fn get_latest_cached(
        cache: &ContentCacheManager,
        is_experimental: bool,
        locale: &str,
    ) -> Result<Option<ClientRelease>> {
        if is_experimental {
            return Self::get_latest(true, locale).await;
        }
        cache
            .fresh_or_fetch(CACHE_KIND, locale, CACHE_TTL_MS, || Self::get_latest(false, locale))
            .await
    }
}
