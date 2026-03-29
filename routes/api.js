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
  deleteReminder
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
    res.status(500).json({ error: err.message });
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
    res.status(500).json({ error: err.message });
  }
});

// ── Habits CRUD ─────────────────────────────────────────────

// GET all habits with computed state
router.get('/habits', (req, res) => {
  try {
    res.json(getHabitsWithState());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST create a new habit
router.post('/habits', (req, res) => {
  const { name, type, target_frequency_days } = req.body;
  if (!name || !type) return res.status(400).json({ error: 'name and type are required' });
  if (!['days_since', 'streak'].includes(type)) {
    return res.status(400).json({ error: 'type must be days_since or streak' });
  }
  try {
    const habit = createHabit({ name, type, target_frequency_days });
    res.status(201).json(habit);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT update a habit
router.put('/habits/:id', (req, res) => {
  const { name, type, target_frequency_days } = req.body;
  const existing = getHabitById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Habit not found' });
  try {
    const habit = updateHabit(req.params.id, {
      name: name || existing.name,
      type: type || existing.type,
      target_frequency_days: target_frequency_days !== undefined ? target_frequency_days : existing.target_frequency_days
    });
    res.json(habit);
  } catch (err) {
    res.status(500).json({ error: err.message });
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
    res.status(500).json({ error: err.message });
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
    res.status(500).json({ error: err.message });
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
      // Insert a backdated reset event
      const { db } = require('../db/db');
      db.prepare(
        'INSERT INTO habit_events (habit_id, event_type, logged_at) VALUES (?, ?, ?)'
      ).run(habit.id, 'reset', last_reset);
      res.json({ success: true });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET export events as CSV
router.get('/habits/export', (req, res) => {
  try {
    const rows = exportEvents();
    let csv = 'habit_name,event_type,logged_at\n';
    for (const r of rows) {
      csv += `"${r.habit_name}","${r.event_type}","${r.logged_at}"\n`;
    }
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="habit_events.csv"');
    res.send(csv);
  } catch (err) {
    res.status(500).json({ error: err.message });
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
    res.status(500).json({ error: err.message });
  }
});

// POST create reminder
router.post('/reminders', (req, res) => {
  const { text, days } = req.body;
  if (!text) return res.status(400).json({ error: 'text is required' });
  try {
    const reminder = createReminder({
      text,
      days: days || 'mon,tue,wed,thu,fri,sat,sun'
    });
    res.status(201).json(reminder);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT update reminder
router.put('/reminders/:id', (req, res) => {
  const { text, days, active } = req.body;
  try {
    const reminder = updateReminder(req.params.id, {
      text,
      days: days || 'mon,tue,wed,thu,fri,sat,sun',
      active: active !== undefined ? active : 1
    });
    if (!reminder) return res.status(404).json({ error: 'Reminder not found' });
    res.json(reminder);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE reminder
router.delete('/reminders/:id', (req, res) => {
  try {
    deleteReminder(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
