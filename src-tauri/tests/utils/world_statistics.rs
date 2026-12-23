use std::path::Path;

use noriskclient_launcher_v3_lib::utils::world_statistics::read_world;

const ME: &str = "11111111-1111-1111-1111-111111111111";
const FRIEND: &str = "22222222-2222-2222-2222-222222222222";

fn write(world: &Path, folder: &str, player: &str, content: &str) {
    let dir = world.join(folder);
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join(format!("{player}.json")), content).unwrap();
}

fn modern(jumps: i64) -> String {
    format!(
        r#"{{"stats":{{"minecraft:mined":{{"minecraft:stone":7}},"minecraft:custom":{{"minecraft:jump":{jumps},"minecraft:deaths":2,"minecraft:mob_kills":3}}}},"DataVersion":4671}}"#
    )
}

#[test]
fn statistics_of_current_versions_are_read() {
    let world = tempfile::tempdir().unwrap();
    write(world.path(), "stats", ME, &modern(5));
    let stats = read_world(world.path(), &[ME.into()]).unwrap();
    assert_eq!((stats.jumps, stats.deaths, stats.mob_kills), (5, 2, 3));
    assert_eq!(stats.mined["minecraft:stone"], 7);
}

#[test]
fn statistics_before_1_13_are_read() {
    let world = tempfile::tempdir().unwrap();
    let content = r#"{"stat.jump":4,"stat.deaths":1,"stat.mobKills":6,"stat.mineBlock.minecraft.stone":9,"achievement.exploreAllBiomes":{"value":0,"progress":["Plains"]}}"#;
    write(world.path(), "stats", ME, content);
    let stats = read_world(world.path(), &[]).unwrap();
    assert_eq!((stats.jumps, stats.deaths, stats.mob_kills), (4, 1, 6));
    assert_eq!(stats.mined["minecraft:stone"], 9);
}

#[test]
fn the_new_folder_of_26_1_wins_over_the_old_one() {
    let world = tempfile::tempdir().unwrap();
    write(world.path(), "stats", ME, &modern(1));
    write(world.path(), "players/stats", ME, &modern(8));
    assert_eq!(read_world(world.path(), &[ME.into()]).unwrap().jumps, 8);
}

#[test]
fn guests_of_a_shared_world_do_not_count() {
    let world = tempfile::tempdir().unwrap();
    write(world.path(), "stats", ME, &modern(5));
    write(world.path(), "stats", FRIEND, &modern(100));
    assert_eq!(read_world(world.path(), &[ME.into()]).unwrap().jumps, 5);
}

#[test]
fn a_broken_file_counts_nothing_and_a_new_world_has_no_statistics() {
    let world = tempfile::tempdir().unwrap();
    assert_eq!(read_world(world.path(), &[ME.into()]), None);
    write(world.path(), "stats", ME, "{\"stats\":");
    assert_eq!(read_world(world.path(), &[ME.into()]).unwrap().jumps, 0);
}
