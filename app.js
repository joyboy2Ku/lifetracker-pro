// ==========================================
// LifeTracker Pro - Part 2: Core Engine (app.js)
// ==========================================

const STORAGE_KEY = 'lifetracker_pro_v1';

const RANKS = [
  { name: 'Bronze I', minXP: 0, emblem: '🥉' },
  { name: 'Bronze II', minXP: 250, emblem: '🥉' },
  { name: 'Silver I', minXP: 600, emblem: '🥈' },
  { name: 'Silver II', minXP: 1000, emblem: '🥈' },
  { name: 'Gold I', minXP: 1500, emblem: '🥇' },
  { name: 'Gold II', minXP: 2100, emblem: '🥇' },
  { name: 'Platinum I', minXP: 2800, emblem: '💎' },
  { name: 'Platinum II', minXP: 3600, emblem: '💎' },
  { name: 'Diamond', minXP: 4600, emblem: '🔷' },
  { name: 'Crown', minXP: 5800, emblem: '👑' },
  { name: 'Ace', minXP: 7200, emblem: '🔥' },
  { name: 'Conqueror', minXP: 9000, emblem: '🏆' }
];

const DEFAULT_STATE = {
  xp: 0,
  focusMinutes: 0,
  streak: 0,
  lastActiveDate: null,
  theme: 'dark',
  sound: true,
  vibe: true,
  budget: 5000,
  maskMoney: false,
  selectedMood: '🙂',
  tasks: [],
  habits: [],
  study: [],
  goals: [],
  rewards: [],
  journal: [],
  expenses: [],
  locks: {
    journal: { enabled: false, type: 'pin', hash: null },
    expenses: { enabled: false, type: 'pin', hash: null }
  },
  notifications: { habits: true, study: true, focus: true, goals: true }
};

let state = loadState();
let unlockedVaults = { journal: false, expenses: false };
let activeLockContext = null; // { mode: 'unlock'|'setup', vault: 'journal'|'expenses', targetView }
let audioCtx = null;

// --- Storage Helpers ---
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      locks: {
        journal: { ...DEFAULT_STATE.locks.journal, ...(parsed.locks?.journal || {}) },
        expenses: { ...DEFAULT_STATE.locks.expenses, ...(parsed.locks?.expenses || {}) }
      },
      notifications: { ...DEFAULT_STATE.notifications, ...(parsed.notifications || {}) }
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

// --- Web Audio API (Offline Sounds) ---
function playSound(type = 'click') {
  if (!state.sound) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === 'click') {
      osc.frequency.setValueAtTime(600, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (type === 'tick') {
      osc.frequency.setValueAtTime(900, now);
      gain.gain.setValueAtTime(0.02, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      osc.start(now);
      osc.stop(now + 0.03);
    } else if (type === 'complete') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.1);
      osc.frequency.setValueAtTime(783.99, now + 0.2);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.45);
    } else if (type === 'rankup') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.linearRampToValueAtTime(880, now + 0.35);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.start(now);
      osc.stop(now + 0.55);
    } else if (type === 'error') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(180, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.2);
    }
  } catch {}
}

// --- Haptic Vibration ---
function vibrate(pattern = 30) {
  if (!state.vibe || !navigator.vibrate) return;
  try {
    navigator.vibrate(pattern);
  } catch {}
}

// --- Toast Notification ---
let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
}

// --- XP & Rank System ---
function getCurrentRank(xp = state.xp) {
  let idx = 0;
  for (let i = 0; i < RANKS.length; i++) {
    if (xp >= RANKS[i].minXP) idx = i;
  }
  const current = RANKS[idx];
  const next = RANKS[idx + 1] || null;
  const pct = next
    ? Math.min(100, Math.round(((xp - current.minXP) / (next.minXP - current.minXP)) * 100))
    : 100;
  return { current, next, pct, idx };
}

function addXP(amount, reason = '') {
  const prevRank = getCurrentRank(state.xp).current.name;
  state.xp = Math.max(0, state.xp + amount);

  const today = todayStr();
  if (state.lastActiveDate !== today) {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    state.streak = state.lastActiveDate === yesterday ? state.streak + 1 : 1;
    state.lastActiveDate = today;
  }

  saveState();
  const newRank = getCurrentRank(state.xp).current.name;

  if (newRank !== prevRank && amount > 0) {
    playSound('rankup');
    vibrate([100, 60, 120, 60, 200]);
    showToast(`🎉 RANK UP! ${newRank}`);
  } else if (amount > 0) {
    playSound('complete');
    vibrate(40);
    showToast(reason ? `+${amount} XP • ${reason}` : `+${amount} XP`);
  }
  updateGlobalUI();
}

// --- SHA-256 Hashing for Vault Locks ---
async function hashSecret(secret) {
  const enc = new TextEncoder().encode(secret);
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function openLockModal(mode, vault, targetView = null) {
  activeLockContext = { mode, vault, targetView };
  const modal = document.getElementById('lockModal');
  const title = document.getElementById('lockModalTitle');
  const typeSel = document.getElementById('lockTypeSelect');
  const input = document.getElementById('lockSecretInput');
  const err = document.getElementById('lockError');
  const submitBtn = document.getElementById('lockSubmitBtn');

  err.textContent = '';
  input.value = '';

  const label = vault === 'journal' ? 'Journal' : 'Expense Tracker';
  if (mode === 'setup') {
    title.textContent = `Set ${label} Lock`;
    typeSel.classList.remove('hidden');
    typeSel.value = state.locks[vault].type || 'pin';
    submitBtn.textContent = 'Save Lock';
  } else {
    title.textContent = `Unlock ${label}`;
    typeSel.classList.add('hidden');
    submitBtn.textContent = 'Unlock';
  }

  modal.classList.remove('hidden');
  input.focus();
}

function closeLockModal() {
  document.getElementById('lockModal').classList.add('hidden');
  activeLockContext = null;
}

// --- Navigation & Drawer ---
function navigate(viewName) {
  if (!viewName) return;

  // Vault lock check
  if ((viewName === 'journal' || viewName === 'expenses') &&
      state.locks[viewName].enabled && !unlockedVaults[viewName]) {
    closeDrawer();
    openLockModal('unlock', viewName, viewName);
    return;
  }

  // Auto-lock vaults when switching away
  if (viewName !== 'journal') unlockedVaults.journal = false;
  if (viewName !== 'expenses') unlockedVaults.expenses = false;

  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('[data-nav]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.nav === viewName);
  });

  closeDrawer();
  playSound('click');

  if (typeof window.onViewChanged === 'function') {
    window.onViewChanged(viewName);
  }
  updateGlobalUI();
}

function openDrawer() {
  document.getElementById('sideDrawer').classList.add('open');
  document.getElementById('drawerBackdrop').classList.remove('hidden');
}

function closeDrawer() {
  document.getElementById('sideDrawer').classList.remove('open');
  document.getElementById('drawerBackdrop').classList.add('hidden');
}

// --- Global UI Refresh ---
function updateGlobalUI() {
  const rank = getCurrentRank(state.xp);
  const headerRank = document.getElementById('headerRankText');
  const drawerRank = document.getElementById('drawerRankBadge');
  if (headerRank) headerRank.textContent = rank.current.name;
  if (drawerRank) drawerRank.textContent = `${state.xp} XP`;

  // Lock icons in drawer
  const jIcon = document.getElementById('journalLockIcon');
  const eIcon = document.getElementById('expenseLockIcon');
  if (jIcon) jIcon.textContent = state.locks.journal.enabled ? (unlockedVaults.journal ? '🔓' : '🔒') : '⚪';
  if (eIcon) eIcon.textContent = state.locks.expenses.enabled ? (unlockedVaults.expenses ? '🔓' : '🔒') : '⚪';

  // Theme
  document.documentElement.setAttribute('data-theme', state.theme);
  const themeToggle = document.getElementById('themeToggle');
  if (themeToggle) themeToggle.checked = state.theme === 'light';
}

// --- Init Core Listeners ---
function initCore() {
  // Dates
  const nowStr = new Date().toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
  });
  const cd = document.getElementById('currentDate');
  const dd = document.getElementById('drawerDate');
  if (cd) cd.textContent = nowStr;
  if (dd) dd.textContent = nowStr;

  // Drawer open/close
  document.getElementById('menuBtn')?.addEventListener('click', openDrawer);
  document.getElementById('drawerBackdrop')?.addEventListener('click', closeDrawer);

  // All nav buttons
  document.querySelectorAll('[data-nav]').forEach(btn => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });

  // Lock Modal Submit / Cancel
  document.getElementById('lockCancelBtn')?.addEventListener('click', closeLockModal);
  document.getElementById('lockSubmitBtn')?.addEventListener('click', async () => {
    if (!activeLockContext) return;
    const secret = document.getElementById('lockSecretInput').value.trim();
    const err = document.getElementById('lockError');
    if (!secret) {
      err.textContent = 'Please enter a lock value.';
      playSound('error');
      return;
    }
    const hashed = await hashSecret(secret);
    const { mode, vault, targetView } = activeLockContext;

    if (mode === 'setup') {
      state.locks[vault] = {
        enabled: true,
        type: document.getElementById('lockTypeSelect').value,
        hash: hashed
      };
      saveState();
      closeLockModal();
      updateGlobalUI();
      showToast(`${vault === 'journal' ? 'Journal' : 'Expense'} Lock Enabled 🔒`);
    } else {
      if (hashed === state.locks[vault].hash) {
        unlockedVaults[vault] = true;
        closeLockModal();
        playSound('complete');
        vibrate(40);
        navigate(targetView);
      } else {
        err.textContent = 'Incorrect PIN / Password / Pattern!';
        playSound('error');
        vibrate([80, 40, 80]);
      }
    }
  });

  // Settings Toggles
  const themeToggle = document.getElementById('themeToggle');
  if (themeToggle) {
    themeToggle.checked = state.theme === 'light';
    themeToggle.addEventListener('change', (e) => {
      state.theme = e.target.checked ? 'light' : 'dark';
      saveState();
      updateGlobalUI();
    });
  }

  const soundToggle = document.getElementById('soundToggle');
  if (soundToggle) {
    soundToggle.checked = state.sound;
    soundToggle.addEventListener('change', (e) => {
      state.sound = e.target.checked;
      saveState();
    });
  }

  const vibeToggle = document.getElementById('vibeToggle');
  if (vibeToggle) {
    vibeToggle.checked = state.vibe;
    vibeToggle.addEventListener('change', (e) => {
      state.vibe = e.target.checked;
      saveState();
      if (state.vibe) vibrate(35);
    });
  }

  const budgetInput = document.getElementById('budgetInput');
  if (budgetInput) {
    budgetInput.value = state.budget;
    budgetInput.addEventListener('change', (e) => {
      state.budget = Math.max(100, Number(e.target.value) || 5000);
      saveState();
      if (typeof window.renderExpenses === 'function') window.renderExpenses();
    });
  }

  // Vault Lock Setup Buttons
  document.getElementById('setupJournalLockBtn')?.addEventListener('click', () => openLockModal('setup', 'journal'));
  document.getElementById('setupExpenseLockBtn')?.addEventListener('click', () => openLockModal('setup', 'expenses'));

  // Export JSON Backup
  document.getElementById('exportJsonBtn')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifetracker-backup-${todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup exported!');
  });

  // Import JSON Backup
  document.getElementById('importJsonInput')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(reader.result);
        state = { ...structuredClone(DEFAULT_STATE), ...imported };
        saveState();
        updateGlobalUI();
        if (typeof window.renderAllModules === 'function') window.renderAllModules();
        showToast('Backup restored!');
      } catch {
        showToast('Invalid JSON file.');
      }
    };
    reader.readAsText(file);
  });

  // Double-Confirm Reset Application
  document.getElementById('resetAppBtn')?.addEventListener('click', () => {
    const check = prompt('Type RESET to erase all local data:');
    if (check === 'RESET') {
      localStorage.removeItem(STORAGE_KEY);
      state = structuredClone(DEFAULT_STATE);
      unlockedVaults = { journal: false, expenses: false };
      saveState();
      updateGlobalUI();
      if (typeof window.renderAllModules === 'function') window.renderAllModules();
      showToast('App reset complete.');
    }
  });

  // Register Service Worker (for PWA on GitHub Pages)
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  updateGlobalUI();
}

document.addEventListener('DOMContentLoaded', initCore);
