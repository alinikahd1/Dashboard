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

- **Dashboard:** `http://<mac-local-ip>:3000`
- **Admin panel:** `http://<mac-local-ip>:3000/admin.html`

### Finding your Mac's local IP

- **System Settings → Wi-Fi → Details → IP Address**
- Or run: `ipconfig getifaddr en0`

### iPad Setup

1. Open Safari on the iPad
2. Navigate to `http://<mac-ip>:3000`
3. Tap Share → Add to Home Screen
4. The `apple-mobile-web-app-capable` meta tag launches it fullscreen

## PM2 (Auto-Start on Boot)

```bash
npm install -g pm2
pm2 start server.js --name "home-dashboard"
pm2 startup        # Follow the printed instruction to register with macOS login
pm2 save           # Persist the current process list
```

### Common PM2 Commands

| Command | Description |
|---|---|
| `pm2 start home-dashboard` | Start the server |
| `pm2 stop home-dashboard` | Stop the server |
| `pm2 restart home-dashboard` | Restart the server |
| `pm2 logs home-dashboard` | View server logs |
| `pm2 status` | Show all running processes |

## macOS Sleep Prevention

To keep the server running 24/7:

**System Settings → Displays → Advanced** → Enable "Prevent automatic sleeping when display is off"

(This option only appears when the Mac is plugged in.)

## API Key Sources

- **OpenWeatherMap:** https://openweathermap.org/api
- **NewsAPI:** https://newsapi.org
