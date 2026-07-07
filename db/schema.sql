-- Habit definitions
CREATE TABLE IF NOT EXISTS habits (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  name                  TEXT NOT NULL,
  type                  TEXT NOT NULL CHECK(type IN ('days_since', 'streak')),
  target_frequency_days INTEGER,
  created_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Immutable event log — append-only, never delete
CREATE TABLE IF NOT EXISTS habit_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  habit_id   INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK(event_type IN ('reset', 'increment')),
  logged_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Reminders tied to days of the week
CREATE TABLE IF NOT EXISTS reminders (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  text      TEXT NOT NULL,
  days      TEXT NOT NULL DEFAULT 'mon,tue,wed,thu,fri,sat,sun',  -- comma-separated day codes
  active    INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Derived cache for streak habits, rebuilt from habit_events if needed
CREATE TABLE IF NOT EXISTS streak_state (
  habit_id         INTEGER PRIMARY KEY REFERENCES habits(id) ON DELETE CASCADE,
  current_streak   INTEGER NOT NULL DEFAULT 0,
  last_logged_date TEXT
);

-- Budget trackers: exactly two fixed rows (shared, spring), seeded below.
CREATE TABLE IF NOT EXISTS budget_trackers (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  key            TEXT NOT NULL UNIQUE CHECK(key IN ('shared', 'spring')),
  label          TEXT NOT NULL,
  monthly_budget REAL NOT NULL DEFAULT 0,
  reset_day      INTEGER NOT NULL DEFAULT 1 CHECK(reset_day BETWEEN 1 AND 28),
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO budget_trackers (key, label, monthly_budget, reset_day) VALUES ('shared', 'Shared', 500, 1);
INSERT OR IGNORE INTO budget_trackers (key, label, monthly_budget, reset_day) VALUES ('spring', 'Spring', 200, 1);

-- Budget expenses: permanent, mutable line items (edit/delete allowed) —
-- unlike habit_events, this is not an append-only immutable log.
CREATE TABLE IF NOT EXISTS budget_expenses (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  tracker_id INTEGER NOT NULL REFERENCES budget_trackers(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  amount     REAL NOT NULL CHECK(amount > 0),
  logged_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_budget_expenses_tracker ON budget_expenses(tracker_id, logged_at DESC);
