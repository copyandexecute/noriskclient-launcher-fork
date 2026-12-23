use noriskclient_launcher_v3_lib::utils::desktop_notifications::escape_markup;

#[test]
fn a_chat_message_cannot_bring_its_own_markup() {
    assert_eq!(escape_markup("<a href='x'>Tom & Jerry</a>"), "&lt;a href='x'&gt;Tom &amp; Jerry&lt;/a&gt;");
    assert_eq!(escape_markup("Mod installed"), "Mod installed");
}
