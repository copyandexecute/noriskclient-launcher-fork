use noriskclient_launcher_v3_lib::state::play_recap::*;
use noriskclient_launcher_v3_lib::state::play_session_store::{record, PlayedSession, ServerVisit};
use sqlx::SqlitePool;
use uuid::Uuid;

async fn play(pool: &SqlitePool, started_at: i64, ended_at: i64, stays: &[(&str, i64, i64)]) {
    let session = PlayedSession {
        id: Uuid::new_v4(),
        profile_id: Uuid::new_v4(),
        profile_name: None,
        minecraft_version: None,
        started_at,
    };
    for (server, joined_at, left_at) in stays {
        let visit = ServerVisit { server: server.to_string(), joined_at: *joined_at };
        record(pool, &session, Some(&visit), *left_at).await.unwrap();
    }
    record(pool, &session, None, ended_at).await.unwrap();
}

fn server(name: &str, seconds: i64) -> ServerPlaytime {
    ServerPlaytime { server: name.to_string(), seconds }
}

#[tokio::test]
async fn a_month_without_games_is_empty() {
    let pool = crate::harness::test_pool().await;
    let empty = PlayRecap { seconds: 0, starts: 0, servers: vec![], first_session_at: None };
    assert_eq!(recap(&pool, 0, 1_000).await.unwrap(), empty);
}

#[tokio::test]
async fn the_recap_adds_up_the_sessions_that_started_in_the_month() {
    let pool = crate::harness::test_pool().await;
    play(&pool, 99_000, 150_000, &[("before.net", 99_000, 150_000)]).await;
    play(&pool, 100_000, 200_000, &[("a.net", 110_000, 170_000), ("b.net", 170_000, 200_000)]).await;
    play(&pool, 499_000, 699_000, &[("b.net", 500_000, 590_000), ("c.net", 590_000, 600_000), ("d.net", 600_000, 605_000)]).await;
    play(&pool, 500_000, 900_000, &[("after.net", 500_000, 900_000)]).await;

    let recap = recap(&pool, 100_000, 500_000).await.unwrap();

    assert_eq!((recap.seconds, recap.starts), (300, 2));
    assert_eq!(recap.servers, vec![server("b.net", 120), server("a.net", 60), server("c.net", 10)]);
    assert_eq!(recap.first_session_at, Some(99_000));
}
