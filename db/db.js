const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

// Open (or create) the SQLite database file
const db = new Database(path.join(__dirname, '..', 'dashboard.db'));

// Enable WAL mode for better concurrent read performance
db.pragma('journal_mode = WAL');
// Enable foreign key enforcement
db.pragma('foreign_keys = ON');

// Run schema on startup to ensure tables exist
const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
db.exec(schema);

// ── Habit CRUD ──────────────────────────────────────────────

function getAllHabits() {
  return db.prepare('SELECT * FROM habits ORDER BY created_at ASC').all();
}

function getHabitById(id) {
  return db.prepare('SELECT * FROM habits WHERE id = ?').get(id);
}

function createHabit({ name, type, target_frequency_days }) {
  const info = db.prepare(
    'INSERT INTO habits (name, type, target_frequency_days) VALUES (?, ?, ?)'
  ).run(name, type, target_frequency_days || null);

  // If streak type, initialize streak_state row
  if (type === 'streak') {
    db.prepare(
      'INSERT INTO streak_state (habit_id, current_streak, last_logged_date) VALUES (?, 0, NULL)'
    ).run(info.lastInsertRowid);
  }

  return getHabitById(info.lastInsertRowid);
}

function updateHabit(id, { name, type, target_frequency_days }) {
  db.prepare(
    'UPDATE habits SET name = ?, type = ?, target_frequency_days = ? WHERE id = ?'
  ).run(name, type, target_frequency_days || null, id);
  return getHabitById(id);
}

function deleteHabit(id) {
  // CASCADE will remove habit_events and streak_state
  db.prepare('DELETE FROM habits WHERE id = ?').run(id);
}

// ── Event Logging ───────────────────────────────────────────

function logEvent(habitId, eventType) {
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO habit_events (habit_id, event_type, logged_at) VALUES (?, ?, ?)'
  ).run(habitId, eventType, now);
  return now;
}

// ── Streak State ────────────────────────────────────────────

function getStreakState(habitId) {
  return db.prepare('SELECT * FROM streak_state WHERE habit_id = ?').get(habitId);
}

function upsertStreakState(habitId, currentStreak, lastLoggedDate) {
  db.prepare(`
    INSERT INTO streak_state (habit_id, current_streak, last_logged_date)
    VALUES (?, ?, ?)
    ON CONFLICT(habit_id) DO UPDATE SET
      current_streak = excluded.current_streak,
      last_logged_date = excluded.last_logged_date
  `).run(habitId, currentStreak, lastLoggedDate);
}

// ── Last Reset for days_since habits ────────────────────────

function getLastReset(habitId) {
  return db.prepare(
    "SELECT logged_at FROM habit_events WHERE habit_id = ? AND event_type = 'reset' ORDER BY logged_at DESC LIMIT 1"
  ).get(habitId);
}

// ── Computed State (used by GET /api/habits) ────────────────

function getHabitsWithState() {
  const habits = getAllHabits();
  return habits.map(h => {
    if (h.type === 'days_since') {
      const lastReset = getLastReset(h.id);
      return {
        ...h,
        last_reset: lastReset ? lastReset.logged_at : h.created_at
      };
    } else {
      // streak
      const state = getStreakState(h.id) || { current_streak: 0, last_logged_date: null };
      return {
        ...h,
        current_streak: state.current_streak,
        last_logged_date: state.last_logged_date
      };
    }
  });
}

// ── Export ───────────────────────────────────────────────────

function exportEvents() {
  return db.prepare(`
    SELECT h.name AS habit_name, e.event_type, e.logged_at
    FROM habit_events e
    JOIN habits h ON h.id = e.habit_id
    ORDER BY e.logged_at ASC
  `).all();
}

// ── Midnight Reset (streak breaks) ─────────────────────────

function resetBrokenStreaks() {
  const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const streakHabits = db.prepare("SELECT id FROM habits WHERE type = 'streak'").all();

  for (const { id } of streakHabits) {
    const state = getStreakState(id);
    if (!state || state.last_logged_date !== today) {
      upsertStreakState(id, 0, state ? state.last_logged_date : null);
    }
  }
}

// ── Reminders ───────────────────────────────────────────────

function getAllReminders() {
  return db.prepare('SELECT * FROM reminders ORDER BY created_at ASC').all();
}

function getRemindersForDay(dayCode) {
  // dayCode: 'mon', 'tue', etc.
  const all = db.prepare("SELECT * FROM reminders WHERE active = 1 ORDER BY created_at ASC").all();
  return all.filter(r => r.days.split(',').includes(dayCode));
}

function createReminder({ text, days }) {
  const info = db.prepare('INSERT INTO reminders (text, days) VALUES (?, ?)').run(text, days);
  return db.prepare('SELECT * FROM reminders WHERE id = ?').get(info.lastInsertRowid);
}

function updateReminder(id, { text, days, active }) {
  db.prepare('UPDATE reminders SET text = ?, days = ?, active = ? WHERE id = ?').run(text, days, active, id);
  return db.prepare('SELECT * FROM reminders WHERE id = ?').get(id);
}

function deleteReminder(id) {
  db.prepare('DELETE FROM reminders WHERE id = ?').run(id);
}

// ── Budget Trackers ─────────────────────────────────────────

function daysInMonth(year, monthIndex) {
  // monthIndex is 0-based; day 0 of next month = last day of this month (UTC)
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

// logged_at is stored as UTC (via datetime('now')), so the period boundary
// must also be computed in UTC for the string comparison to be valid.
function computePeriodStart(resetDay, now = new Date()) {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();

  let periodYear = y, periodMonth = m;
  if (d < resetDay) {
    periodMonth = m - 1;
    if (periodMonth < 0) { periodMonth = 11; periodYear = y - 1; }
  }
  const clampedDay = Math.min(resetDay, daysInMonth(periodYear, periodMonth));
  const start = new Date(Date.UTC(periodYear, periodMonth, clampedDay, 0, 0, 0));
  const pad = n => String(n).padStart(2, '0');
  return `${start.getUTCFullYear()}-${pad(start.getUTCMonth() + 1)}-${pad(start.getUTCDate())} 00:00:00`;
}

function getAllTrackers() {
  return db.prepare('SELECT * FROM budget_trackers ORDER BY id ASC').all();
}

function getTrackerById(id) {
  return db.prepare('SELECT * FROM budget_trackers WHERE id = ?').get(id);
}

function updateTrackerSettings(id, { monthly_budget, reset_day }) {
  db.prepare(
    'UPDATE budget_trackers SET monthly_budget = ?, reset_day = ? WHERE id = ?'
  ).run(monthly_budget, reset_day, id);
  return getTrackerById(id);
}

function createExpense(trackerId, { title, amount }) {
  const info = db.prepare(
    'INSERT INTO budget_expenses (tracker_id, title, amount) VALUES (?, ?, ?)'
  ).run(trackerId, title, amount);
  return db.prepare('SELECT * FROM budget_expenses WHERE id = ?').get(info.lastInsertRowid);
}

function getExpenseById(id) {
  return db.prepare('SELECT * FROM budget_expenses WHERE id = ?').get(id);
}

function updateExpense(id, { title, amount }) {
  db.prepare(
    "UPDATE budget_expenses SET title = ?, amount = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(title, amount, id);
  return getExpenseById(id);
}

function deleteExpense(id) {
  db.prepare('DELETE FROM budget_expenses WHERE id = ?').run(id);
}

function getAllExpensesForTracker(trackerId) {
  return db.prepare(
    'SELECT * FROM budget_expenses WHERE tracker_id = ? ORDER BY logged_at DESC, id DESC'
  ).all(trackerId);
}

function getRecentExpensesForTracker(trackerId, limit = 3) {
  return db.prepare(
    'SELECT * FROM budget_expenses WHERE tracker_id = ? ORDER BY id DESC LIMIT ?'
  ).all(trackerId, limit);
}

function getTrackerState(tracker) {
  const periodStart = computePeriodStart(tracker.reset_day);
  const row = db.prepare(
    'SELECT COALESCE(SUM(amount), 0) AS spent FROM budget_expenses WHERE tracker_id = ? AND logged_at >= ?'
  ).get(tracker.id, periodStart);
  const spent = row.spent;
  return {
    ...tracker,
    period_start: periodStart,
    spent,
    remaining: tracker.monthly_budget - spent,
    recent: getRecentExpensesForTracker(tracker.id, 3)
  };
}

function getAllTrackersWithState() {
  return getAllTrackers().map(getTrackerState);
}

function exportBudgetExpenses() {
  return db.prepare(`
    SELECT t.label AS tracker_name, e.title, e.amount, e.logged_at
    FROM budget_expenses e
    JOIN budget_trackers t ON t.id = e.tracker_id
    ORDER BY e.logged_at ASC
  `).all();
}

module.exports = {
  db,
  getAllHabits,
  getHabitById,
  createHabit,
  updateHabit,
  deleteHabit,
  logEvent,
  getStreakState,
  upsertStreakState,
  getLastReset,
  getHabitsWithState,
  exportEvents,
  resetBrokenStreaks,
  getAllReminders,
  getRemindersForDay,
  createReminder,
  updateReminder,
  deleteReminder,
  getAllTrackers,
  getTrackerById,
  updateTrackerSettings,
  createExpense,
  getExpenseById,
  updateExpense,
  deleteExpense,
  getAllExpensesForTracker,
  getAllTrackersWithState,
  exportBudgetExpenses
};
