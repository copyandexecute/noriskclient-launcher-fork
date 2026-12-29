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
pub struct ClientReleaseFeature {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub text: String,
    pub media: Option<String>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct ClientRelease {
    pub version: String,
    pub date: String,
    pub title: String,
    #[serde(default)]
    pub intro: String,
    pub cover: Option<String>,
    #[serde(default, deserialize_with = "lenient::vec")]
    pub features: Vec<ClientReleaseFeature>,
}

impl ClientRelease {
    pub fn with_absolute_media(mut self, is_experimental: bool) -> Self {
        let absolute = |path: String| match path.strip_prefix("/api/v1/") {
            Some(rest) => api_url(is_experimental, rest),
            None => path,
        };
        self.cover = self.cover.map(absolute);
        for feature in &mut self.features {
            feature.media = feature.media.take().map(absolute);
        }
        self
    }
}

#[derive(Deserialize)]
struct ReleaseHead {
    version: String,
}

#[derive(Deserialize)]
struct ReleaseList {
    #[serde(deserialize_with = "lenient::vec")]
    releases: Vec<ReleaseHead>,
}

pub struct ClientReleaseApi;

impl ClientReleaseApi {
    async fn get_latest(is_experimental: bool, locale: &str) -> Result<Option<ClientRelease>> {
        let list = nrc_get(&api_url(is_experimental, RELEASES_PATH))
            .query(&[("product", "client"), ("locale", locale)])
            .timeout(REQUEST_TIMEOUT)
            .json::<ReleaseList>("Client releases")
            .await?;
        let Some(newest) = list.releases.into_iter().next() else {
            return Ok(None);
        };
        let path = format!("{RELEASES_PATH}/client/{}", urlencoding::encode(&newest.version));
        let release = nrc_get(&api_url(is_experimental, &path))
            .query(&[("locale", locale)])
            .timeout(REQUEST_TIMEOUT)
            .json::<ClientRelease>("Client release")
            .await?;
        Ok(Some(release.with_absolute_media(is_experimental)))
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
