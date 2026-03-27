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
        '<button class="admin-btn" onclick="editHabit(' + h.id + ')">Edit</button> ' +
        '<button class="admin-btn danger" onclick="deleteHabit(' + h.id + ')">Delete</button>' +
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

  const name = prompt('Habit name:', h.name);
  if (name === null) return;

  const type = prompt('Type (days_since or streak):', h.type);
  if (type === null || !['days_since', 'streak'].includes(type)) {
    alert('Type must be days_since or streak');
    return;
  }

  const freq = prompt('Target frequency in days (leave blank for none):', h.target_frequency_days || '');

  await fetch('/api/habits/' + id, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: name.trim() || h.name,
      type,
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

document.getElementById('override-form').addEventListener('submit', async (e) => {
  e.preventDefault();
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

  await fetch('/api/habits/' + id + '/override', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  loadHabits();
});

// ── Init ────────────────────────────────────────────────────
loadHabits();
