// ==========================================
// LifeTracker Pro - Part 3: Modules (modules.js)
// ==========================================

let timerInterval = null;
let timerSeconds = 25 * 60;
let timerRunning = false;
let selectedMins = 25;
let strictMode = false;
let subjectChartInst = null;
let expenseChartInst = null;

const FOCUS_BG_KEY = 'lt_focus_bg_theme';
const FOCUS_IMG_KEY = 'lt_focus_bg_custom_img';

// --- 01. Dashboard ---
function renderDashboard() {
  const tasks = state.tasks || [];
  const habits = state.habits || [];
  const total = tasks.length + habits.length;
  const done = tasks.filter(t => t.done).length + habits.filter(h => h.doneDate === todayStr()).length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  const ring = document.getElementById('dashRing');
  if (ring) ring.style.strokeDashoffset = String(289 - (289 * pct) / 100);

  const dp = document.getElementById('dashPercent');
  const df = document.getElementById('dashFocus');
  const ds = document.getElementById('dashStreak');
  const dx = document.getElementById('dashXP');
  if (dp) dp.textContent = `${pct}%`;
  if (df) df.textContent = `${state.focusMinutes}m`;
  if (ds) ds.textContent = `${state.streak}d`;
  if (dx) dx.textContent = `${state.xp} XP`;

  const pList = document.getElementById('dashPriorities');
  if (pList) {
    const top = tasks.slice(0, 3);
    pList.innerHTML = top.length
      ? top.map(t => `
          <div class="item-card ${t.done ? 'done' : ''}">
            <div style="display:flex;align-items:center;gap:8px;flex:1" onclick="toggleTask('${t.id}')">
              <span>${t.done ? '✅' : '⭕'}</span>
              <span>${escapeHtml(t.title)}</span>
            </div>
            <span class="mini-badge">${t.priority.toUpperCase()}</span>
          </div>
        `).join('')
      : `<div class="muted-text">No tasks yet. Add one in Daily Planner!</div>`;
  }

  const hStrip = document.getElementById('dashHabits');
  if (hStrip) {
    hStrip.innerHTML = habits.length
      ? habits.map(h => {
          const isDone = h.doneDate === todayStr();
          return `<button class="habit-chip ${isDone ? 'done' : ''}" onclick="toggleHabit('${h.id}')">${isDone ? '✓ ' : ''}${escapeHtml(h.name)}</button>`;
        }).join('')
      : `<div class="muted-text">No habits yet.</div>`;
  }
}

// --- 02. Daily Planner ---
function renderPlanner() {
  const list = document.getElementById('plannerList');
  if (!list) return;
  list.innerHTML = state.tasks.length
    ? state.tasks.map(t => `
        <div class="item-card ${t.done ? 'done' : ''}">
          <div style="flex:1;cursor:pointer" onclick="toggleTask('${t.id}')">
            <strong>${t.done ? '✅' : '⬜'} ${escapeHtml(t.title)}</strong>
            <div class="muted-text" style="margin:2px 0 0">⏰ ${t.time} • ${t.priority.toUpperCase()}</div>
          </div>
          <button class="btn-outline sm" onclick="deleteTask('${t.id}')">✕</button>
        </div>
      `).join('')
    : `<div class="muted-text">No tasks scheduled.</div>`;
}

window.toggleTask = function(id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  t.done = !t.done;
  saveState();
  if (t.done) addXP(20, 'Task done');
  renderPlanner();
  renderDashboard();
};

window.deleteTask = function(id) {
  state.tasks = state.tasks.filter(x => x.id !== id);
  saveState();
  renderPlanner();
  renderDashboard();
};

function exportICS() {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LifeTracker Pro//EN'];
  const dt = todayStr().replace(/-/g, '');
  state.tasks.forEach(t => {
    const hm = (t.time || '09:00').replace(':', '') + '00';
    lines.push('BEGIN:VEVENT', `SUMMARY:${t.title}`, `DTSTART:${dt}T${hm}`, `DTEND:${dt}T${hm}`, 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lifetracker-schedule-${todayStr()}.ics`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Calendar .ics downloaded!');
}

// --- 03. Habit Tracker ---
function renderHabits() {
  const list = document.getElementById('habitList');
  if (!list) return;
  const today = todayStr();
  list.innerHTML = state.habits.length
    ? state.habits.map(h => {
        const isDone = h.doneDate === today;
        return `
          <div class="item-card ${isDone ? 'done' : ''}">
            <div style="flex:1;cursor:pointer" onclick="toggleHabit('${h.id}')">
              <strong>${isDone ? '✅' : '⭕'} ${escapeHtml(h.name)}</strong>
              <div class="muted-text" style="margin:2px 0 0">🔥 Streak: ${h.streak || 0} days</div>
            </div>
            <button class="btn-outline sm" onclick="deleteHabit('${h.id}')">✕</button>
          </div>
        `;
      }).join('')
    : `<div class="muted-text">Add a daily habit above.</div>`;
}

window.toggleHabit = function(id) {
  const h = state.habits.find(x => x.id === id);
  if (!h) return;
  const today = todayStr();
  if (h.doneDate === today) {
    h.doneDate = null;
    h.streak = Math.max(0, (h.streak || 1) - 1);
  } else {
    h.doneDate = today;
    h.streak = (h.streak || 0) + 1;
    addXP(15, 'Habit complete');
  }
  saveState();
  renderHabits();
  renderDashboard();
};

window.deleteHabit = function(id) {
  state.habits = state.habits.filter(x => x.id !== id);
  saveState();
  renderHabits();
  renderDashboard();
};

// --- 04. Calm Full-Screen Focus Room ---
function applySavedFocusBg() {
  const sec = document.getElementById('view-focus');
  if (!sec) return;
  const customImg = localStorage.getItem(FOCUS_IMG_KEY);
  const themeClass = localStorage.getItem(FOCUS_BG_KEY) || 'bg-twilight';

  sec.classList.remove('bg-twilight', 'bg-rain', 'bg-forest', 'bg-sunset', 'bg-obsidian');
  if (customImg) {
    sec.style.backgroundImage = `url('${customImg}')`;
  } else {
    sec.style.backgroundImage = '';
    sec.classList.add(themeClass);
  }
}

function updateTimerDisplay() {
  const m = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
  const s = String(timerSeconds % 60).padStart(2, '0');
  const el = document.getElementById('timerDisplay');
  if (el) el.textContent = `${m}:${s}`;
}

function toggleTimer() {
  const btn = document.getElementById('timerStartBtn');
  if (timerRunning) {
    if (strictMode) {
      showToast('Strict Mode ON: Cannot pause!');
      vibrate([60, 30, 60]);
      return;
    }
    clearInterval(timerInterval);
    timerRunning = false;
    if (btn) btn.textContent = '▶ Start Focus';
    return;
  }
  timerRunning = true;
  if (btn) btn.textContent = '⏸ Pause';
  timerInterval = setInterval(() => {
    timerSeconds--;
    if (document.getElementById('tickToggle')?.checked) playSound('tick');
    updateTimerDisplay();
    if (timerSeconds <= 0) {
      clearInterval(timerInterval);
      timerRunning = false;
      if (btn) btn.textContent = '▶ Start Focus';
      state.focusMinutes += selectedMins;
      saveState();
      addXP(selectedMins >= 25 ? 50 : 15, 'Focus session complete');
      vibrate([120, 60, 120]);
      timerSeconds = selectedMins * 60;
      updateTimerDisplay();
      renderDashboard();
    }
  }, 1000);
}

// --- 05. Study Manager ---
function renderStudy() {
  const list = document.getElementById('studyList');
  if (!list) return;
  list.innerHTML = state.study.length
    ? state.study.map(s => {
        const daysLeft = s.date ? Math.ceil((new Date(s.date) - new Date()) / 86400000) : null;
        const badge = daysLeft !== null ? (daysLeft >= 0 ? `${daysLeft}d left` : 'Done') : 'No date';
        return `
          <div class="item-card">
            <div style="flex:1">
              <strong>📚 ${escapeHtml(s.subject)}</strong>
              <div class="muted-text" style="margin:2px 0 0">${s.date || 'Exam date not set'}</div>
            </div>
            <span class="mini-badge">${badge}</span>
            <button class="btn-outline sm" onclick="deleteStudy('${s.id}')">✕</button>
          </div>
        `;
      }).join('')
    : `<div class="muted-text">Add your subjects and exam dates.</div>`;
}

window.deleteStudy = function(id) {
  state.study = state.study.filter(x => x.id !== id);
  saveState();
  renderStudy();
};

// --- 06. Goals Manager ---
function renderGoals() {
  const list = document.getElementById('goalList');
  if (!list) return;
  list.innerHTML = state.goals.length
    ? state.goals.map(g => `
        <div class="item-card ${g.done ? 'done' : ''}">
          <div style="flex:1;cursor:pointer" onclick="toggleGoal('${g.id}')">
            <strong>${g.done ? '🎯' : '⭕'} ${escapeHtml(g.title)}</strong>
            <div class="muted-text" style="margin:2px 0 0">Deadline: ${g.deadline || 'Open'}</div>
          </div>
          <button class="btn-outline sm" onclick="deleteGoal('${g.id}')">✕</button>
        </div>
      `).join('')
    : `<div class="muted-text">No goals yet.</div>`;
}

window.toggleGoal = function(id) {
  const g = state.goals.find(x => x.id === id);
  if (!g) return;
  g.done = !g.done;
  saveState();
  if (g.done) addXP(40, 'Goal achieved');
  renderGoals();
};

window.deleteGoal = function(id) {
  state.goals = state.goals.filter(x => x.id !== id);
  saveState();
  renderGoals();
};

// --- 07. Analytics ---
function renderAnalytics() {
  if (typeof Chart === 'undefined') return;
  const sCanvas = document.getElementById('subjectChart');
  if (sCanvas) {
    if (subjectChartInst) subjectChartInst.destroy();
    const labels = state.study.length ? state.study.map(s => s.subject) : ['CF & AO', 'C Lang', 'AI', 'English'];
    const vals = state.study.length ? state.study.map((_, i) => (i + 1) * 2) : [4, 5, 3, 2];
    subjectChartInst = new Chart(sCanvas, {
      type: 'bar',
      data: { labels, datasets: [{ label: 'Study Units', data: vals, backgroundColor: ['#00FF88', '#00E5FF', '#FFB800', '#B366FF'] }] },
      options: { plugins: { legend: { display: false } }, scales: { x: { ticks: { color: '#7F9894' } }, y: { ticks: { color: '#7F9894' }, beginAtZero: true } } }
    });
  }
  const eCanvas = document.getElementById('expenseChart');
  if (eCanvas) {
    if (expenseChartInst) expenseChartInst.destroy();
    const cats = { Food: 0, Travel: 0, Study: 0, Fun: 0 };
    state.expenses.forEach(e => { cats[e.cat] = (cats[e.cat] || 0) + Number(e.amount || 0); });
    const values = Object.values(cats);
    const hasData = values.some(v => v > 0);
    expenseChartInst = new Chart(eCanvas, {
      type: 'doughnut',
      data: { labels: Object.keys(cats), datasets: [{ data: hasData ? values : [1, 1, 1, 1], backgroundColor: ['#00FF88', '#00E5FF', '#FFB800', '#B366FF'], borderWidth: 0 }] },
      options: { plugins: { legend: { labels: { color: '#E9F5F0' } } } }
    });
  }
}

// --- 08. Achievements ---
function renderAchievements() {
  const rank = getCurrentRank(state.xp);
  const emb = document.getElementById('rankEmblem');
  const title = document.getElementById('rankTitle');
  const txt = document.getElementById('rankXpText');
  const fill = document.getElementById('rankBarFill');
  if (emb) emb.textContent = rank.current.emblem;
  if (title) title.textContent = rank.current.name;
  if (txt) txt.textContent = rank.next ? `${state.xp} / ${rank.next.minXP} XP` : `${state.xp} XP • MAX RANK`;
  if (fill) fill.style.width = `${rank.pct}%`;

  const list = document.getElementById('rewardList');
  if (!list) return;
  list.innerHTML = state.rewards.length
    ? state.rewards.map(r => `
        <div class="item-card">
          <div style="flex:1"><strong>🎁 ${escapeHtml(r.name)}</strong><div class="muted-text" style="margin:2px 0 0">Cost: ${r.cost} XP</div></div>
          <button class="btn-neon sm" onclick="redeemReward('${r.id}')">Claim</button>
        </div>
      `).join('')
    : `<div class="muted-text">Add custom rewards (e.g., 2 Anime Episodes for 100 XP).</div>`;
}

window.redeemReward = function(id) {
  const r = state.rewards.find(x => x.id === id);
  if (!r) return;
  if (state.xp < r.cost) { showToast(`Need ${r.cost} XP to claim!`); playSound('error'); return; }
  state.xp -= r.cost;
  saveState(); playSound('complete'); vibrate([50, 30, 80]); showToast(`Claimed: ${r.name}`);
  renderAchievements(); updateGlobalUI();
};

// --- 09. Journal ---
function renderJournal() {
  const list = document.getElementById('journalList');
  if (!list) return;
  list.innerHTML = state.journal.length
    ? state.journal.slice().reverse().map(j => `
        <div class="item-card" style="flex-direction:column;align-items:flex-start">
          <div style="display:flex;justify-content:space-between;width:100%"><strong>${j.mood} ${j.date}</strong><button class="btn-outline sm" onclick="deleteJournal('${j.id}')">✕</button></div>
          <p style="margin-top:6px;font-size:0.88rem">${escapeHtml(j.text)}</p>
        </div>
      `).join('')
    : `<div class="muted-text">No entries yet. Write today's reflection!</div>`;
}

window.deleteJournal = function(id) {
  state.journal = state.journal.filter(x => x.id !== id);
  saveState(); renderJournal();
};

// --- 10. Expense Tracker ---
window.renderExpenses = function() {
  const monthPrefix = todayStr().slice(0, 7);
  const monthExp = state.expenses.filter(e => (e.date || '').startsWith(monthPrefix));
  const spent = monthExp.reduce((acc, e) => acc + Number(e.amount || 0), 0);
  const budget = state.budget || 5000;
  const pct = Math.min(100, Math.round((spent / budget) * 100));
  const now = new Date();
  const daysLeft = Math.max(1, new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1);
  const safeDaily = Math.max(0, Math.floor((budget - spent) / daysLeft));
  const fmt = (n) => state.maskMoney ? '••••' : `₹${n}`;

  const spentEl = document.getElementById('expSpentText');
  const safeEl = document.getElementById('expSafeLimit');
  const bar = document.getElementById('expBarFill');
  if (spentEl) spentEl.textContent = `${fmt(spent)} / ${fmt(budget)}`;
  if (safeEl) safeEl.textContent = `Safe: ${fmt(safeDaily)}/day`;
  if (bar) {
    bar.style.width = `${pct}%`;
    bar.style.background = pct >= 90 ? 'var(--danger)' : pct >= 70 ? 'var(--amber)' : 'var(--neon)';
  }

  const list = document.getElementById('expenseList');
  if (!list) return;
  list.innerHTML = state.expenses.length
    ? state.expenses.slice().reverse().map(e => `
        <div class="item-card">
          <div style="flex:1"><strong>${escapeHtml(e.title)}</strong><div class="muted-text" style="margin:2px 0 0">${e.cat} • ${e.mode} • ${e.date}</div></div>
          <strong style="color:var(--danger)">-${fmt(e.amount)}</strong>
          <button class="btn-outline sm" onclick="deleteExpense('${e.id}')">✕</button>
        </div>
      `).join('')
    : `<div class="muted-text">No expenses logged yet.</div>`;
};

window.deleteExpense = function(id) {
  state.expenses = state.expenses.filter(x => x.id !== id);
  saveState(); renderExpenses();
};

// --- 11. Brain Gym ---
function launchGame(game) {
  const arena = document.getElementById('gameArena');
  if (!arena) return;
  arena.classList.remove('hidden');

  if (game === 'schulte') {
    const nums = Array.from({ length: 25 }, (_, i) => i + 1).sort(() => Math.random() - 0.5);
    let next = 1;
    const start = performance.now();
    arena.innerHTML = `<div style="display:flex;justify-content:space-between;margin-bottom:8px"><strong>Schulte Table • Tap: <span id="schNext">1</span></strong><button class="btn-outline sm" onclick="document.getElementById('gameArena').classList.add('hidden')">Close</button></div><div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px">${nums.map(n => `<button class="btn-outline" style="padding:12px 0;font-weight:700" data-sn="${n}">${n}</button>`).join('')}</div>`;
    arena.querySelectorAll('[data-sn]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (Number(btn.dataset.sn) === next) {
          btn.style.background = 'rgba(0,255,136,0.22)'; next++; playSound('click');
          const lbl = document.getElementById('schNext');
          if (next > 25) { const secs = ((performance.now() - start) / 1000).toFixed(1); addXP(25, `Schulte ${secs}s`); arena.innerHTML = `<p style="text-align:center">🎉 Completed in <strong>${secs}s</strong>! (+25 XP)</p>`; }
          else if (lbl) lbl.textContent = String(next);
        }
      });
    });
  } else if (game === 'reaction') {
    arena.innerHTML = `<div id="reactBox" style="padding:40px 16px;text-align:center;border-radius:12px;background:#3a1220;cursor:pointer;font-weight:700">Wait for Neon Green...</div>`;
    const box = document.getElementById('reactBox');
    let ready = false, startTime = 0;
    const t = setTimeout(() => { ready = true; startTime = performance.now(); box.style.background = '#00FF88'; box.style.color = '#04100A'; box.textContent = 'TAP NOW!'; }, 1500 + Math.random() * 2000);
    box.addEventListener('click', () => {
      if (!ready) { clearTimeout(t); box.textContent = 'Too soon! Tap Reaction Tap again.'; }
      else { const ms = Math.round(performance.now() - startTime); addXP(15, `Reflex ${ms}ms`); box.style.background = 'rgba(0,255,136,0.16)'; box.style.color = 'var(--neon)'; box.textContent = `⚡ ${ms} ms! (+15 XP)`; }
    }, { once: true });
  } else if (game === 'memory') {
    const icons = ['🔥', '💎', '⚡', '🎯', '🚀', '🏆'];
    const deck = [...icons, ...icons].sort(() => Math.random() - 0.5);
    let flipped = [], matched = 0;
    arena.innerHTML = `<div style="display:flex;justify-content:space-between;margin-bottom:8px"><strong>Memory Flip</strong><button class="btn-outline sm" onclick="document.getElementById('gameArena').classList.add('hidden')">Close</button></div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">${deck.map((ic, i) => `<button class="btn-outline" style="padding:14px 0;font-size:1.2rem" data-mi="${i}" data-ic="${ic}">❓</button>`).join('')}</div>`;
    arena.querySelectorAll('[data-mi]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (flipped.length === 2 || btn.dataset.done === '1' || flipped.includes(btn)) return;
        btn.textContent = btn.dataset.ic; flipped.push(btn);
        if (flipped.length === 2) {
          const [a, b] = flipped;
          if (a.dataset.ic === b.dataset.ic) { a.dataset.done = b.dataset.done = '1'; a.style.borderColor = b.style.borderColor = 'var(--neon)'; matched += 2; flipped = []; playSound('click'); if (matched === deck.length) addXP(20, 'Memory Flip cleared'); }
          else setTimeout(() => { a.textContent = b.textContent = '❓'; flipped = []; }, 600);
        }
      });
    });
  } else if (game === '2048') {
    let board = Array(16).fill(0);
    const addTile = () => { const empty = board.map((v, i) => v === 0 ? i : -1).filter(i => i >= 0); if (empty.length) board[empty[Math.floor(Math.random() * empty.length)]] = Math.random() < 0.9 ? 2 : 4; };
    const slide = (row) => { const arr = row.filter(v => v); for (let i = 0; i < arr.length - 1; i++) { if (arr[i] === arr[i + 1]) { arr[i] *= 2; arr[i + 1] = 0; } } const res = arr.filter(v => v); while (res.length < 4) res.push(0); return res; };
    const draw = () => {
      arena.innerHTML = `<div style="display:flex;justify-content:space-between;margin-bottom:8px"><strong>2048 Mini</strong><button class="btn-outline sm" onclick="document.getElementById('gameArena').classList.add('hidden')">Close</button></div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:10px">${board.map(v => `<div style="height:48px;display:flex;align-items:center;justify-content:center;border-radius:8px;font-weight:800;background:${v ? 'rgba(0,255,136,0.2)' : 'rgba(255,255,255,0.05)'};color:${v ? 'var(--neon)' : 'transparent'}">${v || 0}</div>`).join('')}</div><div class="btn-row"><button class="btn-outline sm" data-dir="left">⬅️</button><button class="btn-outline sm" data-dir="up">⬆️</button><button class="btn-outline sm" data-dir="down">⬇️</button><button class="btn-outline sm" data-dir="right">➡️</button></div>`;
      arena.querySelectorAll('[data-dir]').forEach(b => b.addEventListener('click', () => move(b.dataset.dir)));
    };
    const move = (dir) => {
      const prev = board.join(',');
      if (dir === 'left' || dir === 'right') { for (let r = 0; r < 4; r++) { let row = board.slice(r * 4, r * 4 + 4); if (dir === 'right') row.reverse(); row = slide(row); if (dir === 'right') row.reverse(); board.splice(r * 4, 4, ...row); } }
      else { for (let c = 0; c < 4; c++) { let col = [board[c], board[c + 4], board[c + 8], board[c + 12]]; if (dir === 'down') col.reverse(); col = slide(col); if (dir === 'down') col.reverse(); board[c] = col[0]; board[c + 4] = col[1]; board[c + 8] = col[2]; board[c + 12] = col[3]; } }
      if (board.join(',') !== prev) { addTile(); playSound('click'); }
      draw();
    };
    addTile(); addTile(); draw();
  }
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

window.renderAllModules = function() {
  renderDashboard(); renderPlanner(); renderHabits(); renderStudy();
  renderGoals(); renderAchievements(); renderJournal(); renderExpenses();
};

window.onViewChanged = function(viewName) {
  const shell = document.getElementById('app');
  if (shell) shell.classList.toggle('focus-mode-active', viewName === 'focus');

  if (viewName === 'dashboard') renderDashboard();
  if (viewName === 'planner') renderPlanner();
  if (viewName === 'habits') renderHabits();
  if (viewName === 'focus') applySavedFocusBg();
  if (viewName === 'study') renderStudy();
  if (viewName === 'goals') renderGoals();
  if (viewName === 'analytics') renderAnalytics();
  if (viewName === 'achievements') renderAchievements();
  if (viewName === 'journal') renderJournal();
  if (viewName === 'expenses') renderExpenses();
};

function initModules() {
  // Planner
  document.getElementById('addTaskBtn')?.addEventListener('click', () => {
    const title = document.getElementById('taskInput').value.trim();
    if (!title) return;
    state.tasks.push({ id: Date.now().toString(), title, time: document.getElementById('taskTime').value || '09:00', priority: document.getElementById('taskPriority').value || 'med', done: false });
    document.getElementById('taskInput').value = '';
    saveState(); playSound('click'); renderPlanner(); renderDashboard();
  });
  document.getElementById('exportIcsBtn')?.addEventListener('click', exportICS);

  // Habits
  document.getElementById('addHabitBtn')?.addEventListener('click', () => {
    const name = document.getElementById('habitInput').value.trim();
    if (!name) return;
    state.habits.push({ id: Date.now().toString(), name, streak: 0, doneDate: null });
    document.getElementById('habitInput').value = '';
    saveState(); playSound('click'); renderHabits(); renderDashboard();
  });

  // Focus Room Controls
  document.getElementById('focusBackBtn')?.addEventListener('click', () => navigate('dashboard'));
  document.getElementById('focusMenuBtn')?.addEventListener('click', () => document.getElementById('focusBgSheet').classList.remove('hidden'));
  document.getElementById('closeBgSheet')?.addEventListener('click', () => document.getElementById('focusBgSheet').classList.add('hidden'));

  document.querySelectorAll('.bg-swatch').forEach(btn => {
    btn.addEventListener('click', () => {
      localStorage.removeItem(FOCUS_IMG_KEY);
      localStorage.setItem(FOCUS_BG_KEY, btn.dataset.bg);
      applySavedFocusBg();
      document.getElementById('focusBgSheet').classList.add('hidden');
      showToast('Background updated!');
    });
  });

  document.getElementById('customBgInput')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        localStorage.setItem(FOCUS_IMG_KEY, reader.result);
        applySavedFocusBg();
        document.getElementById('focusBgSheet').classList.add('hidden');
        showToast('Custom photo applied!');
      } catch {
        showToast('Photo too large! Try a smaller image.');
      }
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('clearCustomBg')?.addEventListener('click', () => {
    localStorage.removeItem(FOCUS_IMG_KEY);
    localStorage.setItem(FOCUS_BG_KEY, 'bg-twilight');
    applySavedFocusBg();
    document.getElementById('focusBgSheet').classList.add('hidden');
  });

  document.getElementById('focusTaskPill')?.addEventListener('click', () => {
    const name = prompt('What task are you focusing on?', document.getElementById('focusTaskPill').textContent === 'Select a task...' ? '' : document.getElementById('focusTaskPill').textContent);
    if (name !== null && name.trim()) document.getElementById('focusTaskPill').textContent = name.trim();
  });

  document.getElementById('strictModeBtn')?.addEventListener('click', (e) => {
    strictMode = !strictMode;
    e.currentTarget.classList.toggle('active', strictMode);
    showToast(strictMode ? 'Strict Mode ON (No Pause)' : 'Strict Mode OFF');
  });

  document.getElementById('timerModeBtn')?.addEventListener('click', () => {
    const modes = [25, 5, 15, 50];
    const nextIdx = (modes.indexOf(selectedMins) + 1) % modes.length;
    selectedMins = modes[nextIdx];
    clearInterval(timerInterval); timerRunning = false;
    document.getElementById('timerStartBtn').textContent = '▶ Start Focus';
    document.getElementById('timerModeLabel').textContent = `${selectedMins}m Mode`;
    timerSeconds = selectedMins * 60;
    updateTimerDisplay();
  });

  document.getElementById('fullScreenBtn')?.addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });

  document.getElementById('whiteNoiseBtn')?.addEventListener('click', (e) => {
    const cb = document.getElementById('tickToggle');
    cb.checked = !cb.checked;
    e.currentTarget.classList.toggle('active', cb.checked);
    document.getElementById('noiseLabel').textContent = cb.checked ? 'Tick On' : 'Tick Off';
  });

  document.getElementById('timerStartBtn')?.addEventListener('click', toggleTimer);
  document.getElementById('timerResetBtn')?.addEventListener('click', () => {
    clearInterval(timerInterval); timerRunning = false;
    document.getElementById('timerStartBtn').textContent = '▶ Start Focus';
    timerSeconds = selectedMins * 60;
    updateTimerDisplay();
  });

  // Study, Goals, Rewards, Journal, Expenses, Brain Gym, Notifications
  document.getElementById('addStudyBtn')?.addEventListener('click', () => {
    const subject = document.getElementById('studySubjInput').value.trim();
    if (!subject) return;
    state.study.push({ id: Date.now().toString(), subject, date: document.getElementById('studyDateInput').value || '' });
    document.getElementById('studySubjInput').value = '';
    saveState(); renderStudy();
  });

  document.getElementById('addGoalBtn')?.addEventListener('click', () => {
    const title = document.getElementById('goalInput').value.trim();
    if (!title) return;
    state.goals.push({ id: Date.now().toString(), title, deadline: document.getElementById('goalDeadline').value || '', done: false });
    document.getElementById('goalInput').value = '';
    saveState(); renderGoals();
  });

  document.getElementById('addRewardBtn')?.addEventListener('click', () => {
    const name = document.getElementById('rewardInput').value.trim();
    const cost = Math.max(10, Number(document.getElementById('rewardCost').value) || 100);
    if (!name) return;
    state.rewards.push({ id: Date.now().toString(), name, cost });
    document.getElementById('rewardInput').value = '';
    saveState(); renderAchievements();
  });

  document.querySelectorAll('#moodRow button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#moodRow button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.selectedMood = btn.dataset.mood;
    });
  });

  document.getElementById('saveJournalBtn')?.addEventListener('click', () => {
    const text = document.getElementById('journalText').value.trim();
    if (!text) return;
    state.journal.push({ id: Date.now().toString(), date: todayStr(), mood: state.selectedMood || '🙂', text });
    document.getElementById('journalText').value = '';
    saveState(); addXP(15, 'Journal saved'); renderJournal();
  });
  document.getElementById('lockJournalNow')?.addEventListener('click', () => {
    unlockedVaults.journal = false; navigate('dashboard'); showToast('Journal locked 🔒');
  });

  document.getElementById('addExpBtn')?.addEventListener('click', () => {
    const title = document.getElementById('expTitle').value.trim();
    const amount = Number(document.getElementById('expAmount').value);
    if (!title || !amount || amount <= 0) return;
    state.expenses.push({ id: Date.now().toString(), title, amount, cat: document.getElementById('expCat').value, mode: document.getElementById('expMode').value, date: todayStr() });
    document.getElementById('expTitle').value = ''; document.getElementById('expAmount').value = '';
    saveState(); addXP(10, 'Expense logged'); renderExpenses();
  });
  document.getElementById('maskMoneyBtn')?.addEventListener('click', () => { state.maskMoney = !state.maskMoney; saveState(); renderExpenses(); });
  document.getElementById('lockExpenseNow')?.addEventListener('click', () => { unlockedVaults.expenses = false; navigate('dashboard'); showToast('Expense Tracker locked 🔒'); });

  document.querySelectorAll('[data-game]').forEach(btn => btn.addEventListener('click', () => launchGame(btn.dataset.game)));

  document.getElementById('testAlertBtn')?.addEventListener('click', async () => {
    playSound('complete'); vibrate([60, 40, 60]);
    if ('Notification' in window) {
      if (Notification.permission === 'default') await Notification.requestPermission();
      if (Notification.permission === 'granted') { new Notification('LifeTracker Pro', { body: 'Alerts, sound & vibration are working!' }); return; }
    }
    showToast('Test Alert: Sound & Vibration OK!');
  });

  applySavedFocusBg();
  window.renderAllModules();
  updateTimerDisplay();
}

document.addEventListener('DOMContentLoaded', initModules);
