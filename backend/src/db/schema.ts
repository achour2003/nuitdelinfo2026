/** Idempotent schema, applied on every start. */
export const SCHEMA = `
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
`;
