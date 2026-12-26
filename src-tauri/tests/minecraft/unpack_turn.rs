use noriskclient_launcher_v3_lib::minecraft::launch::unpack_turn::{UnpackTurn, UnpackTurns, WatchedOutput};
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::task::JoinHandle;
use tokio::time::timeout;

const STILL_WAITING: Duration = Duration::from_millis(200);
const SOON: Duration = Duration::from_secs(5);

fn next_start(turns: &Arc<UnpackTurns>, folder: &Path) -> JoinHandle<UnpackTurn> {
    let (turns, folder) = (turns.clone(), folder.to_path_buf());
    tokio::spawn(async move { turns.wait(&folder).await })
}

async fn is_waiting(start: &mut JoinHandle<UnpackTurn>) -> bool {
    timeout(STILL_WAITING, start).await.is_err()
}

async fn continues(start: JoinHandle<UnpackTurn>) {
    timeout(SOON, start).await.expect("the next start has to continue").unwrap();
}

async fn next_start_waits_for(output: &[&str]) {
    let folder = tempfile::tempdir().unwrap();
    let turns = Arc::new(UnpackTurns::default());
    let turn = turns.wait(folder.path()).await;
    let (mut game, pipe) = tokio::io::duplex(1024);
    let mut watched = WatchedOutput::new(pipe, Some(turn));
    let mut next = next_start(&turns, folder.path());

    let (last, before) = output.split_last().unwrap();
    let mut read = vec![0u8; 1024];
    for part in before {
        game.write_all(part.as_bytes()).await.unwrap();
        let length = watched.read(&mut read).await.unwrap();
        assert_eq!(&read[..length], part.as_bytes());
    }
    assert!(is_waiting(&mut next).await);

    game.write_all(last.as_bytes()).await.unwrap();
    watched.read(&mut read).await.unwrap();
    continues(next).await;
}

#[tokio::test]
async fn second_start_in_a_folder_waits_until_fabric_has_unpacked_the_mods() {
    next_start_waits_for(&[
        "[12:00:00] [main/INFO]: Loading Minecraft 1.21.11 with Fabric Loader 0.20.1\n",
        "[12:00:01] [main/INFO]: Loading 189 mods:\n",
        "[12:00:02] [main/INFO]: SpongePowered MIXIN Subsystem Version=0.8.7\n",
    ])
    .await;
}

#[tokio::test]
async fn end_of_unpacking_is_seen_when_the_line_arrives_in_pieces() {
    next_start_waits_for(&["[main/INFO]: SpongePowered MI", "XIN Subsy", "stem Version=0.8.7\n"]).await;
}

#[tokio::test]
async fn second_start_continues_when_the_first_one_stops_with_an_error_window() {
    next_start_waits_for(&["[main/INFO]: Loading 189 mods:\n", "[main/ERROR]: Incompatible mods found!\n"]).await;
    next_start_waits_for(&["Loading Minecraft\n", "[12:00:00] [ERROR] [FabricLoader/]: Uncaught exception\n"]).await;
}

#[tokio::test]
async fn second_start_continues_when_the_game_never_reports_anything() {
    let folder = tempfile::tempdir().unwrap();
    let turns = Arc::new(UnpackTurns::default());
    let turn = turns.wait(folder.path()).await;
    let mut next = next_start(&turns, folder.path());
    assert!(is_waiting(&mut next).await);

    turn.end_after(Duration::from_millis(1));
    continues(next).await;
}

#[tokio::test]
async fn second_start_continues_when_the_first_one_was_cancelled() {
    let folder = tempfile::tempdir().unwrap();
    let turns = Arc::new(UnpackTurns::default());
    let turn = turns.wait(folder.path()).await;
    let mut next = next_start(&turns, folder.path());
    assert!(is_waiting(&mut next).await);

    drop(turn);
    continues(next).await;
}

#[tokio::test]
async fn cancelled_waiting_start_does_not_block_the_one_after_it() {
    let folder = tempfile::tempdir().unwrap();
    let turns = Arc::new(UnpackTurns::default());
    let turn = turns.wait(folder.path()).await;
    let mut cancelled = next_start(&turns, folder.path());
    assert!(is_waiting(&mut cancelled).await);
    cancelled.abort();

    let next = next_start(&turns, folder.path());
    turn.end();
    continues(next).await;
}

#[tokio::test]
async fn only_the_same_folder_waits() {
    let root = tempfile::tempdir().unwrap();
    let (shared, other) = (root.path().join("shared"), root.path().join("other"));
    std::fs::create_dir(&shared).unwrap();
    std::fs::create_dir(&other).unwrap();
    let turns = Arc::new(UnpackTurns::default());
    let _turn = turns.wait(&shared).await;

    continues(next_start(&turns, &other)).await;
    assert!(is_waiting(&mut next_start(&turns, &other.join("..").join("shared"))).await);
}
