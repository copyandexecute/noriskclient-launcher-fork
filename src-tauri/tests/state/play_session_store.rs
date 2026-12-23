use chrono::DateTime;
use noriskclient_launcher_v3_lib::state::play_session_store::*;
use uuid::Uuid;

fn session(started_at_ms: i64, seconds: i64, servers: &[(&str, i64)]) -> PlaySession {
    PlaySession {
        id: Uuid::new_v4(),
        started_at: DateTime::from_timestamp_millis(started_at_ms).unwrap(),
        seconds,
        servers: servers.iter().map(|(server, seconds)| (server.to_string(), *seconds)).collect(),
    }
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
    for played in [
        session(999, 50, &[("before.net", 50)]),
        session(1_000, 100, &[("a.net", 60), ("b.net", 30)]),
        session(1_999, 200, &[("b.net", 90), ("c.net", 10), ("d.net", 5)]),
        session(2_000, 400, &[("after.net", 400)]),
    ] {
        record(&pool, &played).await.unwrap();
    }

    let recap = recap(&pool, 1_000, 2_000).await.unwrap();

    assert_eq!((recap.seconds, recap.starts), (300, 2));
    assert_eq!(recap.servers, vec![server("b.net", 120), server("a.net", 60), server("c.net", 10)]);
    assert_eq!(recap.first_session_at, Some(999));
}

#[tokio::test]
async fn a_session_reported_twice_counts_once() {
    let pool = crate::harness::test_pool().await;
    let played = session(1_000, 100, &[("a.net", 60)]);
    record(&pool, &played).await.unwrap();
    record(&pool, &played).await.unwrap();

    let recap = recap(&pool, 0, 2_000).await.unwrap();

    assert_eq!((recap.seconds, recap.starts), (100, 1));
    assert_eq!(recap.servers, vec![server("a.net", 60)]);
}
