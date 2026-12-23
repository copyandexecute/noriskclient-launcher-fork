use noriskclient_launcher_v3_lib::shared_packs::links::{self, SharedPackLink};
use noriskclient_launcher_v3_lib::shared_packs::model::*;
use noriskclient_launcher_v3_lib::state::db;
use noriskclient_launcher_v3_lib::state::profile_state::{Mod, ModSource};
use uuid::Uuid;

const MC: &str = "1.21.11";

fn shared(project: &str, version: &str) -> SharedMod {
    serde_json::from_value(serde_json::json!({
        "platform": "modrinth",
        "projectId": project,
        "versionId": version,
        "fileName": format!("{project}.jar"),
        "downloadUrl": format!("https://cdn.modrinth.com/data/{project}/{version}.jar"),
        "gameVersions": [MC],
        "loaders": ["fabric"],
        "enabled": true,
    }))
    .unwrap()
}

fn off(entry: SharedMod) -> SharedMod {
    SharedMod { enabled: false, ..entry }
}

fn versions(mods: &[SharedMod]) -> Vec<(&str, &str, bool)> {
    mods.iter().map(|m| (m.project_id.as_str(), m.version_id.as_str(), m.enabled)).collect()
}

fn installed(mods: &[SharedMod]) -> Vec<Mod> {
    mods.iter().map(|entry| entry.to_mod(Uuid::new_v4(), MC)).collect()
}

#[test]
fn a_new_mod_of_a_friend_arrives_and_an_own_one_stays() {
    let base = [shared("sodium", "1")];
    let local = [shared("sodium", "1"), shared("iris", "1")];
    let remote = [shared("sodium", "1"), shared("lithium", "1")];
    assert_eq!(versions(&merge(&base, &local, &remote)), [("sodium", "1", true), ("lithium", "1", true), ("iris", "1", true)]);
}

#[test]
fn removing_a_mod_reaches_the_other_side_in_both_directions() {
    let base = [shared("sodium", "1"), shared("iris", "1")];
    let without = [shared("sodium", "1")];
    assert_eq!(versions(&merge(&base, &without, &base)), [("sodium", "1", true)]);
    assert_eq!(versions(&merge(&base, &base, &without)), [("sodium", "1", true)]);
}

#[test]
fn updating_and_switching_off_are_changes_too() {
    let base = [shared("sodium", "1"), shared("iris", "1")];
    let local = [shared("sodium", "2"), shared("iris", "1")];
    let remote = [shared("sodium", "1"), off(shared("iris", "1"))];
    assert_eq!(versions(&merge(&base, &local, &remote)), [("sodium", "2", true), ("iris", "1", false)]);
}

#[test]
fn when_both_changed_the_same_mod_the_shared_list_wins() {
    let base = [shared("sodium", "1")];
    assert_eq!(versions(&merge(&base, &[shared("sodium", "2")], &[shared("sodium", "3")])), [("sodium", "3", true)]);
    assert_eq!(versions(&merge(&base, &[], &[shared("sodium", "3")])), [("sodium", "3", true)]);
    assert!(merge(&base, &[shared("sodium", "2")], &[]).is_empty());
}

#[test]
fn a_profile_that_is_up_to_date_is_left_alone() {
    let mods = [shared("sodium", "1"), off(shared("iris", "1"))];
    assert_eq!(changes_for(&installed(&mods), &mods, MC).count(), 0);
}

#[test]
fn a_profile_gets_exactly_the_shared_mods_and_keeps_its_own_files() {
    let mut mods = installed(&[shared("sodium", "1"), shared("iris", "1"), shared("old", "1")]);
    let mut own = shared("own", "1").to_mod(Uuid::new_v4(), MC);
    own.source = ModSource::Local { file_name: "own.jar".into() };
    mods.push(own);

    let changes = changes_for(&mods, &[shared("sodium", "2"), off(shared("iris", "1")), shared("new", "1")], MC);

    assert_eq!(changes.removed, [mods[2].id]);
    let changed: Vec<_> = changes.changed.iter().map(|m| (m.id, SharedMod::from_mod(m).unwrap())).collect();
    assert_eq!(changed.len(), 3);
    assert_eq!((changed[0].0, changed[0].1.version_id.as_str()), (mods[0].id, "2"));
    assert_eq!((changed[1].0, changed[1].1.enabled), (mods[1].id, false));
    assert_eq!(changed[2].1.project_id, "new");
}

#[test]
fn only_mods_with_a_project_are_shared() {
    let mut mods = installed(&[shared("sodium", "1")]);
    mods.push(Mod { source: ModSource::Local { file_name: "own.jar".into() }, ..mods[0].clone() });
    assert_eq!(versions(&shared_mods(&mods)), [("sodium", "1", true)]);
}

#[tokio::test]
async fn a_link_belongs_to_one_account() {
    let pool = db::open_in_memory().await.unwrap();
    let (profile_id, account) = (Uuid::new_v4(), Uuid::new_v4());
    sqlx::query("PRAGMA foreign_keys = OFF").execute(&pool).await.unwrap();
    let link = SharedPackLink { profile_id, pack_id: "p".into(), mods: vec![shared("sodium", "1")] };

    links::save(&pool, account, &link).await.unwrap();

    assert!(links::list(&pool, Uuid::new_v4()).await.unwrap().is_empty());
    let stored = links::list(&pool, account).await.unwrap();
    assert_eq!((stored[0].profile_id, versions(&stored[0].mods)), (profile_id, vec![("sodium", "1", true)]));
    links::remove(&pool, profile_id).await.unwrap();
    assert!(links::list(&pool, account).await.unwrap().is_empty());
}
