use noriskclient_launcher_v3_lib::state::play_session_store::*;
use uuid::Uuid;

fn session() -> PlayedSession {
    PlayedSession {
        id: Uuid::new_v4(),
        profile_id: Uuid::new_v4(),
        profile_name: Some("Survival".into()),
        minecraft_version: Some("1.21.11".into()),
        started_at: 1_000,
    }
}

fn visit(server: &str, joined_at: i64) -> ServerVisit {
    ServerVisit { server: server.into(), joined_at }
}

#[tokio::test]
async fn a_session_grows_while_the_game_runs() {
    let pool = crate::harness::test_pool().await;
    let session = session();
    record(&pool, &session, None, 5_000).await.unwrap();
    record(&pool, &session, None, 9_000).await.unwrap();

    let sessions = list(&pool).await.unwrap();
    assert_eq!(sessions.len(), 1);
    assert_eq!((sessions[0].started_at, sessions[0].ended_at), (1_000, 9_000));
    assert_eq!(sessions[0].profile_name.as_deref(), Some("Survival"));
}

#[tokio::test]
async fn every_server_visit_keeps_its_own_time() {
    let pool = crate::harness::test_pool().await;
    let session = session();
    for (visit, now) in [
        (Some(visit("hypixel.net", 2_000)), 3_000),
        (Some(visit("hypixel.net", 2_000)), 4_000),
        (None, 5_000),
        (Some(visit("gommehd.net", 6_000)), 8_000),
        (Some(visit("hypixel.net", 9_000)), 10_000),
    ] {
        record(&pool, &session, visit.as_ref(), now).await.unwrap();
    }

    let stays: Vec<_> = list(&pool).await.unwrap().remove(0).servers;
    let seen: Vec<_> = stays.iter().map(|stay| (stay.server.as_str(), stay.joined_at, stay.left_at)).collect();
    assert_eq!(seen, [("hypixel.net", 2_000, 4_000), ("gommehd.net", 6_000, 8_000), ("hypixel.net", 9_000, 10_000)]);
}

#[tokio::test]
async fn a_clock_set_back_never_shortens_a_session() {
    let pool = crate::harness::test_pool().await;
    let session = session();
    record(&pool, &session, None, 9_000).await.unwrap();
    record(&pool, &session, None, 500).await.unwrap();
    assert_eq!(list(&pool).await.unwrap()[0].ended_at, 9_000);
}
