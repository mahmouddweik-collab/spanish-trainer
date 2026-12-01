// Adaptive engine: level placement, N+1 session mix, spaced review, persistence.
export const MIN_LEVEL = 1, MAX_LEVEL = 6;
const WINDOW = 20, PROMOTE = 0.85, DEMOTE = 0.60;
const SRS_STEPS = [2, 6, 15];        // items until next review after each correct answer
const RECENT = 60;                    // avoid repeating items seen in the last N answers
const KEY = 'sp-trainer-state-v1';

export function newState() {
  return { level: 1, placed: false, counter: 0, history: [], window: [], srs: {}, sessions: 0, lastChange: 0 };
}

function shuffle(arr, rand) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function placementItems(bank, rand = Math.random) {
  const out = [];
  for (let l = MIN_LEVEL; l <= MAX_LEVEL; l++) {
    const pool = shuffle(bank.filter(x => x.level === l), rand);
    const first = pool[0];
    const second = pool.find(x => x.scenario !== first.scenario) || pool[1];
    out.push(first, second);
  }
  return out;
}

// results[i] corresponds to placementItems order (2 per level, ascending).
export function placeFromResults(results) {
  let placed = MIN_LEVEL;
  for (let l = MIN_LEVEL; l <= MAX_LEVEL; l++) {
    const i = (l - 1) * 2;
    const lowerOk = [...Array(l - 1).keys()].every(k => results[k * 2] || results[k * 2 + 1]);
    if (results[i] && results[i + 1] && lowerOk) placed = l;
  }
  return placed;
}

export function record(state, itemId, correct, now = Date.now()) {
  const counter = state.counter + 1;
  const srs = { ...state.srs };
  const entry = srs[itemId];
  if (!correct) srs[itemId] = { due: counter + SRS_STEPS[0], step: 0 };
  else if (entry) {
    const step = entry.step + 1;
    if (step >= SRS_STEPS.length) delete srs[itemId];
    else srs[itemId] = { due: counter + SRS_STEPS[step], step };
  }
  return {
    ...state, counter, srs,
    history: [...state.history, { id: itemId, correct, t: now }].slice(-500),
    window: [...state.window, correct].slice(-WINDOW),
  };
}

// "Mine also works": replay the answer as correct from the state before the miss was recorded.
export function undoMiss(prevState, itemId, now = Date.now()) {
  return record(prevState, itemId, true, now);
}

export function adjustLevel(state) {
  if (state.window.length < WINDOW) return state;
  const rate = state.window.filter(Boolean).length / state.window.length;
  let level = state.level;
  if (rate >= PROMOTE) level = Math.min(MAX_LEVEL, level + 1);
  else if (rate < DEMOTE) level = Math.max(MIN_LEVEL, level - 1);
  if (level === state.level) return state;
  return { ...state, level, window: [], lastChange: level - state.level };
}

// Review slots: the base 10%, growing up to 30% (taken from the current-level share) when a backlog is due.
export function reviewSlots(n, dueCount) {
  const base = n - Math.round(n * 0.7) - Math.round(n * 0.2);
  return Math.max(base, Math.min(dueCount, Math.round(n * 0.3)));
}

export function nextItems(state, bank, n = 10, rand = Math.random, scenario = null) {
  const L = state.level;
  const inFocus = (x) => !scenario || x.scenario === scenario;
  const byId0 = new Map(bank.map(x => [x.id, x]));
  const dueCount = Object.entries(state.srs).filter(([id, v]) => v.due <= state.counter && byId0.has(Number(id)) && inFocus(byId0.get(Number(id)))).length;
  const nUp = Math.round(n * 0.2), nRev = reviewSlots(n, dueCount), nCur = n - nUp - nRev;
  const recent = new Set(state.history.slice(-RECENT).map(h => h.id));
  const used = new Set();
  const byId = new Map(bank.map(x => [x.id, x]));
  const out = [];

  const due = Object.entries(state.srs)
    .filter(([, v]) => v.due <= state.counter)
    .sort((a, b) => a[1].due - b[1].due)
    .map(([id]) => byId.get(Number(id)))
    .filter(x => x && inFocus(x));
  for (const it of due.slice(0, nRev)) { out.push({ ...it, review: true }); used.add(it.id); }

  const take = (level, k) => {
    // Items on the review schedule only come back through the review slot.
    const fits = x => x.level === level && !used.has(x.id) && !(x.id in state.srs) && inFocus(x);
    let pool = shuffle(bank.filter(x => fits(x) && !recent.has(x.id)), rand);
    if (pool.length < k) pool = pool.concat(shuffle(bank.filter(x => fits(x) && recent.has(x.id)), rand));
    const got = pool.slice(0, k);
    got.forEach(x => used.add(x.id));
    return got;
  };
  const up = Math.min(MAX_LEVEL, L + 1);
  const upItems = take(up, nUp);
  const curItems = take(L, nCur + (nRev - (out.length)) + (nUp - upItems.length));
  out.push(...curItems, ...upItems);
  // Thin cells (or a scenario filter) can leave gaps: borrow from neighbouring levels.
  for (const lv of [L - 1, L + 1, L - 2, L + 2]) {
    if (out.length >= n) break;
    if (lv >= MIN_LEVEL && lv <= MAX_LEVEL) out.push(...take(lv, n - out.length));
  }
  return shuffle(out, rand).slice(0, n);
}

export function loadState(storage) {
  try {
    const raw = storage.getItem(KEY);
    storage.setItem(KEY + '-probe', '1');
    const state = raw ? { ...newState(), ...JSON.parse(raw) } : newState();
    return { state, persistent: true };
  } catch {
    return { state: newState(), persistent: false };
  }
}

export function saveState(storage, state) {
  try { storage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}
