use std::collections::HashMap;

use serde::Serialize;
use sqlx::{Row, SqlitePool};
use uuid::Uuid;

use crate::error::Result;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PlayedSession {
    pub id: Uuid,
    pub profile_id: Uuid,
    pub profile_name: Option<String>,
    pub minecraft_version: Option<String>,
    pub started_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ServerVisit {
    pub server: String,
    pub joined_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaySessionRecord {
    pub profile_id: String,
    pub profile_name: Option<String>,
    pub minecraft_version: Option<String>,
    pub started_at: i64,
    pub ended_at: i64,
    pub servers: Vec<ServerStay>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerStay {
    pub server: String,
    pub joined_at: i64,
    pub left_at: i64,
}

pub async fn record(
    pool: &SqlitePool,
    session: &PlayedSession,
    visit: Option<&ServerVisit>,
    now: i64,
) -> Result<()> {
    let id = session.id.to_string();
    let mut tx = pool.begin().await?;
    sqlx::query(
        "INSERT INTO play_sessions (id, profile_id, profile_name, minecraft_version, started_at, ended_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT (id) DO UPDATE SET ended_at = MAX(ended_at, excluded.ended_at)",
    )
    .bind(&id)
    .bind(session.profile_id.to_string())
    .bind(&session.profile_name)
    .bind(&session.minecraft_version)
    .bind(session.started_at)
    .bind(now.max(session.started_at))
    .execute(&mut *tx)
    .await?;

    if let Some(visit) = visit {
        sqlx::query(
            "INSERT INTO play_server_stays (session_id, server, joined_at, left_at)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT (session_id, joined_at) DO UPDATE SET left_at = MAX(left_at, excluded.left_at)",
        )
        .bind(&id)
        .bind(&visit.server)
        .bind(visit.joined_at)
        .bind(now.max(visit.joined_at))
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    Ok(())
}

pub async fn list(pool: &SqlitePool) -> Result<Vec<PlaySessionRecord>> {
    let mut stays: HashMap<String, Vec<ServerStay>> = HashMap::new();
    for row in sqlx::query(
        "SELECT session_id, server, joined_at, left_at FROM play_server_stays ORDER BY joined_at",
    )
    .fetch_all(pool)
    .await?
    {
        stays.entry(row.get("session_id")).or_default().push(ServerStay {
            server: row.get("server"),
            joined_at: row.get("joined_at"),
            left_at: row.get("left_at"),
        });
    }

    let sessions = sqlx::query(
        "SELECT id, profile_id, profile_name, minecraft_version, started_at, ended_at
         FROM play_sessions ORDER BY started_at",
    )
    .fetch_all(pool)
    .await?;
    Ok(sessions
        .into_iter()
        .map(|row| PlaySessionRecord {
            servers: stays.remove(&row.get::<String, _>("id")).unwrap_or_default(),
            profile_id: row.get("profile_id"),
            profile_name: row.get("profile_name"),
            minecraft_version: row.get("minecraft_version"),
            started_at: row.get("started_at"),
            ended_at: row.get("ended_at"),
        })
        .collect())
}
