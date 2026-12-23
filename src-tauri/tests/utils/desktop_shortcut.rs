use noriskclient_launcher_v3_lib::utils::desktop_shortcut::free_path;
use uuid::Uuid;

#[test]
fn a_second_profile_with_the_same_name_gets_its_own_shortcut() {
    let extension = if cfg!(windows) { "lnk" } else { "desktop" };
    let desktop = tempfile::tempdir().unwrap();
    let (first, second) = (Uuid::new_v4(), Uuid::new_v4());
    let path = free_path(desktop.path(), "My/Pack", first).unwrap();
    std::fs::write(&path, format!("launch --profile {first}")).unwrap();

    assert_eq!(path, desktop.path().join(format!("MyPack.{extension}")));
    assert_eq!(free_path(desktop.path(), "My/Pack", first).unwrap(), path);
    assert_eq!(
        free_path(desktop.path(), "My/Pack", second).unwrap(),
        desktop.path().join(format!("MyPack (2).{extension}"))
    );
}

#[cfg(target_os = "linux")]
#[test]
fn names_and_paths_cannot_break_out_of_their_line() {
    use noriskclient_launcher_v3_lib::utils::desktop_shortcut::desktop_entry;
    use std::path::Path;

    let entry = desktop_entry(
        Path::new("/opt/100% \"No$Risk\"/launcher"),
        Uuid::nil(),
        "Pack\nExec=evil",
        Path::new("/data/icon.png"),
    );

    assert!(entry.contains("Name=Pack\\nExec=evil\n"));
    assert!(entry.contains(
        "Exec=\"/opt/100%% \\\\\"No\\\\$Risk\\\\\"/launcher\" launch --profile 00000000-0000-0000-0000-000000000000\n"
    ));
}
