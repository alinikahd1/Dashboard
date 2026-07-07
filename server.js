require('dotenv').config();
const express = require('express');
const path = require('path');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cron = require('node-cron');
const { resetBrokenStreaks } = require('./db/db');

const app = express();
const PORT = process.env.PORT || 3000;

// Security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:"],
      connectSrc: ["'self'", "https://fonts.googleapis.com", "https://fonts.gstatic.com"],
      upgradeInsecureRequests: null,
    }
  }
}));

// Rate limiting on API routes
app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
}));

// Parse JSON request bodies (with size limit)
app.use(express.json({ limit: '16kb' }));

// Serve static files from /public (no caching during development)
app.use(express.static(path.join(__dirname, 'public'), {
  dotfiles: 'deny',
  etag: false,
  lastModified: false,
  setHeaders: (res) => {
    res.set('Cache-Control', 'no-store');
  }
}));

// Disable caching on all API responses
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
});

// API routes
app.use('/api', require('./routes/api'));

// Midnight cron job: reset broken streaks
// Runs at 00:00 every day in the server's local timezone
cron.schedule('0 0 * * *', () => {
  console.log('[cron] Running midnight streak reset...');
  try {
    resetBrokenStreaks();
    console.log('[cron] Streak reset complete.');
  } catch (err) {
    console.error('[cron] Streak reset failed:', err.message);
  }
});

// Bind to 0.0.0.0 so iPad can reach it over the local network
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Dashboard server running at http://0.0.0.0:${PORT}`);
});
