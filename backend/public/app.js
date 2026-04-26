/**
 * TasteSync — Restaurant Feedback System
 * app.js — All application logic
 *
 * Sections:
 *  1. Navigation
 *  2. Auth / Login
 *  3. Star Ratings
 *  4. Feedback Form
 *  5. Data & Table rendering
 *  6. Bar Chart
 *  7. Modal
 *  8. Toast
 *  9. Admin actions (Export, Reports)
 * 10. Initialization
 */

/* ============================================================
   1. NAVIGATION
   goTo(page) — switches between: landing, feedback, login, admin
   ============================================================ */

// API Helper
const API = '';

async function apiGet(path) {
  const token = localStorage.getItem('token');

  const res = await fetch(path, {
    headers: {
      'Authorization': token
    }
  });

  return res.json();
}

async function apiPost(path, data) {
  const res = await fetch(API + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return res.json();
}


/**
 * Navigate to a named page.
 * @param {string} page - One of 'landing' | 'feedback' | 'login' | 'admin'
 */
function goTo(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById('page-' + page);
  if (target) {
    target.classList.add('active');
    window.scrollTo(0, 0);
    // Update active state in global nav if present
    updateGlobalNav(page);
  }
}

/**
 * Highlights the correct bottom-nav item when page changes.
 * @param {string} page
 */
function updateGlobalNav(page) {
  document.querySelectorAll('.gnav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.page === page);
  });
}

/* ============================================================
   2. AUTH / LOGIN
   Credentials: admin / password (demo)
   ============================================================ */

async function doLogin() {
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  const errorEl = document.getElementById('login-error');

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });

    const data = await res.json();

    console.log(data); // debugging

    if (data.token) {
      localStorage.setItem('token', data.token);
      errorEl.classList.add('hidden');
      goTo('admin');
    } else {
      errorEl.classList.remove('hidden');
    }

  } catch (err) {
    console.error(err);
  }
}


// Allow pressing Enter in login inputs
document.addEventListener('DOMContentLoaded', () => {
  ['login-username', 'login-password'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
  });
});

/* ============================================================
   3. STAR RATINGS
   Interactive hover + click for all .stars groups
   ============================================================ */

/**
 * Initializes all star-rating groups on the page.
 * Adds hover preview and persistent click selection.
 */
function initStarRatings() {
  document.querySelectorAll('.stars').forEach(group => {
    const stars = group.querySelectorAll('.star');

    stars.forEach(star => {
      // Hover: highlight up to hovered star
      star.addEventListener('mouseover', () => {
        const val = +star.dataset.val;
        stars.forEach(s => {
          s.classList.toggle('active', +s.dataset.val <= val);
          s.style.color = +s.dataset.val <= val ? 'var(--gold)' : '#ddd';
        });
      });

      // Click: lock in the selection
      star.addEventListener('click', () => {
        const val = +star.dataset.val;
        group.dataset.value = val;
        stars.forEach(s => {
          s.classList.toggle('active', +s.dataset.val <= val);
          s.style.color = +s.dataset.val <= val ? 'var(--gold)' : '#ddd';
        });
      });
    });

    // Mouse leave: revert to saved value
    group.addEventListener('mouseleave', () => {
      const val = +(group.dataset.value || 0);
      stars.forEach(s => {
        s.classList.toggle('active', +s.dataset.val <= val);
        s.style.color = +s.dataset.val <= val ? 'var(--gold)' : '#ddd';
      });
    });
  });
}

/* ============================================================
   4. FEEDBACK FORM
   submitFeedback() — shows thank-you state
   resetFeedback()  — clears form and shows it again
   ============================================================ */

/**
 * Collects form values, shows thank-you state, and appends
 * the submission to feedbackData for live dashboard updates.
 */
async function submitFeedback() {
  const food  = +(document.querySelector('.stars[data-cat="food"]').dataset.value || 0);
  const svc   = +(document.querySelector('.stars[data-cat="service"]').dataset.value || 0);
  const clean = +(document.querySelector('.stars[data-cat="cleanliness"]').dataset.value || 0);
  const wait  = +(document.querySelector('.stars[data-cat="wait"]').dataset.value || 0);
  const comment = document.getElementById('comment-input').value.trim();

  // Отправляем на сервер
  const saved = await apiPost('/api/feedback', {
    name: 'Guest',
    food, service: svc, cleanliness: clean, wait_time: wait, comment
  });

  if (saved.id) {
    // Обновляем дашборд
    await loadAllData();
    document.getElementById('feedback-form-wrap').classList.add('hidden');
    document.getElementById('thankyou-state').classList.remove('hidden');
  }
}
/**
 * Resets all star ratings, clears textarea, and shows the form again.
 */
function resetFeedback() {
  document.querySelectorAll('.stars').forEach(g => {
    g.dataset.value = 0;
    g.querySelectorAll('.star').forEach(s => {
      s.classList.remove('active');
      s.style.color = '#ddd';
    });
  });

  document.getElementById('comment-input').value = '';
  document.getElementById('feedback-form-wrap').classList.remove('hidden');
  document.getElementById('thankyou-state').classList.add('hidden');
}

/* ============================================================
   5. DATA & TABLE RENDERING
   ============================================================ */

/** Sample feedback dataset */
let feedbackData = [
  { name: "Ahmad R.", food: 5, service: 4, clean: 5, wait: 3, comment: "Amazing carbonara! Slightly long wait but worth it.", date: "15 Apr 2026", status: "new" },
  { name: "Siti N.",  food: 4, service: 5, clean: 4, wait: 4, comment: "Staff were very friendly and attentive.",           date: "14 Apr 2026", status: "new" },
  { name: "Raj K.",   food: 3, service: 2, clean: 4, wait: 2, comment: "Food was ok but service was really slow tonight.",  date: "14 Apr 2026", status: "read" },
  { name: "Li Wei",   food: 5, service: 5, clean: 5, wait: 5, comment: "Perfect evening! Best pasta in KL.",               date: "13 Apr 2026", status: "resolved" },
  { name: "Fatimah A.", food: 4, service: 4, clean: 3, wait: 3, comment: "Restrooms could be cleaner. Food was great though.", date: "12 Apr 2026", status: "resolved" },
  { name: "John T.",  food: 5, service: 4, clean: 5, wait: 4, comment: "Lovely ambiance, will definitely come back!",     date: "12 Apr 2026", status: "resolved" },
  { name: "Priya S.", food: 2, service: 3, clean: 4, wait: 1, comment: "Waited 45 minutes for food. Not acceptable.",     date: "11 Apr 2026", status: "read" },
  { name: "Hassan M.", food: 5, service: 5, clean: 5, wait: 4, comment: "Exceptional service and food quality.",          date: "10 Apr 2026", status: "resolved" },
];

/**
 * Returns an HTML string of filled/empty star characters.
 * @param {number} n - Rating 1–5
 * @returns {string}
 */
function starsHtml(n) {
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

/**
 * Returns the average rating across 4 categories.
 * @param {Object} row - Feedback data row
 * @returns {string} Average rounded to 1 decimal
 */
function avgRating(row) {
  return ((row.food + row.service + row.clean + row.wait) / 4).toFixed(1);
}

/**
 * Returns an HTML badge for a given status.
 * @param {string} s - 'new' | 'read' | 'resolved'
 * @returns {string} HTML string
 */
function badgeHtml(s) {
  const labels = { new: 'New', read: 'Read', resolved: 'Resolved' };
  return `<span class="badge ${s}">${labels[s] || s}</span>`;
}

/**
 * Populates the "Recent Feedback" table on the Overview tab (top 5 rows).
 */
function populateRecent() {
  const tbody = document.getElementById('recent-tbody');
  if (!tbody) return;

  tbody.innerHTML = feedbackData.slice(0, 5).map((r, i) =>
    `<tr onclick="openModal(${i})" style="cursor:pointer" title="Click to view full review">
      <td><strong>${r.name}</strong></td>
      <td><span class="stars-small">${starsHtml(Math.round(+avgRating(r)))}</span> ${avgRating(r)}</td>
      <td><div class="comment-preview">${r.comment}</div></td>
      <td style="color:var(--muted);font-size:12px">${r.date}</td>
      <td>${badgeHtml(r.status)}</td>
    </tr>`
  ).join('');
}

/** Tracks the current filter in the Feedback tab */
let currentFilter = 'all';

/**
 * Populates the full "All Feedback" table, optionally filtered by status.
 * @param {string} filter - 'all' | 'new' | 'read' | 'resolved'
 */
function populateAll(filter = currentFilter) {
  const tbody = document.getElementById('all-tbody');
  if (!tbody) return;

  const data = filter === 'all'
    ? feedbackData
    : feedbackData.filter(r => r.status === filter);

  tbody.innerHTML = data.map(r =>
    `<tr onclick="openModal(${feedbackData.indexOf(r)})" style="cursor:pointer" title="Click to view full review">
      <td><strong>${r.name}</strong></td>
      <td><span style="color:var(--gold)">${starsHtml(r.food)}</span></td>
      <td><span style="color:var(--gold)">${starsHtml(r.service)}</span></td>
      <td><span style="color:var(--gold)">${starsHtml(r.clean)}</span></td>
      <td><span style="color:var(--gold)">${starsHtml(r.wait)}</span></td>
      <td><div class="comment-preview">${r.comment}</div></td>
      <td style="color:var(--muted);font-size:12px">${r.date}</td>
      <td>${badgeHtml(r.status)}</td>
    </tr>`
  ).join('');

  // Update entry count label
  const label = document.getElementById('feedback-count-label');
  if (label) label.textContent = `${data.length} entries${filter !== 'all' ? ' (' + filter + ')' : ' total'}`;
}

/**
 * Filters the feedback table and updates filter button active state.
 * @param {HTMLElement} btn - The clicked filter button
 * @param {string} filter   - Filter value
 */
function filterTable(btn, filter) {
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  currentFilter = filter;
  populateAll(filter);
}

/* ============================================================
   6. ADMIN TAB SWITCHING
   ============================================================ */

/**
 * Switches between admin sidebar tabs (Overview / Feedback / Analytics).
 * @param {HTMLElement} el  - The clicked nav-item element
 * @param {string}      tabId - ID of the tab div to show
 */
function adminTab(el, tabId) {
  // Update sidebar active state
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  if (el) el.classList.add('active');

  // Show the correct tab, hide others
  document.querySelectorAll('#page-admin [id^="tab-"]').forEach(t => {
    t.style.display = 'none';
  });

  const tab = document.getElementById(tabId);
  if (tab) tab.style.display = 'block';
}

/* ============================================================
   7. BAR CHART
   ============================================================ */

/**
 * Builds the weekly feedback volume bar chart using pure CSS + JS.
 */
function buildBarChart() {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const vals = [8, 12, 9, 15, 18, 28, 22];
  const max  = Math.max(...vals);

  const container = document.getElementById('bar-chart');
  if (!container) return;

  container.innerHTML = vals.map((v, i) => `
    <div class="bar-group">
      <span class="bar-val">${v}</span>
      <div class="bar" style="height:${(v / max) * 100}%" title="${v} reviews on ${days[i]}"></div>
      <span class="bar-label">${days[i]}</span>
    </div>
  `).join('');
}

/* ============================================================
   8. MODAL — Review Detail
   ============================================================ */

/**
 * Opens the detail modal for a specific feedback entry.
 * @param {number} i - Index into feedbackData[]
 */
function openModal(i) {
  const r = feedbackData[i];
  if (!r) return;

  document.getElementById('modal-name').textContent    = r.name + "'s Review";
  document.getElementById('modal-meta').textContent    = r.date + ' · Avg Rating: ' + avgRating(r);
  document.getElementById('modal-comment').textContent = '"' + r.comment + '"';
  document.getElementById('modal-ratings').innerHTML   = `
    <div class="modal-rat"><strong>Food</strong><span class="s">${starsHtml(r.food)}</span> ${r.food}/5</div>
    <div class="modal-rat"><strong>Service</strong><span class="s">${starsHtml(r.service)}</span> ${r.service}/5</div>
    <div class="modal-rat"><strong>Cleanliness</strong><span class="s">${starsHtml(r.clean)}</span> ${r.clean}/5</div>
    <div class="modal-rat"><strong>Wait Time</strong><span class="s">${starsHtml(r.wait)}</span> ${r.wait}/5</div>
  `;

  document.getElementById('modal').classList.add('open');
}

/** Closes the main review modal. */
function closeModal() {
  document.getElementById('modal').classList.remove('open');
}

// Close modal when clicking the overlay background
document.getElementById('modal').addEventListener('click', function(e) {
  if (e.target === this) closeModal();
});

// Close on Escape key
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeModal();
    closeReportModal();
  }
});

/* ============================================================
   9. TOAST NOTIFICATION
   ============================================================ */

let toastTimer = null;

/**
 * Shows a brief toast notification at the bottom-right corner.
 * @param {string} message  - Text to display
 * @param {number} duration - Display duration in ms (default 3000)
 */
function showToast(message, duration = 3000) {
  const toast = document.getElementById('toast');
  if (!toast) return;

  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add('show');

  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, duration);
}

/* ============================================================
   10. ADMIN ACTIONS
   ============================================================ */

/**
 * Simulates a PDF export with a toast confirmation.
 */
function exportPDF() {
  showToast('📄 Generating PDF report… done!');
}

/**
 * Simulates an Excel export with a toast confirmation.
 */
function exportExcel() {
  // Build a simple CSV from feedbackData and trigger download
  const headers = ['Name', 'Food', 'Service', 'Cleanliness', 'Wait', 'Comment', 'Date', 'Status'];
  const rows    = feedbackData.map(r =>
    [r.name, r.food, r.service, r.clean, r.wait, `"${r.comment}"`, r.date, r.status].join(',')
  );
  const csv    = [headers.join(','), ...rows].join('\n');
  const blob   = new Blob([csv], { type: 'text/csv' });
  const url    = URL.createObjectURL(blob);
  const a      = document.createElement('a');
  a.href       = url;
  a.download   = 'tastesync-feedback.csv';
  a.click();
  URL.revokeObjectURL(url);
  showToast('📊 Export downloaded!');
}

/**
 * Opens the "New Report" modal.
 */
function showNewReport() {
  document.getElementById('report-modal').classList.add('open');
}

/**
 * Closes the report modal.
 */
function closeReportModal() {
  document.getElementById('report-modal').classList.remove('open');
}

/**
 * Simulates report generation and closes the modal.
 */
function generateReport() {
  const type  = document.getElementById('report-type').value;
  const range = document.getElementById('report-range').value;
  closeReportModal();
  showToast(`📋 "${type}" (${range}) generated!`);
}

// Close report modal on overlay click
document.getElementById('report-modal').addEventListener('click', function(e) {
  if (e.target === this) closeReportModal();
});

/* ============================================================
   11. INITIALIZATION
   ============================================================ */

/**
 * Runs all setup once the DOM is ready.
 */
document.addEventListener('DOMContentLoaded', () => {
  initStarRatings();
  populateRecent();
  populateAll();
  buildBarChart();
});


// new
async function loadAllData() {
  try {
    const data = await apiGet('/api/feedback');

    // Преобразуем данные из backend в frontend формат
    feedbackData = data.map(item => ({
      name: item.name || 'Guest',
      food: item.food,
      service: item.service,
      clean: item.cleanliness,
      wait: item.wait_time,
      comment: item.comment,
      date: new Date(item.created_at).toLocaleDateString(),
      status: 'new'
    }));

    populateRecent();
    populateAll();
  } catch (err) {
    console.error('Error loading data:', err);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  initStarRatings();
  buildBarChart();
  await loadAllData();
});