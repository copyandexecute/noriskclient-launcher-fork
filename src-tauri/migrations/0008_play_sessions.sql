CREATE TABLE play_sessions (
    id                TEXT    PRIMARY KEY,
    profile_id        TEXT    NOT NULL,
    profile_name      TEXT,
    minecraft_version TEXT,
    started_at        INTEGER NOT NULL,
    ended_at          INTEGER NOT NULL
);

CREATE TABLE play_server_stays (
    session_id TEXT    NOT NULL REFERENCES play_sessions (id) ON DELETE CASCADE,
    server     TEXT    NOT NULL,
    joined_at  INTEGER NOT NULL,
    left_at    INTEGER NOT NULL,

    PRIMARY KEY (session_id, joined_at)
);
