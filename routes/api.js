const express = require('express');
const router = express.Router();
const fetch = require('node-fetch');
const {
  getHabitsWithState,
  getHabitById,
  createHabit,
  updateHabit,
  deleteHabit,
  logEvent,
  getStreakState,
  upsertStreakState,
  getLastReset,
  exportEvents,
  getAllReminders,
  getRemindersForDay,
  createReminder,
  updateReminder,
  deleteReminder,
  getAllTrackersWithState,
  getTrackerById,
  updateTrackerSettings,
  createExpense,
  getExpenseById,
  updateExpense,
  deleteExpense,
  getAllExpensesForTracker,
  exportBudgetExpenses
} = require('../db/db');

// ── Weather cache ───────────────────────────────────────────
let weatherCache = { data: null, fetchedAt: 0 };
const WEATHER_TTL = 10 * 60 * 1000; // 10 minutes

router.get('/weather', async (req, res) => {
  const now = Date.now();
  if (weatherCache.data && now - weatherCache.fetchedAt < WEATHER_TTL) {
    return res.json(weatherCache.data);
  }

  const key = process.env.OPENWEATHER_API_KEY;
  const city = process.env.OPENWEATHER_CITY || 'Austin';
  const units = process.env.OPENWEATHER_UNITS || 'imperial';

  if (!key) return res.status(500).json({ error: 'Missing OPENWEATHER_API_KEY' });

  try {
    const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&units=${units}&appid=${key}`;
    const resp = await fetch(url);
    const json = await resp.json();
    if (!resp.ok) return res.status(resp.status).json(json);

    weatherCache = { data: json, fetchedAt: now };
    res.json(json);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── News cache ──────────────────────────────────────────────
let newsCache = { data: null, fetchedAt: 0 };
const NEWS_TTL = 15 * 60 * 1000; // 15 minutes

router.get('/news', async (req, res) => {
  const now = Date.now();
  if (newsCache.data && now - newsCache.fetchedAt < NEWS_TTL) {
    return res.json(newsCache.data);
  }

  const key = process.env.NEWS_API_KEY;

  // If no NewsAPI key, fall back to BBC RSS feed
  if (!key) {
    try {
      const resp = await fetch('https://feeds.bbci.co.uk/news/rss.xml');
      const xml = await resp.text();
      // Simple regex extraction from RSS XML
      const items = [];
      const itemRegex = /<item>([\s\S]*?)<\/item>/g;
      let match;
      while ((match = itemRegex.exec(xml)) !== null && items.length < 5) {
        const block = match[1];
        const title = (block.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>/) || block.match(/<title>(.*?)<\/title>/) || [])[1];
        const pubDate = (block.match(/<pubDate>(.*?)<\/pubDate>/) || [])[1];
        if (title) {
          items.push({ title, source: 'BBC News', publishedAt: pubDate || null });
        }
      }
      newsCache = { data: { articles: items }, fetchedAt: now };
      return res.json(newsCache.data);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  try {
    const url = `https://newsapi.org/v2/top-headlines?country=us&pageSize=5&apiKey=${key}`;
    const resp = await fetch(url);
    const json = await resp.json();
    if (!resp.ok) return res.status(resp.status).json(json);

    const articles = (json.articles || []).map(a => ({
      title: a.title,
      source: a.source?.name || 'Unknown',
      publishedAt: a.publishedAt
    }));

    newsCache = { data: { articles }, fetchedAt: now };
    res.json(newsCache.data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Habits CRUD ─────────────────────────────────────────────

// GET all habits with computed state
router.get('/habits', (req, res) => {
  try {
    res.json(getHabitsWithState());
  } catch (err) {
    console.error('Get habits error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST create a new habit
router.post('/habits', (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const type = typeof req.body.type === 'string' ? req.body.type.trim() : '';
  const target_frequency_days = req.body.target_frequency_days;
  if (!name || name.length > 255) return res.status(400).json({ error: 'name must be 1-255 characters' });
  if (!['days_since', 'streak'].includes(type)) {
    return res.status(400).json({ error: 'type must be days_since or streak' });
  }
  if (target_frequency_days != null && (!Number.isInteger(target_frequency_days) || target_frequency_days < 0 || target_frequency_days > 365)) {
    return res.status(400).json({ error: 'target_frequency_days must be an integer 0-365' });
  }
  try {
    const habit = createHabit({ name, type, target_frequency_days });
    res.status(201).json(habit);
  } catch (err) {
    console.error('Create habit error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT update a habit
router.put('/habits/:id', (req, res) => {
  const existing = getHabitById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Habit not found' });
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const type = typeof req.body.type === 'string' ? req.body.type.trim() : '';
  const target_frequency_days = req.body.target_frequency_days;
  if (name && name.length > 255) return res.status(400).json({ error: 'name must be 1-255 characters' });
  if (type && !['days_since', 'streak'].includes(type)) {
    return res.status(400).json({ error: 'type must be days_since or streak' });
  }
  if (target_frequency_days != null && (!Number.isInteger(target_frequency_days) || target_frequency_days < 0 || target_frequency_days > 365)) {
    return res.status(400).json({ error: 'target_frequency_days must be an integer 0-365' });
  }
  try {
    const habit = updateHabit(req.params.id, {
      name: name || existing.name,
      type: type || existing.type,
      target_frequency_days: target_frequency_days !== undefined ? target_frequency_days : existing.target_frequency_days
    });
    res.json(habit);
  } catch (err) {
    console.error('Update habit error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE a habit
router.delete('/habits/:id', (req, res) => {
  const existing = getHabitById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Habit not found' });
  try {
    deleteHabit(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error('Delete habit error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST log an event (reset or increment)
router.post('/habits/:id/log', (req, res) => {
  const habit = getHabitById(req.params.id);
  if (!habit) return res.status(404).json({ error: 'Habit not found' });

  try {
    if (habit.type === 'days_since') {
      // Reset: log a reset event, the "last_reset" is computed from habit_events
      logEvent(habit.id, 'reset');
      res.json({ success: true, message: 'Counter reset' });

    } else {
      // Streak: check if already logged today
      const today = new Date().toISOString().slice(0, 10);
      const state = getStreakState(habit.id);

      if (state && state.last_logged_date === today) {
        return res.status(409).json({ success: false, message: 'Already logged today' });
      }

      const newStreak = (state ? state.current_streak : 0) + 1;
      logEvent(habit.id, 'increment');
      upsertStreakState(habit.id, newStreak, today);
      res.json({ success: true, current_streak: newStreak });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT manual override
router.put('/habits/:id/override', (req, res) => {
  const habit = getHabitById(req.params.id);
  if (!habit) return res.status(404).json({ error: 'Habit not found' });

  try {
    if (habit.type === 'streak') {
      const { current_streak, last_logged_date } = req.body;
      if (current_streak === undefined) return res.status(400).json({ error: 'current_streak required' });
      upsertStreakState(habit.id, current_streak, last_logged_date || null);
      res.json({ success: true });
    } else {
      // days_since: insert a reset event with a custom timestamp
      const { last_reset } = req.body;
      if (!last_reset) return res.status(400).json({ error: 'last_reset timestamp required' });
      if (typeof last_reset !== 'string' || !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2})?/.test(last_reset)) {
        return res.status(400).json({ error: 'last_reset must be a valid ISO timestamp' });
      }
      if (new Date(last_reset) > new Date()) {
        return res.status(400).json({ error: 'last_reset cannot be in the future' });
      }
      // Replace all reset events with the override date
      const { db } = require('../db/db');
      db.prepare(
        "DELETE FROM habit_events WHERE habit_id = ? AND event_type = 'reset'"
      ).run(habit.id);
      db.prepare(
        'INSERT INTO habit_events (habit_id, event_type, logged_at) VALUES (?, ?, ?)'
      ).run(habit.id, 'reset', last_reset);
      res.json({ success: true });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET export events as CSV
function escapeCSV(str) {
  if (str == null) return '""';
  str = String(str);
  // Neutralize formula injection by prefixing with a single quote
  if (/^[=+\-@\t\r]/.test(str)) str = "'" + str;
  return '"' + str.replace(/"/g, '""') + '"';
}

router.get('/habits/export', (req, res) => {
  try {
    const rows = exportEvents();
    let csv = 'habit_name,event_type,logged_at\n';
    for (const r of rows) {
      csv += `${escapeCSV(r.habit_name)},${escapeCSV(r.event_type)},${escapeCSV(r.logged_at)}\n`;
    }
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="habit_events.csv"');
    res.send(csv);
  } catch (err) {
    console.error('Export error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Reminders ───────────────────────────────────────────────

// GET reminders for today (or all if ?all=true)
router.get('/reminders', (req, res) => {
  try {
    if (req.query.all === 'true') {
      return res.json(getAllReminders());
    }
    const dayCodes = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    const today = dayCodes[new Date().getDay()];
    res.json(getRemindersForDay(today));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST create reminder
const VALID_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

function validateDays(input) {
  if (!input) return 'mon,tue,wed,thu,fri,sat,sun';
  const arr = String(input).split(',').map(d => d.trim().toLowerCase());
  if (!arr.every(d => VALID_DAYS.includes(d))) return null;
  return arr.join(',');
}

router.post('/reminders', (req, res) => {
  const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 500) return res.status(400).json({ error: 'text must be 1-500 characters' });
  const days = validateDays(req.body.days);
  if (!days) return res.status(400).json({ error: 'Invalid day codes' });
  try {
    const reminder = createReminder({ text, days });
    res.status(201).json(reminder);
  } catch (err) {
    console.error('Create reminder error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT update reminder
router.put('/reminders/:id', (req, res) => {
  const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 500) return res.status(400).json({ error: 'text must be 1-500 characters' });
  const days = validateDays(req.body.days);
  if (!days) return res.status(400).json({ error: 'Invalid day codes' });
  const active = req.body.active !== undefined ? (req.body.active ? 1 : 0) : 1;
  try {
    const reminder = updateReminder(req.params.id, { text, days, active });
    if (!reminder) return res.status(404).json({ error: 'Reminder not found' });
    res.json(reminder);
  } catch (err) {
    console.error('Update reminder error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE reminder
router.delete('/reminders/:id', (req, res) => {
  try {
    deleteReminder(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Budget Trackers ─────────────────────────────────────────

function validateExpenseFields(body) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title || title.length > 255) return { error: 'title must be 1-255 characters' };
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
    return { error: 'amount must be a positive number' };
  }
  return { title, amount };
}

// GET both trackers with computed state (remaining, spent, recent expenses)
router.get('/budget/trackers', (req, res) => {
  try {
    res.json(getAllTrackersWithState());
  } catch (err) {
    console.error('Get budget trackers error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET full expense history for a tracker (admin)
router.get('/budget/trackers/:id/expenses', (req, res) => {
  const tracker = getTrackerById(req.params.id);
  if (!tracker) return res.status(404).json({ error: 'Tracker not found' });
  try {
    res.json(getAllExpensesForTracker(req.params.id));
  } catch (err) {
    console.error('Get budget expenses error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT update tracker settings (monthly budget + reset day)
router.put('/budget/trackers/:id', (req, res) => {
  const tracker = getTrackerById(req.params.id);
  if (!tracker) return res.status(404).json({ error: 'Tracker not found' });

  const monthly_budget = Number(req.body.monthly_budget);
  if (!Number.isFinite(monthly_budget) || monthly_budget <= 0 || monthly_budget > 100000) {
    return res.status(400).json({ error: 'monthly_budget must be a positive number' });
  }
  const reset_day = Number(req.body.reset_day);
  if (!Number.isInteger(reset_day) || reset_day < 1 || reset_day > 28) {
    return res.status(400).json({ error: 'reset_day must be an integer 1-28' });
  }

  try {
    res.json(updateTrackerSettings(req.params.id, { monthly_budget, reset_day }));
  } catch (err) {
    console.error('Update tracker error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST add an expense to a tracker (used by both dashboard '+' popup and admin)
router.post('/budget/trackers/:id/expenses', (req, res) => {
  const tracker = getTrackerById(req.params.id);
  if (!tracker) return res.status(404).json({ error: 'Tracker not found' });

  const fields = validateExpenseFields(req.body);
  if (fields.error) return res.status(400).json({ error: fields.error });

  try {
    const expense = createExpense(req.params.id, fields);
    res.status(201).json(expense);
  } catch (err) {
    console.error('Create expense error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT edit an expense line item
router.put('/budget/expenses/:id', (req, res) => {
  const existing = getExpenseById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Expense not found' });

  const fields = validateExpenseFields(req.body);
  if (fields.error) return res.status(400).json({ error: fields.error });

  try {
    res.json(updateExpense(req.params.id, fields));
  } catch (err) {
    console.error('Update expense error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE an expense line item
router.delete('/budget/expenses/:id', (req, res) => {
  const existing = getExpenseById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Expense not found' });
  try {
    deleteExpense(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error('Delete expense error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET export all budget expenses as CSV
router.get('/budget/export', (req, res) => {
  try {
    const rows = exportBudgetExpenses();
    let csv = 'tracker_name,title,amount,logged_at\n';
    for (const r of rows) {
      csv += `${escapeCSV(r.tracker_name)},${escapeCSV(r.title)},${escapeCSV(r.amount)},${escapeCSV(r.logged_at)}\n`;
    }
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="budget_expenses.csv"');
    res.send(csv);
  } catch (err) {
    console.error('Budget export error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
