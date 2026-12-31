use noriskclient_launcher_v3_lib::utils::command_line::split_command;

#[test]
fn a_command_keeps_its_arguments() {
    assert_eq!(split_command("gamemoderun  mangohud --dlsym "), ["gamemoderun", "mangohud", "--dlsym"]);
}

#[test]
fn quotes_keep_spaces_together() {
    assert_eq!(
        split_command(r#"env "FIRST=two words" SECOND='also two' "" done"#),
        ["env", "FIRST=two words", "SECOND=also two", "", "done"]
    );
}

#[test]
fn a_quote_without_a_partner_is_a_normal_character() {
    assert_eq!(split_command(r"C:\Users\O'Neil\run.exe /c start"), [r"C:\Users\O'Neil\run.exe", "/c", "start"]);
}

#[test]
fn an_existing_file_with_spaces_needs_no_quotes() {
    let folder = tempfile::tempdir().unwrap();
    let program = folder.path().join("my wrapper");
    std::fs::write(&program, "").unwrap();
    let line = program.to_string_lossy().into_owned();

    assert_eq!(split_command(&line), [line.as_str()]);
}

#[test]
fn an_empty_line_starts_nothing() {
    assert!(split_command("").is_empty());
    assert!(split_command("   ").is_empty());
}
