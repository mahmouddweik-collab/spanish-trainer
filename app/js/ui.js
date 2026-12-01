// Pasaporte Español: UI, screens and exercise flow.
import { newState, placementItems, placeFromResults, record, adjustLevel, nextItems, loadState, saveState, reviewSlots, undoMiss } from './engine.js';
import { checkTyped, distractors, matchChoice, vocabulary } from './check.js';
import { playClip, speak } from './voice.js';
import { makeClipResolver } from './packs.js';
const clipUrl = makeClipResolver((u) => fetch(u), (blob) => URL.createObjectURL(blob));

const SCEN = {
  smalltalk: ['Small talk', 'Charla'], transport: ['Transport', 'Transporte'], hotel: ['Hotel', 'Hotel'],
  restaurant: ['Food & drink', 'Restaurante'], directions: ['Directions', 'Direcciones'], shopping: ['Shopping & prices', 'Compras'],
  health: ['Health & emergencies', 'Salud'], plans: ['Making plans', 'Planes'],
};
const CEFR = { 1: 'A2', 2: 'A2+', 3: 'B1−', 4: 'B1', 5: 'B1+', 6: 'B2' };
const SPEAKER = { chile: '🇨🇱 Chile · human', spain: '🇪🇸 Spain · human' };

// ---------- tiny DOM helper (strings are always text, never markup) ----------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}
const ICON = {
  play: 'M8 5v14l11-7z', slow: 'M13 3a9 9 0 1 0 9 9h-2a7 7 0 1 1-7-7V3zm-1 5v5l4 2 .8-1.4-3.3-1.8V8z',
  mic: 'M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1a7 7 0 0 0 6-6.9z',
};
const svg = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); return s; };
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------- app state & persistence ----------
const safeStorage = { getItem: k => window.localStorage.getItem(k), setItem: (k, v) => window.localStorage.setItem(k, v) };
const A = { bank: [], dialogues: [], state: newState(), persistent: false, cloud: null, slow: false, focus: null, caps: {} };
let saving = Promise.resolve();
function persist() {
  A.state = { ...A.state, updated: Date.now() };
  saveState(safeStorage, A.state);
  if (A.cloud) {
    const snapshot = JSON.stringify(A.state);
    saving = saving.then(() => A.cloud && A.cloud.set({ state: snapshot })).catch(() => { A.cloud = null; A.cloudFailed = true; renderSaveNote(); });
  }
}
async function initCapabilities() {
  const use = (n) => (window.claude && typeof window.claude.use === 'function') ? window.claude.use(n).catch(() => null) : Promise.resolve(null);
  const [db, user, dictation, tts] = await Promise.all([use('db'), use('user'), use('dictation'), use('tts')]);
  A.caps = { dictation, tts };
  if (db && user) {
    try {
      const id = await user.id();
      const ref = db.collection('data/users/' + id).doc('progress');
      const snap = await Promise.race([ref.get(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))]);
      if (snap.exists && snap.data()?.state) {
        const remote = { ...newState(), ...JSON.parse(snap.data().state) };
        if ((remote.updated || 0) > (A.state.updated || 0)) { A.state = remote; saveState(safeStorage, remote); if (A.screen === 'home' || A.screen === 'welcome') route(); }
      }
      A.cloud = ref;
      if (A.screen === 'home') route();
    } catch { /* stay on browser storage */ }
  }
}

// ---------- audio ----------
async function speakEs(text) {
  const rate = A.slow ? 0.75 : 1;
  try { return await speak(text, { rate }); }
  catch (e) {
    if (A.caps.tts && !isSilentError(e)) return A.caps.tts.speak(text, { language: 'es-MX', rate: Math.max(0.7, rate) });
    throw e;
  }
}
// Speech that the browser blocked or that we cancelled ourselves is not a missing voice.
const isSilentError = (e) => !!e && (e.name === 'NotAllowedError' || ['not-allowed', 'interrupted', 'canceled'].includes(e.error));
function audioRow({ item, text, autoplay = false, onAudioFail = null }) {
  let human = !!item && item.speaker in SPEAKER;
  const spoken = text || (item && item.es);
  const badge = h('span', { class: 'badge ' + (human ? item.speaker : 'tts'), text: human ? SPEAKER[item.speaker] : '🤖 Computer voice' });
  let label = { cls: badge.className, text: badge.textContent };
  const setBadge = (cls, t, keep = true) => { badge.className = cls; badge.textContent = t; if (keep) label = { cls, text: t }; };
  const play = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Play audio' }, svg(ICON.play), 'Play');
  const slow = h('button', { class: 'icon-btn', type: 'button', 'aria-pressed': String(A.slow), title: 'Play at 0.75× speed' }, svg(ICON.slow), '0.75×');
  const row = h('div', { class: 'row' }, play, slow, h('span', { class: 'spacer' }), badge);
  const go = () => {
    const p = human
      ? clipUrl(item).then(url => playClip(url, { rate: A.slow ? 0.75 : 1 })).catch((e) => {
          if (isSilentError(e)) throw e;
          human = false; // recording missing: use the computer voice from now on
          setBadge('badge tts', '🤖 Computer voice · recording unavailable');
          return speakEs(spoken);
        })
      : speakEs(spoken);
    p.then(() => setBadge(label.cls, label.text)).catch((e) => {
      if (isSilentError(e)) return; // autoplay blocked: wait for a tap
      setBadge('badge err', item && item.speaker in SPEAKER ? 'Audio unavailable' : 'No Spanish voice here · read the text', false);
      if (onAudioFail) { const f = onAudioFail; onAudioFail = null; f(); }
    });
  };
  play.addEventListener('click', go);
  slow.addEventListener('click', () => { A.slow = !A.slow; slow.setAttribute('aria-pressed', String(A.slow)); go(); });
  if (autoplay) setTimeout(go, 150);
  return row;
}

// ---------- speech input ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let dictHandlers = null;
let activeStop = null;   // stops whatever microphone session is running
function stopListening() {
  if (activeStop) { const f = activeStop; activeStop = null; try { f(); } catch {} }
  if (dictHandlers) { dictHandlers.forEach(u => u()); dictHandlers = null; }
}
function micButton(onText) {
  const d = A.caps.dictation;
  if (!d && !SR) return null;
  const btn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Answer by speaking' }, svg(ICON.mic), 'Say it');
  let listening = false;
  const setUi = (on) => { listening = on; btn.classList.toggle('rec', on); btn.lastChild.textContent = on ? 'Stop' : 'Say it'; };
  btn.addEventListener('click', () => {
    if (d) {
      if (listening) { d.stop().catch(() => {}); return; }
      stopListening();
      activeStop = () => d.stop().catch(() => {});
      dictHandlers = [
        d.onFinal(({ text }) => onText(text, true)),
        d.onPartial(({ text }) => onText(text, false)),
        d.onState(({ state }) => setUi(state === 'listening' || state === 'starting')),
      ];
      d.start({ language: 'es-MX' }).catch((e) => {
        setUi(false);
        if (e && (e.code === 'not_granted' || e.code === 'unavailable')) btn.remove();
      });
      return;
    }
    if (listening) return;
    try {
      const rec = new SR(); rec.lang = 'es-419'; rec.interimResults = true; rec.maxAlternatives = 1;
      rec.onresult = (ev) => { const r = ev.results[ev.results.length - 1]; onText(r[0].transcript, r.isFinal); };
      rec.onend = () => setUi(false);
      rec.onerror = () => { setUi(false); btn.remove(); };
      stopListening();
      activeStop = () => rec.abort();
      rec.start(); setUi(true);
    } catch { btn.remove(); }
  });
  return btn;
}

// ---------- screens ----------
const app = () => document.getElementById('app');
function saveNoteText() {
  if (A.cloud) return null;
  if (A.cloudFailed) return A.persistent ? 'Saving to your Claude account failed. Progress is saved in this browser for now.' : 'Saving failed. Progress resets when you close the page.';
  return A.persistent ? null : 'Progress can\'t be saved in this view. It resets when you close the page.';
}
function renderSaveNote() {
  const old = document.getElementById('save-note'); if (old) old.remove();
  const t = saveNoteText(); if (!t) return;
  const header = app().querySelector('header.top');
  if (header) header.after(h('p', { class: 'note', id: 'save-note', role: 'status', text: t }));
}
function frame(...content) {
  stopListening();
  const root = app(); root.replaceChildren();
  const levelInfo = A.state.placed ? h('span', { class: 'cefr', text: `Level ${A.state.level} · ${CEFR[A.state.level]}` }) : null;
  root.append(h('header', { class: 'top' }, h('button', { class: 'brand', type: 'button', onclick: () => go('home') }, 'Pasaporte ', h('span', { text: 'Español' })), h('span', { class: 'spacer' }), levelInfo), ...content);
  renderSaveNote();
  window.scrollTo(0, 0);
}
function levelBar(level) {
  return h('div', { class: 'levelbar', 'aria-label': `Level ${level} of 6` }, [1, 2, 3, 4, 5, 6].map(l => h('i', { class: l <= level ? 'on' : (l === level + 1 ? 'next' : '') })));
}
function go(screen) { A.screen = screen; route(); }
function route() {
  if (!A.state.placed && A.screen !== 'placement' && A.screen !== 'credits') A.screen = 'welcome';
  ({ welcome, placement, home, session: runSession, credits }[A.screen] || home)();
}

function welcome() {
  frame(h('section', { class: 'hero' },
    h('p', { class: 'label', text: 'Bienvenido · Welcome' }),
    h('h1', { text: 'Spanish for the road, one step above where you are.' }),
    h('p', { text: 'You already get by in basic conversation. This trainer finds your level with 12 quick questions, then keeps most practice at that level and a little above it, so it always stretches you without losing you.' }),
    h('p', { class: 'muted', text: 'Recordings are real people from Chile and Spain. Where a Spain-only word shows up, you\'ll see the Latin American word next to it.' }),
    h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => go('placement') }, 'Find my level'), h('button', { class: 'btn ghost', type: 'button', onclick: () => go('credits') }, 'About the recordings')),
  ));
}

function placement() {
  const items = placementItems(A.bank);
  const results = [];
  let i = 0;
  const step = () => {
    if (i >= items.length) {
      const level = placeFromResults(results);
      A.state = { ...newState(), ...A.state, level, placed: true, window: [] };
      persist();
      return placedScreen(level, results.filter(Boolean).length);
    }
    const item = items[i];
    const type = i % 2 ? 'read' : 'listen';
    frame(
      h('div', { class: 'stack' }, h('p', { class: 'label', text: `Placement · ${i + 1} of ${items.length}` }), progressBar(items.length, i, results)),
      mcTicket(item, type, (ok) => { results.push(ok); }, () => { i++; step(); }, { placement: true }),
    );
  };
  step();
}
function placedScreen(level, right) {
  frame(h('section', { class: 'hero' },
    h('p', { class: 'label', text: `${right} of 12 right` }),
    h('h1', { text: `You start at level ${level} (${CEFR[level]}).` }),
    levelBar(level),
    h('p', { text: `Each session gives you about 7 sentences at level ${level}, 2 at level ${Math.min(6, level + 1)} and 1 review of something you missed earlier. Get 17 of your last 20 right and you move up. Drop below 12 and you move down.` }),
    h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => go('session') }, 'Start first session'), h('button', { class: 'btn ghost', type: 'button', onclick: () => go('home') }, 'Home')),
  ));
}

function home() {
  const s = A.state;
  const recent = s.window.length ? Math.round(100 * s.window.filter(Boolean).length / s.window.length) : null;
  const due = Object.values(s.srs).filter(v => v.due <= s.counter).length;
  const nextIsRoleplay = (s.sessions + 1) % 3 === 0;
  const scen = h('div', { class: 'scenarios' },
    h('button', { class: 'sc', type: 'button', 'aria-pressed': String(!A.focus), onclick: () => { A.focus = null; home(); } }, h('b', { text: 'Mix of everything' }), h('span', { text: 'All 8 situations' })),
    Object.entries(SCEN).map(([k, [en, es]]) => h('button', { class: 'sc', type: 'button', 'aria-pressed': String(A.focus === k), onclick: () => { A.focus = k; home(); } }, h('b', { text: es }), h('span', { text: en }))));
  frame(
    h('section', { class: 'hero' },
      h('div', { class: 'row' }, h('p', { class: 'label', text: `Level ${s.level} of 6 · ${CEFR[s.level]}` }), h('span', { class: 'spacer' }), s.lastChange ? h('span', { class: 'badge ' + (s.lastChange > 0 ? 'chile' : 'tts'), text: s.lastChange > 0 ? 'Moved up' : 'Eased off' }) : null),
      levelBar(s.level),
      h('h2', { text: nextIsRoleplay ? 'Next: a session ending in a role-play conversation' : 'Next: a 12-ticket session' }),
      h('p', { class: 'muted', text: `Mostly level ${s.level}, some level ${Math.min(6, s.level + 1)}${due ? `, plus ${Math.min(due, reviewSlots(10, due))} of your ${due} due review${due > 1 ? 's' : ''}` : ''}${A.focus ? `, focused on ${SCEN[A.focus][0].toLowerCase()}` : ''}.` }),
      h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => go('session') }, 'Start session')),
    ),
    h('div', { class: 'stats' },
      h('div', { class: 'stat' }, h('span', { class: 'label', text: 'Sessions' }), h('b', { text: String(s.sessions) })),
      h('div', { class: 'stat' }, h('span', { class: 'label', text: 'Recent accuracy' }), h('b', { text: recent == null ? '–' : recent + '%' })),
      h('div', { class: 'stat' }, h('span', { class: 'label', text: 'Reviews due' }), h('b', { text: String(due) })),
    ),
    h('div', { class: 'stack' }, h('h3', { text: 'Focus on a situation' }), scen),
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => go('placement') }, 'Retake placement'),
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => go('credits') }, 'About the recordings')),
    saveNoteText() ? null : h('p', { class: 'muted toast', text: A.cloud ? 'Progress is saved to your Claude account.' : 'Progress is saved in this browser.' }),
  );
}

function progressBar(n, i, results) {
  return h('div', { class: 'progress' }, Array.from({ length: n }, (_, k) => h('i', { class: k < results.length ? (results[k] ? 'done' : 'miss') : (k === i ? 'cur' : '') })));
}

// ---------- exercises ----------
function wordsOf(es) { return es.split(/\s+/).length; }
function exerciseType(item, k) {
  const cycle = ['listen', 'say', 'read', 'dictation'];
  let t = cycle[(k + A.state.sessions) % cycle.length];
  if (t === 'dictation' && wordsOf(item.es) > 10) t = 'listen';
  return t;
}
function latamNote(item) {
  return item.latam ? h('p', { class: 'note' }, h('b', { text: 'In Latin America: ' }), item.latam) : null;
}
function reveal(item) {
  return h('div', { class: 'stack' }, h('p', { class: 'es', lang: 'es', text: item.es }), h('p', { class: 'en', text: item.en }), latamNote(item));
}
function nextButton(onNext, label = 'Continue') {
  const b = h('button', { class: 'btn', type: 'button', onclick: onNext }, label);
  setTimeout(() => b.focus(), 0);
  return b;
}

// listen | read: multiple choice of English meaning
function mcTicket(item, type, onResult, onNext, opts = {}) {
  const options = shuffle([item, ...distractors(item, A.bank, 3)]);
  const stub = h('div', { class: 'stub' });
  const esLine = h('p', { class: 'es' + (type === 'listen' ? ' hidden-text' : ''), lang: 'es', text: item.es, 'aria-hidden': type === 'listen' ? 'true' : null });
  const buttons = options.map(o => h('button', { class: 'choice', type: 'button', text: o.en }));
  buttons.forEach((b, idx) => b.addEventListener('click', () => {
    const ok = options[idx].id === item.id;
    buttons.forEach((x, j) => { x.disabled = true; if (options[j].id === item.id) x.classList.add('right'); });
    if (!ok) b.classList.add('wrong');
    esLine.classList.remove('hidden-text'); esLine.removeAttribute('aria-hidden');
    onResult(ok);
    stub.replaceChildren(h('div', { class: 'feedback ' + (ok ? 'good' : 'bad') }, h('b', { text: ok ? '¡Correcto!' : 'Not quite.' }), h('span', { text: `“${item.es}” means “${item.en}”.` })), latamNote(item), type === 'read' && !opts.placement ? audioRow({ item }) : null, nextButton(onNext));
  }));
  stub.append(h('p', { class: 'label', text: 'Choose the meaning' }), h('div', { class: 'choices' }, buttons));
  return h('article', { class: 'ticket' },
    h('div', { class: 'main' },
      h('p', { class: 'label', text: (type === 'listen' ? 'Listen' : 'Read') + ' · ' + SCEN[item.scenario][0] + (item.review ? ' · review' : '') }),
      type === 'listen' ? audioRow({ item, autoplay: true, onAudioFail: () => { esLine.classList.remove('hidden-text'); esLine.removeAttribute('aria-hidden'); } }) : null,
      esLine),
    stub);
}

// dictation | say: typed (or spoken) answer
function typedTicket(item, type, onResult, onNext) {
  const input = h('input', { type: 'text', id: 'answer-' + item.id, lang: 'es', autocomplete: 'off', autocapitalize: 'sentences', spellcheck: 'false', placeholder: type === 'say' ? 'Escribe o di la frase en español' : 'Escribe lo que oyes' });
  const stub = h('div', { class: 'stub' });
  const check = h('button', { class: 'btn', type: 'button' }, 'Check');
  const mic = type === 'say' ? micButton((text, final) => { input.value = text; if (final) check.focus(); }) : null;
  let done = false;
  const finish = (ok, verdictBox) => {
    done = true; onResult(ok);
    input.disabled = true;
    stub.replaceChildren(verdictBox, reveal(item), audioRow({ item, autoplay: true }), nextButton(onNext));
  };
  const submit = () => {
    if (done) return;
    if (!input.value.trim()) { input.focus(); return; }
    const r = checkTyped(input.value, item.es, A.vocab);
    const ok = r.verdict !== 'wrong';
    const box = h('div', { class: 'feedback ' + (r.verdict === 'exact' ? 'good' : r.verdict === 'close' ? 'close' : 'bad') },
      h('b', { text: r.verdict === 'exact' ? '¡Perfecto!' : r.verdict === 'close' ? 'Close enough. Counted as right.' : 'Not this time.' }),
      r.hint ? h('span', { text: r.hint }) : null,
      h('span', { class: 'muted', text: 'You wrote: ' + input.value }));
    if (!ok && type === 'say') {
      box.append(h('button', { class: 'btn ghost small', type: 'button', onclick: (e) => { e.target.remove(); if (A.beforeAnswer) A.state = undoMiss(A.beforeAnswer, item.id); A.sessionResults[A.sessionResults.length - 1] = true; persist(); box.className = 'feedback good'; box.firstChild.textContent = 'Counted as right. There\'s often more than one way to say it.'; } }, 'Mine also works. Count it.'));
    }
    finish(ok, box);
  };
  check.addEventListener('click', submit);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  stub.append(input, h('div', { class: 'row' }, check, mic, h('button', { class: 'btn ghost small', type: 'button', onclick: () => { input.value = ''; finish(false, h('div', { class: 'feedback bad' }, h('b', { text: 'Here it is.' }))); } }, 'Show me')));
  setTimeout(() => input.focus({ preventScroll: true }), 50);
  const swapToRead = () => { if (!done && article.isConnected) article.replaceWith(mcTicket(item, 'read', onResult, onNext)); };
  const article = h('article', { class: 'ticket' },
    h('div', { class: 'main' },
      h('p', { class: 'label', text: (type === 'say' ? 'Say it in Spanish' : 'Listen and type') + ' · ' + SCEN[item.scenario][0] + (item.review ? ' · review' : '') }),
      type === 'say' ? h('p', { class: 'es', text: item.en }) : audioRow({ item, autoplay: true, onAudioFail: swapToRead }),
      type === 'say' ? h('p', { class: 'muted', text: 'Type or speak your answer, then hear a native speaker say it.' }) : null),
    stub);
  return article;
}
// reply: choose a natural reply to a line from a dialogue (computer voice)
function replyTicket(turn, dlg, onResult, onNext) {
  const options = shuffle(turn.choices);
  const stub = h('div', { class: 'stub' });
  const buttons = options.map(c => h('button', { class: 'choice', type: 'button', lang: 'es', text: c.es }));
  buttons.forEach((b, i) => b.addEventListener('click', () => {
    const c = options[i];
    buttons.forEach((x, j) => { x.disabled = true; if (options[j].ok) x.classList.add('right'); });
    if (!c.ok) b.classList.add('wrong');
    const right = options.find(o => o.ok);
    onResult(c.ok);
    stub.replaceChildren(h('div', { class: 'feedback ' + (c.ok ? 'good' : 'bad') }, h('b', { text: c.ok ? '¡Eso es!' : 'That doesn\'t fit.' }), c.why ? h('span', { text: c.why }) : null, h('span', { text: `Natural reply: “${right.es}” (${right.en})` })), audioRow({ text: right.es }), nextButton(onNext));
  }));
  stub.append(h('p', { class: 'label', text: 'Pick the most natural reply' }), h('div', { class: 'choices' }, buttons));
  return h('article', { class: 'ticket' },
    h('div', { class: 'main' },
      h('p', { class: 'label', text: 'Conversation · ' + dlg.title_en }),
      h('p', { class: 'muted', text: dlg.setting_en }),
      audioRow({ text: turn.npc_es, autoplay: true }),
      h('div', { class: 'bubble' }, h('span', { lang: 'es', text: turn.npc_es }), h('span', { class: 'en', text: turn.npc_en }))),
    stub);
}

function dialoguesFor(level) {
  const target = level <= 3 ? 2 : 5;
  const pool = A.dialogues.filter(d => d.level === target && (!A.focus || d.scenario === A.focus));
  return pool.length ? pool : A.dialogues.filter(d => d.level === target);
}

// ---------- session ----------
function runSession() {
  const s0 = A.state;
  const items = nextItems(s0, A.bank, 10, Math.random, A.focus);
  const ds = dialoguesFor(s0.level);
  const turns = shuffle(ds.flatMap(d => d.turns.map(t => ({ t, d })))).slice(0, 2);
  const queue = items.map((it, k) => ({ kind: 'item', it, type: exerciseType(it, k) }));
  queue.splice(4, 0, { kind: 'reply', ...turns[0] }); queue.splice(9, 0, { kind: 'reply', ...turns[1] });
  const roleplay = (s0.sessions + 1) % 3 === 0 ? shuffle(ds)[0] : null;
  const missed = [];
  A.sessionResults = [];
  const startLevel = s0.level;
  let i = 0;
  const step = () => {
    if (i >= queue.length) return roleplay ? roleplayScreen(roleplay, () => summary(startLevel, missed)) : summary(startLevel, missed);
    const q = queue[i];
    const onResult = (ok) => {
      A.sessionResults.push(ok);
      if (q.kind === 'item') { A.beforeAnswer = A.state; A.state = record(A.state, q.it.id, ok); if (!ok) missed.push(q.it); }
    };
    const onNext = () => {
      if (q.kind === 'item' && missed.includes(q.it) && A.sessionResults[i] === true) missed.splice(missed.indexOf(q.it), 1);
      persist(); i++; step();
    };
    const head = h('div', { class: 'stack' }, h('p', { class: 'label', text: `Session ${A.state.sessions + 1} · ticket ${i + 1} of ${queue.length}` }), progressBar(queue.length, i, A.sessionResults));
    const card = q.kind === 'reply' ? replyTicket(q.t, q.d, onResult, onNext)
      : (q.type === 'listen' || q.type === 'read') ? mcTicket(q.it, q.type, onResult, onNext)
      : typedTicket(q.it, q.type, onResult, onNext);
    frame(head, card);
  };
  step();
}

function roleplayScreen(dlg, onDone) {
  let t = 0;
  const log = h('div', { class: 'stack' });
  const area = h('div', { class: 'stack' });
  const stepTurn = () => {
    if (t >= dlg.turns.length) {
      area.replaceChildren(h('div', { class: 'feedback good' }, h('b', { text: '¡Conversación completa!' }), h('span', { text: 'You got through the whole exchange.' })), nextButton(onDone, 'See session results'));
      return;
    }
    const turn = dlg.turns[t];
    log.append(h('div', { class: 'bubble' }, h('span', { lang: 'es', text: turn.npc_es }), h('span', { class: 'en', text: turn.npc_en })));
    const options = shuffle(turn.choices);
    const why = h('div');
    const buttons = options.map(c => h('button', { class: 'choice', type: 'button', lang: 'es', text: c.es }));
    const heard = h('p', { class: 'muted', 'aria-live': 'polite' });
    const mic = micButton((text, final) => {
      heard.textContent = 'Heard: ' + text;
      if (!final) return;
      const idx = matchChoice(text, options);
      if (idx < 0 || buttons[idx].disabled) { why.replaceChildren(h('div', { class: 'feedback bad' }, h('b', { text: 'That didn\'t match a reply.' }), h('span', { text: 'Try again, or tap one of the replies.' }))); return; }
      buttons[idx].click();
    });
    buttons.forEach((b, i) => b.addEventListener('click', () => {
      const c = options[i];
      if (!c.ok) { b.classList.add('wrong'); b.disabled = true; why.replaceChildren(h('div', { class: 'feedback bad' }, h('b', { text: 'Try another.' }), h('span', { text: c.why || '' }))); return; }
      log.append(h('div', { class: 'bubble me' }, h('span', { lang: 'es', text: c.es }), h('span', { class: 'en', text: c.en })));
      Promise.race([speakEs(c.es).catch(() => {}), new Promise(r => setTimeout(r, 6000))]).then(() => { t++; stepTurn(); });
    }));
    stopListening();
    area.replaceChildren(audioRow({ text: turn.npc_es, autoplay: true }), h('div', { class: 'row' }, h('p', { class: 'label', text: mic ? 'Your reply: tap or say it' : 'Your reply' }), h('span', { class: 'spacer' }), mic), h('div', { class: 'choices' }, buttons), heard, why);
  };
  frame(
    h('article', { class: 'ticket' },
      h('div', { class: 'main' }, h('p', { class: 'label', text: 'Role-play · ' + SCEN[dlg.scenario][0] }), h('h2', { lang: 'es', text: dlg.title }), h('p', { class: 'muted', text: dlg.setting_en }), log),
      h('div', { class: 'stub' }, area)),
  );
  stepTurn();
}

function summary(startLevel, missed) {
  A.state = adjustLevel({ ...A.state, sessions: A.state.sessions + 1 });
  if (A.state.level === startLevel) A.state = { ...A.state, lastChange: 0 };
  persist();
  const right = A.sessionResults.filter(Boolean).length, n = A.sessionResults.length;
  const lv = A.state.level;
  const msg = lv > startLevel ? `You moved up to level ${lv} (${CEFR[lv]}). The new “+1” is level ${Math.min(6, lv + 1)}.`
    : lv < startLevel ? `Level ${lv} for now, to rebuild confidence. You'll move back up with 17 of 20 right.`
    : A.state.window.length < 20 ? `${20 - A.state.window.length} more answers before your level is re-checked.`
    : `Staying at level ${lv}. Recent accuracy ${Math.round(100 * A.state.window.filter(Boolean).length / A.state.window.length)}%.`;
  frame(
    h('section', { class: 'hero' },
      h('p', { class: 'label', text: `Session ${A.state.sessions} complete` }),
      h('h1', { text: `${right} of ${n} right` }),
      levelBar(lv),
      h('p', { text: msg }),
      h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => go('session') }, 'Next session'), h('button', { class: 'btn ghost', type: 'button', onclick: () => go('home') }, 'Home'))),
    missed.length ? h('section', { class: 'stack' }, h('h3', { text: 'Coming back for review' }),
      missed.map(m => h('article', { class: 'ticket' }, h('div', { class: 'main' }, reveal(m), audioRow({ item: m }))))) : null,
  );
}

function credits() {
  const n = { chile: A.bank.filter(b => b.speaker === 'chile').length, spain: A.bank.filter(b => b.speaker === 'spain').length };
  frame(h('section', { class: 'hero' },
    h('p', { class: 'label', text: 'About the recordings' }),
    h('h2', { text: 'Real voices from Tatoeba' }),
    h('p', { text: `Every sentence recording comes from Tatoeba, a free collection of sentences and translations recorded by volunteers. This trainer uses ${n.chile} recordings by marcelostockle (Chile) and ${n.spain} by arh (Spain). Where both recorded a sentence, the Chilean one is used.` }),
    h('ul', { class: 'credits' },
      h('li', {}, 'Sentences and translations: ', h('a', { href: 'https://tatoeba.org', target: '_blank', rel: 'noopener', text: 'tatoeba.org' }), ', CC BY 2.0 FR'),
      h('li', {}, 'Audio by ', h('a', { href: 'https://tatoeba.org/en/user/profile/marcelostockle', target: '_blank', rel: 'noopener', text: 'marcelostockle' }), ', CC BY-NC 4.0'),
      h('li', {}, 'Audio by ', h('a', { href: 'https://tatoeba.org/en/user/profile/arh', target: '_blank', rel: 'noopener', text: 'arh' }), ', CC BY-NC-ND 3.0')),
    h('p', { class: 'muted', text: 'Role-play conversations were written for this trainer in Latin American Spanish and are read by your device\'s Spanish computer voice, always labeled 🤖.' }),
    h('div', { class: 'row' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => go(A.state.placed ? 'home' : 'welcome') }, 'Back'))));
}

// ---------- boot ----------
async function boot() {
  const loaded = loadState(safeStorage);
  A.state = loaded.state; A.persistent = loaded.persistent;
  try {
    const [bank, dialogues] = await Promise.all([fetch('data/bank.json').then(r => r.json()), fetch('data/dialogues.json').then(r => r.json())]);
    A.bank = bank; A.dialogues = dialogues; A.vocab = vocabulary(bank);
  } catch {
    frame(h('section', { class: 'hero' }, h('h2', { text: 'The lessons didn\'t load.' }), h('p', { text: 'Check your connection and reload the page.' })));
    return;
  }
  A.screen = A.state.placed ? 'home' : 'welcome';
  route();
  initCapabilities();
}
boot();
