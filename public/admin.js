let habits = [];

// ── Fetch & Render ──────────────────────────────────────────

async function loadHabits() {
  const res = await fetch('/api/habits');
  habits = await res.json();
  renderTable();
  renderOverrideSelect();
}

function renderTable() {
  const tbody = document.getElementById('habit-tbody');
  if (habits.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="opacity:0.5">No habits yet</td></tr>';
    return;
  }
  tbody.innerHTML = habits.map(h => {
    let state = '';
    if (h.type === 'days_since') {
      const hrs = Math.floor((Date.now() - new Date(h.last_reset).getTime()) / 3600000);
      state = hrs < 48 ? hrs + ' hours' : Math.floor(hrs / 24) + ' days';
    } else {
      state = (h.current_streak || 0) + ' day streak';
      if (h.last_logged_date) state += ' (last: ' + h.last_logged_date + ')';
    }
    return '<tr>' +
      '<td>' + esc(h.name) + '</td>' +
      '<td>' + h.type + '</td>' +
      '<td>' + (h.target_frequency_days || '—') + '</td>' +
      '<td>' + state + '</td>' +
      '<td>' +
        '<button class="admin-btn" data-edit="' + h.id + '">Edit</button> ' +
        '<button class="admin-btn danger" data-delete="' + h.id + '">Delete</button>' +
      '</td></tr>';
  }).join('');
}

function renderOverrideSelect() {
  const sel = document.getElementById('override-habit');
  sel.innerHTML = habits.map(h =>
    '<option value="' + h.id + '" data-type="' + h.type + '">' + esc(h.name) + ' (' + h.type + ')</option>'
  ).join('');
  updateOverrideFields();
}

// Show/hide override fields based on selected habit type
function updateOverrideFields() {
  const sel = document.getElementById('override-habit');
  const opt = sel.options[sel.selectedIndex];
  if (!opt) return;
  const type = opt.dataset.type;
  document.getElementById('override-streak-label').style.display = type === 'streak' ? '' : 'none';
  document.getElementById('override-date-label').querySelector('span')?.remove();
}

document.getElementById('override-habit').addEventListener('change', updateOverrideFields);

function esc(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

// ── Add Habit ───────────────────────────────────────────────

document.getElementById('add-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('add-name').value.trim();
  const type = document.getElementById('add-type').value;
  const freq = document.getElementById('add-freq').value;

  if (!name) return;

  await fetch('/api/habits', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, type, target_frequency_days: freq ? parseInt(freq) : null })
  });

  document.getElementById('add-name').value = '';
  document.getElementById('add-freq').value = '';
  loadHabits();
});

// ── Edit Habit ──────────────────────────────────────────────

async function editHabit(id) {
  const h = habits.find(x => x.id === id);
  if (!h) return;

  const freq = prompt('Alert after how many days? (leave blank to disable):', h.target_frequency_days || '');
  if (freq === null) return;

  await fetch('/api/habits/' + id, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: h.name,
      type: h.type,
      target_frequency_days: freq ? parseInt(freq) : null
    })
  });

  loadHabits();
}

// ── Delete Habit ────────────────────────────────────────────

async function deleteHabit(id) {
  const h = habits.find(x => x.id === id);
  if (!h) return;
  if (!confirm('Delete "' + h.name + '"? This cannot be undone.')) return;

  await fetch('/api/habits/' + id, { method: 'DELETE' });
  loadHabits();
}

// ── Manual Override ─────────────────────────────────────────

document.getElementById('override-btn').addEventListener('click', async (e) => {
  const sel = document.getElementById('override-habit');
  const opt = sel.options[sel.selectedIndex];
  if (!opt) return;

  const id = opt.value;
  const type = opt.dataset.type;

  let body = {};
  if (type === 'streak') {
    body.current_streak = parseInt(document.getElementById('override-streak').value) || 0;
    const dt = document.getElementById('override-date').value;
    body.last_logged_date = dt ? dt.slice(0, 10) : null;
  } else {
    const dt = document.getElementById('override-date').value;
    if (!dt) { alert('Please set a date'); return; }
    body.last_reset = new Date(dt).toISOString();
  }

  var res = await fetch('/api/habits/' + id + '/override', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    var err = await res.json().catch(function() { return {}; });
    alert('Override failed: ' + (err.error || res.status));
    return;
  }

  loadHabits();
});

// ── Reminders ───────────────────────────────────────────────

let reminders = [];

async function loadReminders() {
  const res = await fetch('/api/reminders?all=true');
  reminders = await res.json();
  renderReminders();
}

function renderReminders() {
  const tbody = document.getElementById('reminder-tbody');
  if (reminders.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" style="color:var(--muted)">No reminders yet</td></tr>';
    return;
  }
  tbody.innerHTML = reminders.map(r => {
    return '<tr>' +
      '<td>' + esc(r.text) + '</td>' +
      '<td>' + r.days.split(',').join(', ') + '</td>' +
      '<td>' + (r.active ? 'Yes' : 'No') + '</td>' +
      '<td>' +
        '<button class="admin-btn" data-toggle="' + r.id + '" data-active="' + r.active + '">Toggle</button> ' +
        '<button class="admin-btn danger" data-delreminder="' + r.id + '">Delete</button>' +
      '</td></tr>';
  }).join('');
}

document.getElementById('reminder-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = document.getElementById('reminder-text').value.trim();
  if (!text) return;

  const checks = document.querySelectorAll('#reminder-days input[type="checkbox"]:checked');
  const days = Array.from(checks).map(c => c.value).join(',');
  if (!days) { alert('Select at least one day'); return; }

  await fetch('/api/reminders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, days })
  });

  document.getElementById('reminder-text').value = '';
  loadReminders();
});

async function toggleReminder(id, currentActive) {
  const r = reminders.find(x => x.id === id);
  if (!r) return;
  await fetch('/api/reminders/' + id, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: r.text, days: r.days, active: currentActive ? 0 : 1 })
  });
  loadReminders();
}

async function deleteReminder(id) {
  if (!confirm('Delete this reminder?')) return;
  await fetch('/api/reminders/' + id, { method: 'DELETE' });
  loadReminders();
}

// ── Event Delegation (CSP blocks inline onclick) ────────────

document.getElementById('habit-tbody').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.dataset.edit) editHabit(parseInt(btn.dataset.edit));
  if (btn.dataset.delete) deleteHabit(parseInt(btn.dataset.delete));
});

document.getElementById('reminder-tbody').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.dataset.toggle) toggleReminder(parseInt(btn.dataset.toggle), parseInt(btn.dataset.active));
  if (btn.dataset.delreminder) deleteReminder(parseInt(btn.dataset.delreminder));
});

// ── Budget Trackers ─────────────────────────────────────────

let budgetTrackers = [];
let budgetExpensesByTracker = {};

async function loadBudgetTrackers() {
  const res = await fetch('/api/budget/trackers');
  budgetTrackers = await res.json();
  const histories = await Promise.all(
    budgetTrackers.map(t => fetch('/api/budget/trackers/' + t.id + '/expenses').then(r => r.json()))
  );
  budgetTrackers.forEach((t, i) => { budgetExpensesByTracker[t.id] = histories[i]; });
  renderBudgetTrackers();
}

function renderBudgetTrackers() {
  const container = document.getElementById('budget-tracker-settings');
  container.innerHTML = budgetTrackers.map(t => {
    const expenses = budgetExpensesByTracker[t.id] || [];
    const rows = expenses.length === 0
      ? '<tr><td colspan="4" style="opacity:0.5">No expenses yet</td></tr>'
      : expenses.map(e =>
          '<tr>' +
            '<td>' + esc(e.title) + '</td>' +
            '<td>' + Number(e.amount).toFixed(2) + '</td>' +
            '<td>' + esc(e.logged_at) + '</td>' +
            '<td>' +
              '<button class="admin-btn" data-edit-expense="' + e.id + '">Edit</button> ' +
              '<button class="admin-btn danger" data-delete-expense="' + e.id + '">Delete</button>' +
            '</td></tr>'
        ).join('');

    return '<div class="budget-admin-block" data-tracker-id="' + t.id + '">' +
      '<h3>' + esc(t.label) + '</h3>' +
      '<form class="admin-form budget-settings-form" data-tracker-id="' + t.id + '">' +
        '<label>Monthly Budget <input type="number" step="0.01" min="0.01" class="budget-amount-input" value="' + t.monthly_budget + '"></label>' +
        '<label>Reset Day (1-28) <input type="number" min="1" max="28" class="budget-resetday-input" value="' + t.reset_day + '"></label>' +
        '<button type="submit" class="admin-btn primary">Save Settings</button>' +
      '</form>' +
      '<form class="admin-form budget-expense-form" data-tracker-id="' + t.id + '">' +
        '<label>Title <input type="text" class="budget-expense-title-input" required></label>' +
        '<label>Amount <input type="number" step="0.01" min="0.01" class="budget-expense-amount-input" required></label>' +
        '<button type="submit" class="admin-btn primary">Add Expense</button>' +
      '</form>' +
      '<table class="admin-table">' +
        '<thead><tr><th>Title</th><th>Amount</th><th>Logged At</th><th>Actions</th></tr></thead>' +
        '<tbody class="budget-expense-tbody" data-tracker-id="' + t.id + '">' + rows + '</tbody>' +
      '</table>' +
    '</div>';
  }).join('');

  attachBudgetListeners();
}

// Container is rebuilt via innerHTML on every reload, so listeners must be
// re-attached each render (unlike the static habit/reminder tables).
function attachBudgetListeners() {
  document.querySelectorAll('.budget-settings-form').forEach(form => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const trackerId = form.dataset.trackerId;
      const monthly_budget = parseFloat(form.querySelector('.budget-amount-input').value);
      const reset_day = parseInt(form.querySelector('.budget-resetday-input').value, 10);
      const res = await fetch('/api/budget/trackers/' + trackerId, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monthly_budget, reset_day })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert('Save failed: ' + (err.error || res.status));
        return;
      }
      loadBudgetTrackers();
    });
  });

  document.querySelectorAll('.budget-expense-form').forEach(form => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const trackerId = form.dataset.trackerId;
      const title = form.querySelector('.budget-expense-title-input').value.trim();
      const amount = parseFloat(form.querySelector('.budget-expense-amount-input').value);
      if (!title || !amount) return;
      await fetch('/api/budget/trackers/' + trackerId + '/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, amount })
      });
      loadBudgetTrackers();
    });
  });

  document.querySelectorAll('.budget-expense-tbody').forEach(tbody => {
    tbody.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.editExpense) editExpense(parseInt(btn.dataset.editExpense, 10));
      if (btn.dataset.deleteExpense) deleteExpense(parseInt(btn.dataset.deleteExpense, 10));
    });
  });
}

async function editExpense(id) {
  let found = null;
  for (const trackerId in budgetExpensesByTracker) {
    const match = budgetExpensesByTracker[trackerId].find(e => e.id === id);
    if (match) { found = match; break; }
  }
  if (!found) return;

  const newTitle = prompt('Title:', found.title);
  if (newTitle === null) return;
  const newAmountStr = prompt('Amount:', found.amount);
  if (newAmountStr === null) return;
  const newAmount = parseFloat(newAmountStr);
  if (!newTitle.trim() || !newAmount || newAmount <= 0) { alert('Invalid title or amount'); return; }

  const res = await fetch('/api/budget/expenses/' + id, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: newTitle.trim(), amount: newAmount })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    alert('Update failed: ' + (err.error || res.status));
    return;
  }
  loadBudgetTrackers();
}

async function deleteExpense(id) {
  if (!confirm('Delete this expense? This cannot be undone.')) return;
  await fetch('/api/budget/expenses/' + id, { method: 'DELETE' });
  loadBudgetTrackers();
}

// ── Init ────────────────────────────────────────────────────
loadHabits();
loadReminders();
loadBudgetTrackers();
