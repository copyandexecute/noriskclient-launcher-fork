use crate::error::Result;
use serde::Serialize;
use sqlx::SqlitePool;

const TOP_SERVERS: i64 = 3;

#[derive(Debug, PartialEq, Eq, Serialize, sqlx::FromRow)]
pub struct ServerPlaytime {
    pub server: String,
    pub seconds: i64,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct PlayRecap {
    pub seconds: i64,
    pub starts: i64,
    pub servers: Vec<ServerPlaytime>,
    pub first_session_at: Option<i64>,
}

pub async fn recap(pool: &SqlitePool, from_ms: i64, to_ms: i64) -> Result<PlayRecap> {
    let (seconds, starts): (i64, i64) = sqlx::query_as(
        "SELECT COALESCE(SUM(ended_at - started_at), 0) / 1000, COUNT(*) FROM play_sessions
         WHERE started_at >= ?1 AND started_at < ?2",
    )
    .bind(from_ms)
    .bind(to_ms)
    .fetch_one(pool)
    .await?;
    let servers = sqlx::query_as(
        "SELECT stays.server AS server, SUM(stays.left_at - stays.joined_at) / 1000 AS seconds
         FROM play_server_stays stays JOIN play_sessions sessions ON sessions.id = stays.session_id
         WHERE sessions.started_at >= ?1 AND sessions.started_at < ?2
         GROUP BY stays.server ORDER BY SUM(stays.left_at - stays.joined_at) DESC, stays.server LIMIT ?3",
    )
    .bind(from_ms)
    .bind(to_ms)
    .bind(TOP_SERVERS)
    .fetch_all(pool)
    .await?;
    let first_session_at = sqlx::query_scalar("SELECT MIN(started_at) FROM play_sessions")
        .fetch_one(pool)
        .await?;
    Ok(PlayRecap { seconds, starts, servers, first_session_at })
}
