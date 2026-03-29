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
