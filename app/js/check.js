// Answer checking and multiple-choice distractors.
const PUNCT = /[¿¡.,!?;:"“”«»()\-…]/g;

export function light(s) {
  return (s || '').toLowerCase().replace(PUNCT, ' ').replace(/\s+/g, ' ').trim();
}
export function normalize(s) {
  return light(s).normalize('NFD').replace(/[̀-ͯ]/g, '');
}
function lev(a, b) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[b.length];
}

// -> { verdict: 'exact' | 'close' | 'wrong', hint: string|null }
export function checkTyped(answer, target) {
  if (!normalize(answer)) return { verdict: 'wrong', hint: null };
  if (light(answer) === light(target)) return { verdict: 'exact', hint: null };
  const a = normalize(answer), t = normalize(target);
  if (a === t) return { verdict: 'close', hint: 'Right words. Watch the accents (á é í ó ú ñ).' };
  const limit = Math.max(1, Math.round(t.length * 0.15));
  if (lev(a, t) <= limit) return { verdict: 'close', hint: 'Almost. Check the spelling.' };
  return { verdict: 'wrong', hint: null };
}

function shuffle(a, rand) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// k other items with distinct English meanings; prefer same scenario, level within ±1.
export function distractors(item, bank, k = 3, rand = Math.random) {
  const ok = x => x.id !== item.id && x.en !== item.en;
  const tiers = [
    x => x.scenario === item.scenario && Math.abs(x.level - item.level) <= 1,
    x => x.scenario === item.scenario,
    () => true,
  ];
  const out = [], seen = new Set([item.en]);
  for (const tier of tiers) {
    for (const x of shuffle(bank.filter(x => ok(x) && tier(x)), rand)) {
      if (out.length >= k) return out;
      if (!seen.has(x.en)) { seen.add(x.en); out.push(x); }
    }
  }
  return out;
}
