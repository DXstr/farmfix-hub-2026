-- FarmFix Hub database schema (SQLite)
-- All timestamps are stored as ISO-8601 UTC strings ending in "Z" (e.g. 2026-12-18T09:30:00.000Z).
-- Storing a single unambiguous format is the fix for the "Overdue too early" diagnosis case
-- (see docs/diagnosis-overdue-too-early.md).

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT    NOT NULL UNIQUE,
  display_name  TEXT    NOT NULL,
  role          TEXT    NOT NULL CHECK (role IN ('requester', 'technician', 'manager')),
  password_hash TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS requests (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  location         TEXT    NOT NULL,
  asset_type       TEXT    NOT NULL CHECK (asset_type IN ('irrigation_pump','valve','soil_sensor','weather_sensor','gateway','machinery','other')),
  crop             TEXT    NOT NULL,
  growth_stage     TEXT    NOT NULL CHECK (growth_stage IN ('seedling','vegetative','flowering','harvest')),
  urgency          TEXT    NOT NULL CHECK (urgency IN ('low','medium','high')),
  description      TEXT    NOT NULL,
  priority_score   INTEGER NOT NULL CHECK (priority_score BETWEEN 3 AND 9),
  priority_level   TEXT    NOT NULL CHECK (priority_level IN ('critical','high','normal','low')),
  status           TEXT    NOT NULL DEFAULT 'new' CHECK (status IN ('new','assigned','in_progress','resolved','closed')),
  requester_id     INTEGER NOT NULL REFERENCES users(id),
  assignee_id      INTEGER REFERENCES users(id),
  resolution_note  TEXT,
  created_at       TEXT    NOT NULL,
  updated_at       TEXT    NOT NULL,
  deadline_at      TEXT    NOT NULL,
  resolved_at      TEXT
);

CREATE INDEX IF NOT EXISTS idx_requests_status   ON requests(status);
CREATE INDEX IF NOT EXISTS idx_requests_assignee ON requests(assignee_id);
CREATE INDEX IF NOT EXISTS idx_requests_requester ON requests(requester_id);

CREATE TABLE IF NOT EXISTS status_history (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id  INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status   TEXT    NOT NULL,
  changed_by  INTEGER NOT NULL REFERENCES users(id),
  note        TEXT,
  changed_at  TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT    PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TEXT    NOT NULL
);
