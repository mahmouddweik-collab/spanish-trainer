import test from 'node:test';
import assert from 'node:assert/strict';
import { newState, placementItems, placeFromResults, record, adjustLevel, nextItems, loadState, saveState } from '../js/engine.js';

const SC = ['smalltalk','transport','hotel','restaurant','directions','shopping','health','plans'];
const bank = [];
let id = 1;
for (const s of SC) for (let l = 1; l <= 6; l++) for (let k = 0; k < 6; k++) bank.push({ id: id++, scenario: s, level: l, es: 'x'+id, en: 'y'+id });
const seeded = (seed=1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('placement: 12 items, 2 per level', () => {
  const p = placementItems(bank, seeded());
  assert.equal(p.length, 12);
  for (let l = 1; l <= 6; l++) assert.equal(p.filter(x => x.level === l).length, 2);
});
test('placement mapping', () => {
  const r = (n) => Array.from({length:12}, (_,i) => i < n*2);
  assert.equal(placeFromResults(r(0)), 1);
  assert.equal(placeFromResults(r(3)), 3);
  assert.equal(placeFromResults(r(6)), 6);
  // level 4 both right but levels 1-3 all wrong -> stays low
  const odd = [false,false,false,false,false,false,true,true,false,false,false,false];
  assert.equal(placeFromResults(odd), 1);
});
function answer(state, nRight, nTotal) {
  for (let i = 0; i < nTotal; i++) state = record(state, 1000+i, i < nRight, i);
  return adjustLevel(state);
}
test('promotion at 17/20', () => {
  let s = { ...newState(), level: 3 };
  assert.equal(answer(s, 17, 20).level, 4);
});
test('no change at 16/20, demotion at 11/20', () => {
  assert.equal(answer({ ...newState(), level: 3 }, 16, 20).level, 3);
  assert.equal(answer({ ...newState(), level: 3 }, 11, 20).level, 2);
});
test('needs 20 answers', () => {
  assert.equal(answer({ ...newState(), level: 3 }, 10, 10).level, 3);
});
test('bounds', () => {
  assert.equal(answer({ ...newState(), level: 6 }, 20, 20).level, 6);
  assert.equal(answer({ ...newState(), level: 1 }, 0, 20).level, 1);
});
test('mix 7/2/1 with a due review', () => {
  let s = { ...newState(), level: 3, placed: true };
  s = record(s, bank.find(x => x.level === 1).id, false, 0);
  s = { ...s, counter: 10 };
  const items = nextItems(s, bank, 10, seeded(5));
  assert.equal(items.length, 10);
  assert.equal(items.filter(x => x.level === 3 && !x.review).length, 7);
  assert.equal(items.filter(x => x.level === 4).length, 2);
  assert.equal(items.filter(x => x.review).length, 1);
  assert.equal(new Set(items.map(x => x.id)).size, 10);
});
test('level 6 +1 slot clamps to 6; no due review falls back', () => {
  const items = nextItems({ ...newState(), level: 6, placed: true }, bank, 10, seeded(2));
  assert.equal(items.length, 10);
  assert.ok(items.every(x => x.level === 6));
});
test('missed item comes back within 2 sessions', () => {
  let s = { ...newState(), level: 2, placed: true };
  const miss = bank.find(x => x.level === 2);
  s = record(s, miss.id, false, 0);
  let seen = false;
  for (let k = 0; k < 2 && !seen; k++) {
    const items = nextItems(s, bank, 10, seeded(k+9));
    seen = items.some(x => x.id === miss.id);
    for (const it of items) s = record(s, it.id, true, 0);
  }
  assert.ok(seen);
});
test('loadState survives throwing storage', () => {
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  const r = loadState(bad);
  assert.equal(r.persistent, false);
  assert.equal(r.state.level, 1);
  assert.equal(saveState(bad, r.state), false);
});
test('loadState round trip', () => {
  const m = new Map(); const st = { getItem: k => m.get(k) ?? null, setItem: (k,v) => m.set(k,v) };
  assert.equal(saveState(st, { ...newState(), level: 4 }), true);
  const r = loadState(st);
  assert.equal(r.persistent, true); assert.equal(r.state.level, 4);
});
test('review share grows to 30% when many are due', () => {
  let s = { ...newState(), level: 3, placed: true };
  const l1 = bank.filter(x => x.level === 1).slice(0, 5);
  for (const it of l1) s = record(s, it.id, false, 0);
  s = { ...s, counter: 50 };
  const items = nextItems(s, bank, 10, seeded(7));
  assert.equal(items.length, 10);
  assert.equal(items.filter(x => x.review).length, 3);
  assert.equal(items.filter(x => x.level === 4).length, 2);
  assert.equal(items.filter(x => x.level === 3 && !x.review).length, 5);
});
test('reviewSlots reports what a session will take', async () => {
  const { reviewSlots } = await import('../js/engine.js');
  assert.equal(reviewSlots(10, 0), 1);
  assert.equal(reviewSlots(10, 7), 3);
});
test('scenario focus also applies to reviews', () => {
  let s = { ...newState(), level: 3, placed: true };
  const hotelMiss = bank.find(x => x.level === 3 && x.scenario === 'hotel');
  const healthMiss = bank.find(x => x.level === 3 && x.scenario === 'health');
  s = record(s, healthMiss.id, false, 0); s = record(s, hotelMiss.id, false, 0);
  s = { ...s, counter: 50 };
  const items = nextItems(s, bank, 10, seeded(3), 'hotel');
  assert.ok(items.every(x => x.scenario === 'hotel'));
  assert.ok(items.some(x => x.id === hotelMiss.id && x.review));
});
test('items waiting for review are not drawn as new items', () => {
  let s = { ...newState(), level: 2, placed: true };
  const waiting = bank.filter(x => x.level === 2).slice(0, 30);
  for (const w of waiting) s = record(s, w.id, false, 0);   // all scheduled, none due yet (counter 30, due 32+)
  for (let k = 0; k < 5; k++) {
    const items = nextItems({ ...s, history: [] }, bank, 10, seeded(k + 1));
    assert.ok(items.every(x => !s.srs[x.id] || x.review), 'a scheduled item appeared as new');
  }
});
test('undoMiss replays the answer as correct from the earlier state', async () => {
  const { undoMiss } = await import('../js/engine.js');
  let s = { ...newState(), level: 2 };
  const it = bank[0];
  s = record(s, it.id, false, 0); s = record(s, it.id, true, 0);   // step 1, mid-schedule
  const before = s;
  const missed = record(before, it.id, false, 0);
  const undone = undoMiss(before, it.id);
  assert.equal(missed.srs[it.id].step, 0);
  assert.equal(undone.srs[it.id].step, 2);                          // advanced, not graduated or reset
  assert.equal(undone.window[undone.window.length - 1], true);
});
