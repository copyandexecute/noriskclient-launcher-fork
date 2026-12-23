use sqlx::{Row, SqlitePool};
use uuid::Uuid;

use crate::error::{AppError, Result};
use crate::shared_packs::model::SharedMod;

#[derive(Debug, Clone)]
pub struct SharedPackLink {
    pub profile_id: Uuid,
    pub pack_id: String,
    pub mods: Vec<SharedMod>,
}

pub async fn list(pool: &SqlitePool, account: Uuid) -> Result<Vec<SharedPackLink>> {
    sqlx::query("SELECT profile_id, pack_id, mods FROM shared_pack_links WHERE account_id = ?1")
        .bind(account.to_string())
        .fetch_all(pool)
        .await?
        .into_iter()
        .map(|row| {
            Ok(SharedPackLink {
                profile_id: Uuid::parse_str(row.get("profile_id"))
                    .map_err(|e| AppError::Other(format!("Broken shared pack link: {e}")))?,
                pack_id: row.get("pack_id"),
                mods: serde_json::from_str(row.get("mods"))?,
            })
        })
        .collect()
}

pub async fn save(pool: &SqlitePool, account: Uuid, link: &SharedPackLink) -> Result<()> {
    sqlx::query(
        "INSERT INTO shared_pack_links (profile_id, pack_id, account_id, mods) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT (profile_id) DO UPDATE SET pack_id = excluded.pack_id,
         account_id = excluded.account_id, mods = excluded.mods",
    )
    .bind(link.profile_id.to_string())
    .bind(&link.pack_id)
    .bind(account.to_string())
    .bind(serde_json::to_string(&link.mods)?)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn remove(pool: &SqlitePool, profile_id: Uuid) -> Result<()> {
    sqlx::query("DELETE FROM shared_pack_links WHERE profile_id = ?1")
        .bind(profile_id.to_string())
        .execute(pool)
        .await?;
    Ok(())
}
