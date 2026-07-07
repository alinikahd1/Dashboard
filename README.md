# iPad Home Dashboard

A locally-hosted home dashboard designed for an iPad Air in landscape mode. E-ink inspired aesthetic — stark white background, deep black text, thick borders, no gradients or shadows. Displays clock, weather, news headlines, and habit tracking.

## Prerequisites

- **Node.js** v18+
- **PM2** — `npm install -g pm2`
- **OpenWeatherMap API key** — [Sign up here](https://openweathermap.org/api) (free tier, may take up to 2 hours to activate)
- **NewsAPI key** (optional) — [Sign up here](https://newsapi.org) — falls back to BBC RSS if not set

## Setup

```bash
# Clone and install
cd Dashboard
npm install

# Configure environment
cp .env.example .env
# Edit .env — add your API key(s) and city

# Start the server
node server.js
```

## Accessing the Dashboard

- **Dashboard:** `http://<host-local-ip>:3000`
- **Admin panel:** `http://<host-local-ip>:3000/admin.html`

### Finding your host machine's local IP

- **macOS:** System Settings → Wi-Fi → Details → IP Address (or run `ipconfig getifaddr en0`)
- **Windows:** Run `ipconfig` in a terminal and read the IPv4 Address under your active adapter (Wi-Fi/Ethernet)

### iPad Setup

1. Open Safari on the iPad
2. Navigate to `http://<host-ip>:3000`
3. Tap Share → Add to Home Screen
4. The `apple-mobile-web-app-capable` meta tag launches it fullscreen

## PM2 (Auto-Start on Boot)

Base setup is the same on any OS:

```bash
npm install -g pm2
pm2 start server.js --name "home-dashboard"
pm2 save           # Persist the current process list
```

Registering PM2 to auto-launch on boot/login differs by OS:

**macOS / Linux:**
```bash
pm2 startup        # Follow the printed instruction to register with your OS login
pm2 save
```

**Windows:** `pm2 startup` isn't supported natively — use the `pm2-windows-startup` package instead, which registers PM2 under `HKCU\...\Run` so it resurrects your saved process list on every login:
```bash
npm install -g pm2-windows-startup
pm2-startup install
pm2 save
```
Note this only fires on user login (not silently through the lock screen), so after a full reboot the dashboard comes back once you log in — combine with the sleep-prevention setting below to keep it running continuously day-to-day.

### Common PM2 Commands

| Command | Description |
|---|---|
| `pm2 start home-dashboard` | Start the server |
| `pm2 stop home-dashboard` | Stop the server |
| `pm2 restart home-dashboard` | Restart the server |
| `pm2 logs home-dashboard` | View server logs |
| `pm2 status` | Show all running processes |

## Sleep Prevention

To keep the server running 24/7 while plugged in:

- **macOS:** System Settings → Displays → Advanced → Enable "Prevent automatic sleeping when display is off" (only appears when plugged in)
- **Windows:** Settings → System → Power & sleep → set "Screen" and "Sleep" (on power) to "Never"

## API Key Sources

- **OpenWeatherMap:** https://openweathermap.org/api
- **NewsAPI:** https://newsapi.org
