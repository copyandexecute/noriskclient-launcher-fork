CREATE TABLE shared_pack_links (
    profile_id TEXT    PRIMARY KEY REFERENCES profiles (id) ON DELETE CASCADE,
    pack_id    TEXT    NOT NULL,
    account_id TEXT    NOT NULL,
    mods       TEXT    NOT NULL
);
