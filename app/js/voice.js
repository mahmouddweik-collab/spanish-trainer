// Audio: human clips (HTMLAudioElement) and labelled computer voice (speechSynthesis).
const PREF = ['es-419', 'es-MX', 'es-US', 'es-CO', 'es-AR', 'es-CL', 'es-PE'];
const norm = l => (l || '').replace('_', '-');

export function pickVoice(voices) {
  const es = (voices || []).filter(v => norm(v.lang).toLowerCase().startsWith('es'));
  if (!es.length) return null;
  for (const p of PREF) {
    const hit = es.find(v => norm(v.lang).toLowerCase() === p.toLowerCase());
    if (hit) return hit;
  }
  const latam = es.find(v => !/es-es/i.test(norm(v.lang)));
  return latam || es[0];
}

let cachedVoice;
export function computerVoice() {
  if (typeof speechSynthesis === 'undefined') return null;
  if (cachedVoice === undefined || cachedVoice === null) cachedVoice = pickVoice(speechSynthesis.getVoices());
  return cachedVoice;
}
if (typeof speechSynthesis !== 'undefined') speechSynthesis.onvoiceschanged = () => { cachedVoice = undefined; };

export function speak(text, { rate = 1 } = {}) {
  return new Promise((resolve, reject) => {
    const voice = computerVoice();
    if (!voice) return reject(new Error('no-spanish-voice'));
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice; u.lang = voice.lang; u.rate = rate * 0.95;
    u.onend = resolve; u.onerror = e => reject(e);
    speechSynthesis.speak(u);
  });
}

let current;
export function playClip(url, { rate = 1 } = {}) {
  if (current) { current.pause(); }
  const a = new Audio(url);
  current = a;
  a.playbackRate = rate;
  a.preservesPitch = true;
  return new Promise((resolve, reject) => {
    a.onended = resolve;
    a.onerror = () => reject(new Error('audio-unavailable'));
    a.play().catch(reject);
  });
}
