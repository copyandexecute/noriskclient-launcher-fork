use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::commands::request_context::AccountCtx;
use crate::error::Result;
use crate::utils::api_base::api_url;
use crate::utils::api_utils::api_error_from_response;
use crate::utils::http_client::{nrc_delete, nrc_get, nrc_put};

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct OnlineSyncPack {
    pub id: Uuid,
    pub name: String,
    #[serde(rename(deserialize = "sizeBytes"))]
    pub size_bytes: u64,
    #[serde(rename(deserialize = "updatedAt"))]
    pub updated_at: i64,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct OnlineSyncPacks {
    pub packs: Vec<OnlineSyncPack>,
    #[serde(rename(deserialize = "maxPacks"))]
    pub max_packs: u32,
    #[serde(rename(deserialize = "maxBytes"))]
    pub max_bytes: u64,
}

pub struct SyncPackApi;

impl SyncPackApi {
    fn pack_url(ctx: &AccountCtx, id: Uuid) -> String {
        api_url(ctx.is_experimental, &format!("payback/sync-packs/{}", id))
    }

    pub async fn list(ctx: &AccountCtx) -> Result<OnlineSyncPacks> {
        nrc_get(api_url(ctx.is_experimental, "payback/sync-packs"))
            .bearer(&ctx.token)
            .json("Online sync packs")
            .await
    }

    pub async fn save(ctx: &AccountCtx, id: Uuid, name: &str, content: Vec<u8>) -> Result<OnlineSyncPack> {
        nrc_put(Self::pack_url(ctx, id))
            .bearer(&ctx.token)
            .query(&[("name", name)])
            .header("Content-Type", "application/octet-stream")
            .body(content)
            .json("Save online sync pack")
            .await
    }

    pub async fn content(ctx: &AccountCtx, id: Uuid) -> Result<Vec<u8>> {
        let response = nrc_get(Self::pack_url(ctx, id))
            .bearer(&ctx.token)
            .send("Load online sync pack")
            .await?;
        if !response.status().is_success() {
            return Err(api_error_from_response(response, "Load online sync pack").await);
        }
        Ok(response.bytes().await?.to_vec())
    }

    pub async fn delete(ctx: &AccountCtx, id: Uuid) -> Result<()> {
        nrc_delete(Self::pack_url(ctx, id))
            .bearer(&ctx.token)
            .expect_success("Delete online sync pack")
            .await
    }
}
