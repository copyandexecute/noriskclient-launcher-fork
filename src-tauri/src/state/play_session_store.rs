use crate::error::Result;
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::SqlitePool;
use std::collections::HashMap;
use uuid::Uuid;

const TOP_SERVERS: i64 = 3;

pub struct PlaySession {
    pub id: Uuid,
    pub started_at: DateTime<Utc>,
    pub seconds: i64,
    pub servers: HashMap<String, i64>,
}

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

pub async fn record(pool: &SqlitePool, session: &PlaySession) -> Result<()> {
    let mut tx = pool.begin().await?;
    let id = session.id.to_string();
    let inserted = sqlx::query("INSERT OR IGNORE INTO play_sessions (id, started_at, seconds) VALUES (?1, ?2, ?3)")
        .bind(&id)
        .bind(session.started_at.timestamp_millis())
        .bind(session.seconds)
        .execute(&mut *tx)
        .await?;
    if inserted.rows_affected() == 0 {
        return Ok(());
    }
    for (server, seconds) in &session.servers {
        sqlx::query("INSERT INTO play_session_servers (session_id, server, seconds) VALUES (?1, ?2, ?3)")
            .bind(&id)
            .bind(server)
            .bind(seconds)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(())
}

pub async fn recap(pool: &SqlitePool, from_ms: i64, to_ms: i64) -> Result<PlayRecap> {
    let (seconds, starts): (i64, i64) = sqlx::query_as(
        "SELECT COALESCE(SUM(seconds), 0), COUNT(*) FROM play_sessions
         WHERE started_at >= ?1 AND started_at < ?2",
    )
    .bind(from_ms)
    .bind(to_ms)
    .fetch_one(pool)
    .await?;
    let servers = sqlx::query_as(
        "SELECT visits.server AS server, SUM(visits.seconds) AS seconds
         FROM play_session_servers visits JOIN play_sessions sessions ON sessions.id = visits.session_id
         WHERE sessions.started_at >= ?1 AND sessions.started_at < ?2
         GROUP BY visits.server ORDER BY SUM(visits.seconds) DESC, visits.server LIMIT ?3",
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
