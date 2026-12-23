use serde_json::json;
use uuid::Uuid;

use crate::error::Result;
use crate::shared_packs::model::{SharedMod, SharedPack};
use crate::state::profile_state::Profile;
use crate::utils::api_base::api_url;
use crate::utils::http_client::{nrc_delete, nrc_get, nrc_post, nrc_put};

pub struct SharedPackApi {
    pub token: String,
    pub is_experimental: bool,
}

impl SharedPackApi {
    fn url(&self, path: &str) -> String {
        api_url(self.is_experimental, &format!("launcher/shared-packs{path}"))
    }

    pub async fn list(&self) -> Result<Vec<SharedPack>> {
        nrc_get(self.url("")).bearer(&self.token).json("shared packs").await
    }

    pub async fn create(&self, profile: &Profile, mods: &[SharedMod]) -> Result<SharedPack> {
        let name: String = profile.name.chars().take(64).collect();
        nrc_post(self.url(""))
            .bearer(&self.token)
            .json_body(&json!({
                "name": name,
                "gameVersion": profile.game_version,
                "loader": profile.loader.as_str(),
                "loaderVersion": profile.loader_version.as_deref().and_then(|v| v.split_whitespace().next()),
                "mods": mods,
            }))
            .json("create shared pack")
            .await
    }

    pub async fn set_mods(&self, pack: &SharedPack, mods: &[SharedMod]) -> Result<SharedPack> {
        nrc_put(self.url(&format!("/{}/mods", pack.id)))
            .bearer(&self.token)
            .json_body(&json!({ "baseRevision": pack.revision, "mods": mods }))
            .json("shared pack mods")
            .await
    }

    pub async fn invite(&self, pack_id: &str, username: &str) -> Result<SharedPack> {
        nrc_post(self.url(&format!("/{pack_id}/members")))
            .bearer(&self.token)
            .json_body(&json!({ "username": username }))
            .json("shared pack invitation")
            .await
    }

    pub async fn accept(&self, pack_id: &str) -> Result<SharedPack> {
        nrc_post(self.url(&format!("/{pack_id}/accept")))
            .bearer(&self.token)
            .json_body(&json!({}))
            .json("accept shared pack")
            .await
    }

    pub async fn remove_member(&self, pack_id: &str, member: Uuid) -> Result<()> {
        nrc_delete(self.url(&format!("/{pack_id}/members/{member}")))
            .bearer(&self.token)
            .expect_success("shared pack member")
            .await
    }

    pub async fn delete(&self, pack_id: &str) -> Result<()> {
        nrc_delete(self.url(&format!("/{pack_id}")))
            .bearer(&self.token)
            .expect_success("delete shared pack")
            .await
    }
}
