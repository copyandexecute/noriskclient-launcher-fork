CREATE TABLE play_sessions (
    id         TEXT    PRIMARY KEY NOT NULL,
    started_at INTEGER NOT NULL,
    seconds    INTEGER NOT NULL
);

CREATE INDEX idx_play_sessions_started_at ON play_sessions (started_at);

CREATE TABLE play_session_servers (
    session_id TEXT    NOT NULL REFERENCES play_sessions (id) ON DELETE CASCADE,
    server     TEXT    NOT NULL,
    seconds    INTEGER NOT NULL,

    PRIMARY KEY (session_id, server)
);
