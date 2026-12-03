/**
 * Ordered migrations. Entry N brings the database to `PRAGMA user_version = N + 1`.
 * Never edit a migration once pushed: add a new one at the end.
 */
export const MIGRATIONS: readonly string[] = [
  // 1: initial tables
  `
  CREATE TABLE IF NOT EXISTS logs (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp TEXT    NOT NULL,
    level     TEXT    NOT NULL,
    component TEXT    NOT NULL,
    message   TEXT    NOT NULL,
    context   TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_logs_timestamp ON logs (timestamp);

  CREATE TABLE IF NOT EXISTS progress (
    player_id         TEXT PRIMARY KEY,
    current_era       TEXT NOT NULL,
    components_earned TEXT NOT NULL,
    ai_enabled        INTEGER NOT NULL,
    updated_at        TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS scores (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id     TEXT    NOT NULL,
    era           TEXT    NOT NULL,
    score         INTEGER NOT NULL,
    bricks_broken INTEGER NOT NULL,
    duration_ms   INTEGER NOT NULL,
    created_at    TEXT    NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_scores_era ON scores (era, score DESC);
  `,
  // 2: correlation ids and issue grouping
  `
  ALTER TABLE logs ADD COLUMN fingerprint TEXT;
  ALTER TABLE logs ADD COLUMN request_id  TEXT;
  ALTER TABLE logs ADD COLUMN session_id  TEXT;
  CREATE INDEX idx_logs_fingerprint ON logs (fingerprint, timestamp);
  CREATE INDEX idx_logs_session     ON logs (session_id, timestamp);
  CREATE INDEX idx_logs_request     ON logs (request_id);

  CREATE TABLE issues (
    fingerprint TEXT PRIMARY KEY,
    component   TEXT    NOT NULL,
    level       TEXT    NOT NULL,
    title       TEXT    NOT NULL,
    first_seen  TEXT    NOT NULL,
    last_seen   TEXT    NOT NULL,
    count       INTEGER NOT NULL,
    status      TEXT    NOT NULL DEFAULT 'open',
    regressed   INTEGER NOT NULL DEFAULT 0,
    note        TEXT,
    resolved_at TEXT
  );
  CREATE INDEX idx_issues_last_seen ON issues (last_seen);
  `,
  // 3: the anti-cheat referee. Runs and their move trace replace the first progress and score tables
  // (their era and component ids no longer matched the frontend's).
  `
  DROP TABLE IF EXISTS progress;
  DROP TABLE IF EXISTS scores;

  CREATE TABLE players (
    player_id   TEXT PRIMARY KEY,
    era_index   INTEGER NOT NULL,
    discovered  TEXT    NOT NULL,
    components  TEXT    NOT NULL,
    ai_enabled  INTEGER NOT NULL,
    wins        TEXT    NOT NULL,
    verified    INTEGER NOT NULL,
    first_seen  TEXT    NOT NULL,
    last_seen   TEXT    NOT NULL,
    finished_at TEXT
  );
  CREATE INDEX idx_players_last_seen ON players (last_seen);

  CREATE TABLE moves (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id  TEXT NOT NULL,
    at         TEXT NOT NULL,
    kind       TEXT NOT NULL,
    era        TEXT NOT NULL,
    subject    TEXT,
    verdict    TEXT NOT NULL,
    findings   TEXT,
    request_id TEXT,
    session_id TEXT
  );
  CREATE INDEX idx_moves_player  ON moves (player_id, id);
  CREATE INDEX idx_moves_verdict ON moves (verdict, at);

  CREATE TABLE scores (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id   TEXT    NOT NULL,
    era         TEXT    NOT NULL,
    game        TEXT    NOT NULL,
    score       INTEGER NOT NULL,
    won         INTEGER NOT NULL,
    duration_ms INTEGER,
    verdict     TEXT    NOT NULL,
    created_at  TEXT    NOT NULL
  );
  CREATE INDEX idx_scores_era ON scores (era, verdict, score DESC);
  `,
];
