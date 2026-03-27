# CLAUDE.md — iPad Home Dashboard

## Project Overview

Build a locally-hosted home dashboard for a personal apartment. The server runs on a Mac via Node.js + Express and is accessed by an iPad Air 5th Gen in landscape mode over home WiFi. The iPad is a passive display — minimal interaction, always on, always plugged in.

The aesthetic is **e-ink inspired**: stark white background, deep black text and borders, thick lines, no gradients, no drop shadows, no color except where functionally necessary. It should feel like a physical instrument panel, not a web app.

---

## Tech Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js |
| Server | Express |
| Database | SQLite via `better-sqlite3` |
| Frontend | Vanilla HTML, CSS, JS — no frameworks |
| Process manager | PM2 (auto-start on login) |
| Weather | OpenWeatherMap API (free tier) |
| News | NewsAPI.org (free tier) |
| Config | dotenv |
| Version control | Git (user connects their own GitHub remote) |

---

## Project Structure

```
/project-root
  /public
    index.html         ← main dashboard (iPad display)
    admin.html         ← admin panel (config page)
    style.css          ← shared base styles
    dashboard.js       ← dashboard logic + interactions
    admin.js           ← admin panel logic
  /db
    schema.sql         ← SQLite table definitions
    db.js              ← db connection + helper functions
  /routes
    api.js             ← all REST API route handlers
  server.js            ← Express entry point
  .env                 ← API keys (gitignored)
  .env.example         ← safe template to commit
  .gitignore
  README.md
  CLAUDE.md            ← this file
```

---

## Database Schema

### `habits`
```sql
CREATE TABLE habits (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  name                 TEXT NOT NULL,
  type                 TEXT NOT NULL CHECK(type IN ('days_since', 'streak')),
  target_frequency_days INTEGER,        -- optional, e.g. 7 = "should do weekly"
  created_at           TEXT NOT NULL DEFAULT (datetime('now'))
);
```

### `habit_events`
```sql
CREATE TABLE habit_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  habit_id   INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK(event_type IN ('reset', 'increment')),
  logged_at  TEXT NOT NULL DEFAULT (datetime('now'))  -- ISO 8601 local timestamp
);
```

### `streak_state`
```sql
CREATE TABLE streak_state (
  habit_id         INTEGER PRIMARY KEY REFERENCES habits(id) ON DELETE CASCADE,
  current_streak   INTEGER NOT NULL DEFAULT 0,
  last_logged_date TEXT    -- YYYY-MM-DD format, local date
);
```

**Design principle:** `habit_events` is the immutable source of truth. `streak_state` is a derived cache updated on every interaction and audited nightly by a background job. This allows full historical reconstruction: every tap, reset, and timestamp is permanently stored.

---

## API Endpoints

```
GET    /api/habits              → all habits with current computed state
POST   /api/habits              → create a new habit
PUT    /api/habits/:id          → edit habit (name, type, frequency)
DELETE /api/habits/:id          → delete habit + cascade events
POST   /api/habits/:id/log      → log an event (reset or increment)
PUT    /api/habits/:id/override → manually set streak count or last_reset date
GET    /api/habits/export       → download all habit_events as CSV
GET    /api/weather             → proxied + cached OpenWeatherMap response
GET    /api/news                → proxied + cached NewsAPI response
```

Weather and news responses should be cached server-side (in memory) and only re-fetched after their respective TTLs to avoid hitting API rate limits.

---

## Main Dashboard (`/`)

### Target display
- **Device:** iPad Air 5th Gen
- **Orientation:** Landscape
- **Logical resolution:** 1180 × 820px
- **Mode:** Always-on display, plugged in, Safari in fullscreen (use `apple-mobile-web-app-capable` meta tag)

### Design language
- Background: `#ffffff`
- Text and borders: `#0a0a0a`
- Font: a monospaced or slab-serif typeface that reads as utilitarian and precise — not decorative
- Border weight: 2–3px solid black for section dividers
- No box shadows, no border-radius, no gradients
- Section titles in small caps or uppercase with letter-spacing
- Numbers should be large and dominant

### Layout (agent's discretion — make it feel intentional)
Design a clean grid-based layout that clearly separates the four content zones:
1. **Clock & Date** — time in HH:MM format, large; full date below (e.g. Thursday, March 26)
2. **Weather** — current temperature in °F + a simple inline SVG icon for conditions (sun, cloud, rain, snow, thunderstorm, mist). No animated icons.
3. **News** — 1 to 3 headlines, source and time attribution below each. No images.
4. **Habits** — two clearly labeled groups:
   - *DAYS SINCE* — each card shows habit name + live count (e.g. "14 days" or "6 hours" if under 48h)
   - *STREAK* — each card shows habit name + current streak count (e.g. "12 days") + a small indicator if the habit has been logged today

### Refresh intervals
| Data | Interval |
|---|---|
| Clock | Every 1 second |
| Habit counters | Every 1 minute |
| Weather | Every 10 minutes |
| News | Every 15 minutes |

### Tap & Hold interaction
- Threshold: 600ms press
- On trigger: show a minimal confirmation modal centered on screen
  - Text: `"Log [Habit Name]?"`
  - Two buttons: `Confirm` and `Cancel`
  - Style: matches e-ink aesthetic, no animation
- On confirm:
  - `days_since` habit → reset `last_logged` to now, write `{ event_type: 'reset', logged_at: now }` to `habit_events`, re-render card
  - `streak` habit → if not already logged today, increment `current_streak` by 1 and update `last_logged_date`, write `{ event_type: 'increment', logged_at: now }` to `habit_events`, re-render card. If already logged today, show a brief "Already logged today" message and dismiss.
- No other interactive elements on the main dashboard

---

## Admin Page (`/admin`)

Functional, clean, no need for visual polish — this is a configuration interface accessed from a phone or browser, not the iPad.

### Features
- **Habit list** — all current habits with name, type, frequency, and current state
- **Add habit** — form: name (text), type (select: days_since / streak), target frequency in days (optional number)
- **Edit habit** — inline or modal: rename, change type, change frequency
- **Delete habit** — with a confirmation step before deletion
- **Manual override** — form to directly set:
  - For `streak` habits: current streak count + last logged date
  - For `days_since` habits: last reset timestamp
- **Export CSV** — button to download all `habit_events` joined with habit names, columns: `habit_name, event_type, logged_at`

---

## Streak Break Logic

A background job runs once per day at **midnight local time** using `node-cron` (cron expression: `0 0 * * *`).

For every habit with `type = 'streak'`:
- If `last_logged_date` in `streak_state` is not today's date (or is null), set `current_streak = 0`
- Do **not** write a `habit_events` entry — streak breaks are silent state resets, not logged events

---

## PM2 Auto-Start Setup

After building the server, set it up to survive reboots automatically:

```bash
npm install -g pm2
pm2 start server.js --name "home-dashboard"
pm2 startup        # follow the printed instruction to register with macOS login
pm2 save           # persist current process list
```

Document these steps in the README. The server should come back online automatically after any reboot or Mac wake, without any manual action.

---

## Environment Variables

`.env` file (gitignored):
```
OPENWEATHER_API_KEY=
OPENWEATHER_CITY=Austin
OPENWEATHER_UNITS=imperial
NEWS_API_KEY=
PORT=3000
```

`.env.example` (committed to Git):
```
OPENWEATHER_API_KEY=your_key_here
OPENWEATHER_CITY=your_city_here
OPENWEATHER_UNITS=imperial
NEWS_API_KEY=your_key_here
PORT=3000
```

---

## Git Milestones

Initialize a git repo at project start. Commit at each of these milestones:

1. `init: project scaffold, schema, and env setup`
2. `feat: all API routes working with SQLite`
3. `feat: main dashboard UI complete`
4. `feat: admin panel complete`
5. `feat: streak midnight reset job working`
6. `feat: pm2 startup configured`

Use `.gitignore` to exclude: `node_modules/`, `.env`, `*.db`

Do **not** push to GitHub — the user will add the remote and push manually.

---

## README Requirements

The README must include:

- **What this is** — one paragraph description
- **Prerequisites** — Node.js version, PM2, API key signup links
- **Setup steps** — clone, install deps, create `.env`, init DB, start with PM2
- **How to access** — dashboard at `http://<mac-local-ip>:3000`, admin at `http://<mac-local-ip>:3000/admin`
- **Finding your Mac's local IP** — `System Settings → Wi-Fi → Details`
- **PM2 commands** — start, stop, restart, logs
- **API key sources:**
  - OpenWeatherMap: https://openweathermap.org/api
  - NewsAPI: https://newsapi.org
- **macOS sleep prevention** — note to enable "Prevent automatic sleeping when display is off" in System Settings → Displays → Advanced (only appears when plugged in)

---

## Additional Notes

- All data is local — no cloud sync, no authentication required
- The iPad accesses the server via the Mac's local IP address over home WiFi
- The server must bind to `0.0.0.0` (not just `localhost`) so the iPad can reach it
- Safari on iPad should be set to open the dashboard URL and use "Add to Home Screen" with the `apple-mobile-web-app-capable` meta tag so it launches fullscreen
- Keep all dependencies minimal — avoid unnecessary packages
- Write clear inline comments throughout, especially in `db.js`, `api.js`, and the midnight cron job
- The habit event log is permanent and append-only — never delete from `habit_events`
