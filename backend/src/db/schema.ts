/**
 * Ordered migrations. Entry N brings the database to `PRAGMA user_version = N + 1`.
 * Never edit a migration once merged: add a new one at the end.
 */
export const MIGRATIONS: readonly string[] = [
  // 1: the structured log (défi D), with the ids that join a browser error to the backend's
  `
  CREATE TABLE IF NOT EXISTS logs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp   TEXT    NOT NULL,
    level       TEXT    NOT NULL,
    component   TEXT    NOT NULL,
    message     TEXT    NOT NULL,
    context     TEXT,
    fingerprint TEXT,
    request_id  TEXT,
    session_id  TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_logs_timestamp   ON logs (timestamp);
  CREATE INDEX IF NOT EXISTS idx_logs_fingerprint ON logs (fingerprint, timestamp);
  CREATE INDEX IF NOT EXISTS idx_logs_session     ON logs (session_id, timestamp);
  CREATE INDEX IF NOT EXISTS idx_logs_request     ON logs (request_id);
  `,
];
