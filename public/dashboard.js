// ── Clock (updates every second) ────────────────────────────

function updateClock() {
  const now = new Date();
  let hr = now.getHours();
  const ampm = hr >= 12 ? 'PM' : 'AM';
  hr = hr % 12 || 12;
  const m = String(now.getMinutes()).padStart(2, '0');
  document.getElementById('clock-time').textContent = hr + ':' + m;
  document.getElementById('clock-ampm').textContent = ampm;

  const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const months = ['January','February','March','April','May','June',
                   'July','August','September','October','November','December'];
  const dateStr = days[now.getDay()] + ', ' + months[now.getMonth()] + ' ' + now.getDate();
  document.getElementById('clock-date').textContent = dateStr;
}

setInterval(updateClock, 1000);
updateClock();

// ── Weather SVG Icons ───────────────────────────────────────

const weatherIcons = {
  Clear: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="14" fill="none" stroke="#0a0a0a" stroke-width="3"/><g stroke="#0a0a0a" stroke-width="3" stroke-linecap="round"><line x1="32" y1="4" x2="32" y2="12"/><line x1="32" y1="52" x2="32" y2="60"/><line x1="4" y1="32" x2="12" y2="32"/><line x1="52" y1="32" x2="60" y2="32"/><line x1="12.2" y1="12.2" x2="17.9" y2="17.9"/><line x1="46.1" y1="46.1" x2="51.8" y2="51.8"/><line x1="12.2" y1="51.8" x2="17.9" y2="46.1"/><line x1="46.1" y1="17.9" x2="51.8" y2="12.2"/></g></svg>',
  Clouds: '<svg viewBox="0 0 64 64"><path d="M20 44c-5.5 0-10-4.5-10-10 0-4.7 3.2-8.6 7.5-9.7C18.8 18.5 23.8 14 30 14c5.3 0 9.8 3.3 11.6 8h.4c5.5 0 10 4.5 10 10s-4.5 10-10 10H20z" fill="none" stroke="#0a0a0a" stroke-width="3"/></svg>',
  Rain: '<svg viewBox="0 0 64 64"><path d="M18 36c-4.4 0-8-3.6-8-8 0-3.7 2.6-6.9 6-7.7C17 15.4 21.4 12 27 12c4.2 0 7.9 2.6 9.3 6.4h.7c4.4 0 8 3.6 8 8s-3.6 8-8 8H18z" fill="none" stroke="#0a0a0a" stroke-width="3"/><line x1="22" y1="42" x2="20" y2="50" stroke="#0a0a0a" stroke-width="2.5" stroke-linecap="round"/><line x1="32" y1="42" x2="30" y2="50" stroke="#0a0a0a" stroke-width="2.5" stroke-linecap="round"/><line x1="27" y1="48" x2="25" y2="56" stroke="#0a0a0a" stroke-width="2.5" stroke-linecap="round"/></svg>',
  Drizzle: '<svg viewBox="0 0 64 64"><path d="M18 36c-4.4 0-8-3.6-8-8 0-3.7 2.6-6.9 6-7.7C17 15.4 21.4 12 27 12c4.2 0 7.9 2.6 9.3 6.4h.7c4.4 0 8 3.6 8 8s-3.6 8-8 8H18z" fill="none" stroke="#0a0a0a" stroke-width="3"/><line x1="22" y1="42" x2="21" y2="47" stroke="#0a0a0a" stroke-width="2" stroke-linecap="round"/><line x1="32" y1="42" x2="31" y2="47" stroke="#0a0a0a" stroke-width="2" stroke-linecap="round"/></svg>',
  Thunderstorm: '<svg viewBox="0 0 64 64"><path d="M18 34c-4.4 0-8-3.6-8-8 0-3.7 2.6-6.9 6-7.7C17 13.4 21.4 10 27 10c4.2 0 7.9 2.6 9.3 6.4h.7c4.4 0 8 3.6 8 8s-3.6 8-8 8H18z" fill="none" stroke="#0a0a0a" stroke-width="3"/><polyline points="30,38 26,48 32,48 28,58" fill="none" stroke="#0a0a0a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  Snow: '<svg viewBox="0 0 64 64"><path d="M18 36c-4.4 0-8-3.6-8-8 0-3.7 2.6-6.9 6-7.7C17 15.4 21.4 12 27 12c4.2 0 7.9 2.6 9.3 6.4h.7c4.4 0 8 3.6 8 8s-3.6 8-8 8H18z" fill="none" stroke="#0a0a0a" stroke-width="3"/><circle cx="20" cy="46" r="2" fill="#0a0a0a"/><circle cx="30" cy="44" r="2" fill="#0a0a0a"/><circle cx="25" cy="52" r="2" fill="#0a0a0a"/><circle cx="35" cy="50" r="2" fill="#0a0a0a"/></svg>',
  Mist: '<svg viewBox="0 0 64 64"><g stroke="#0a0a0a" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="24" x2="52" y2="24"/><line x1="8" y1="32" x2="48" y2="32"/><line x1="14" y1="40" x2="54" y2="40"/><line x1="10" y1="48" x2="44" y2="48"/></g></svg>'
};

// Map OWM condition names to our icon keys
function getWeatherIcon(main) {
  if (weatherIcons[main]) return weatherIcons[main];
  // Fallbacks
  if (['Fog','Haze','Smoke','Dust','Sand','Ash','Squall','Tornado'].includes(main)) return weatherIcons.Mist;
  return weatherIcons.Clouds;
}

// ── Weather ─────────────────────────────────────────────────

async function fetchWeather() {
  try {
    const res = await fetch('/api/weather');
    const data = await res.json();
    if (data.main) {
      document.getElementById('weather-temp').textContent = Math.round(data.main.temp) + '°';
      const condition = data.weather?.[0]?.main || 'Clouds';
      document.getElementById('weather-desc').textContent = data.weather?.[0]?.description || '';
      document.getElementById('weather-icon').innerHTML = getWeatherIcon(condition);
    }
  } catch (e) {
    console.error('Weather fetch failed:', e);
  }
}

fetchWeather();
setInterval(fetchWeather, 10 * 60 * 1000);

// ── News ────────────────────────────────────────────────────

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return mins + 'm ago';
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return hrs + 'h ago';
  return Math.floor(hrs / 24) + 'd ago';
}

async function fetchNews() {
  try {
    const res = await fetch('/api/news');
    const data = await res.json();
    const container = document.getElementById('news-list');
    if (!data.articles || data.articles.length === 0) {
      container.textContent = 'No headlines available.';
      return;
    }
    container.innerHTML = data.articles.slice(0, 3).map(a =>
      '<div class="news-item">' +
        '<div class="news-headline">' + escapeHtml(a.title) + '</div>' +
        '<div class="news-meta">' + escapeHtml(a.source || '') + (a.publishedAt ? ' · ' + timeAgo(a.publishedAt) : '') + '</div>' +
      '</div>'
    ).join('');
  } catch (e) {
    console.error('News fetch failed:', e);
  }
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

fetchNews();
setInterval(fetchNews, 15 * 60 * 1000);

// ── Habits ──────────────────────────────────────────────────

let habitsData = [];

function computeElapsed(isoTimestamp) {
  // Server stores UTC without 'Z' suffix — append it so JS parses as UTC
  const ts = isoTimestamp.endsWith('Z') ? isoTimestamp : isoTimestamp + 'Z';
  const diff = Math.max(0, Date.now() - new Date(ts).getTime());
  const totalMins = Math.floor(diff / 60000);
  const totalHours = Math.floor(diff / 3600000);
  const days = Math.floor(totalHours / 24);

  if (totalMins < 60) {
    return { value: totalMins, unit: totalMins === 1 ? 'min' : 'mins' };
  }
  if (totalHours < 24) {
    return { value: totalHours, unit: totalHours === 1 ? 'hour' : 'hours' };
  }
  return { value: days, unit: days === 1 ? 'day' : 'days' };
}

function renderHabits() {
  const container = document.getElementById('habits-list');
  const daysSince = habitsData.filter(h => h.type === 'days_since');
  const streaks = habitsData.filter(h => h.type === 'streak');
  const today = new Date().toISOString().slice(0, 10);

  let html = '';

  if (daysSince.length > 0) {
    html += '<div class="habit-group-title">Days Since</div>';
    for (const h of daysSince) {
      const elapsed = computeElapsed(h.last_reset);
      const ts = h.last_reset.endsWith('Z') ? h.last_reset : h.last_reset + 'Z';
      const elapsedDays = (Date.now() - new Date(ts).getTime()) / 86400000;
      const overdue = h.target_frequency_days != null && elapsedDays > h.target_frequency_days;
      html += '<div class="habit-card' + (overdue ? ' overdue' : '') + '" data-id="' + h.id + '">' +
        '<span class="habit-name">' + escapeHtml(h.name) + '</span>' +
        '<span class="habit-value">' + elapsed.value + '<span class="habit-unit"> ' + elapsed.unit + '</span></span>' +
        '</div>';
    }
  }

  if (streaks.length > 0) {
    html += '<div class="habit-group-title">Streaks</div>';
    for (const h of streaks) {
      const loggedToday = h.last_logged_date === today;
      html += '<div class="habit-card" data-id="' + h.id + '">' +
        '<span class="habit-name">' + escapeHtml(h.name) + '</span>' +
        '<span class="habit-value">' + (h.current_streak || 0) + '<span class="habit-unit"> days</span>' +
        (loggedToday ? '<span class="habit-logged-today"></span>' : '') +
        '</span></div>';
    }
  }

  if (!html) {
    html = '<div style="opacity:0.4;font-size:13px">No habits configured. Use the admin panel to add habits.</div>';
  }

  container.innerHTML = html;
}

async function fetchHabits() {
  try {
    const res = await fetch('/api/habits');
    habitsData = await res.json();
    renderHabits();
  } catch (e) {
    console.error('Habits fetch failed:', e);
  }
}

fetchHabits();
setInterval(fetchHabits, 60 * 1000); // re-fetch every minute to update counters

// ── Tap & Hold (600ms) ──────────────────────────────────────

let holdTimer = null;
let activeHabitId = null;

const modal = document.getElementById('modal');
const modalText = document.getElementById('modal-text');
const toast = document.getElementById('toast');

document.getElementById('habits-list').addEventListener('pointerdown', (e) => {
  const card = e.target.closest('.habit-card');
  if (!card) return;
  activeHabitId = parseInt(card.dataset.id);
  holdTimer = setTimeout(() => {
    const habit = habitsData.find(h => h.id === activeHabitId);
    if (!habit) return;
    modalText.textContent = 'Log ' + habit.name + '?';
    modal.classList.add('active');
  }, 600);
});

document.getElementById('habits-list').addEventListener('pointerup', () => clearTimeout(holdTimer));
document.getElementById('habits-list').addEventListener('pointercancel', () => clearTimeout(holdTimer));
document.getElementById('habits-list').addEventListener('pointerleave', () => clearTimeout(holdTimer));

document.getElementById('modal-cancel').addEventListener('click', () => {
  modal.classList.remove('active');
  activeHabitId = null;
});

document.getElementById('modal-confirm').addEventListener('click', async () => {
  modal.classList.remove('active');
  if (!activeHabitId) return;

  try {
    const res = await fetch('/api/habits/' + activeHabitId + '/log', { method: 'POST' });
    const data = await res.json();

    if (res.status === 409) {
      showToast('Already logged today');
    } else if (data.success) {
      showToast('Logged');
      fetchHabits();
    }
  } catch (e) {
    showToast('Error');
  }
  activeHabitId = null;
});

function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('visible');
  setTimeout(() => toast.classList.remove('visible'), 2000);
}

// ── Budget Trackers ─────────────────────────────────────────

let budgetData = [];

function formatMoney(n) {
  const sign = n < 0 ? '-' : '';
  return sign + '$' + Math.abs(n).toFixed(0);
}

function formatMoneyPrecise(n) {
  return '$' + n.toFixed(2);
}

function renderBudgetPanel(tracker) {
  const key = tracker.key;
  document.getElementById('budget-remaining-' + key).textContent = formatMoney(tracker.remaining);
  document.getElementById('budget-total-' + key).textContent = 'of ' + formatMoney(tracker.monthly_budget);

  const recentContainer = document.getElementById('budget-recent-' + key);
  if (!tracker.recent || tracker.recent.length === 0) {
    recentContainer.innerHTML = '<div class="budget-recent-empty">No expenses yet</div>';
    return;
  }
  recentContainer.innerHTML = tracker.recent.map(e =>
    '<div class="budget-recent-item">' +
      '<span class="budget-recent-title">' + escapeHtml(e.title) + '</span>' +
      '<span class="budget-recent-price">' + formatMoneyPrecise(e.amount) + '</span>' +
    '</div>'
  ).join('');
}

function renderBudget() {
  budgetData.forEach(renderBudgetPanel);
}

async function fetchBudget() {
  try {
    const res = await fetch('/api/budget/trackers');
    budgetData = await res.json();
    renderBudget();
  } catch (e) {
    console.error('Budget fetch failed:', e);
  }
}

fetchBudget();
setInterval(fetchBudget, 60 * 1000);

// ── Add Expense Modal ────────────────────────────────────────

const expenseModal = document.getElementById('expense-modal');
const expenseModalTitle = document.getElementById('expense-modal-title');
const expenseForm = document.getElementById('expense-form');
const expenseTitleInput = document.getElementById('expense-title');
const expenseAmountInput = document.getElementById('expense-amount');
let activeTrackerKey = null;

document.querySelectorAll('.budget-add-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    activeTrackerKey = btn.dataset.trackerKey;
    const tracker = budgetData.find(t => t.key === activeTrackerKey);
    expenseModalTitle.textContent = 'Add Expense — ' + (tracker ? tracker.label : '');
    expenseForm.reset();
    expenseModal.classList.add('active');
    expenseTitleInput.focus();
  });
});

document.getElementById('expense-modal-cancel').addEventListener('click', () => {
  expenseModal.classList.remove('active');
  activeTrackerKey = null;
});

expenseForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!activeTrackerKey) return;
  const tracker = budgetData.find(t => t.key === activeTrackerKey);
  if (!tracker) return;

  const title = expenseTitleInput.value.trim();
  const amount = parseFloat(expenseAmountInput.value);
  if (!title || !amount || amount <= 0) return;

  try {
    const res = await fetch('/api/budget/trackers/' + tracker.id + '/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, amount })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || 'Error adding expense');
      return;
    }
    expenseModal.classList.remove('active');
    activeTrackerKey = null;
    showToast('Expense added');
    fetchBudget();
  } catch (e) {
    showToast('Error adding expense');
  }
});
