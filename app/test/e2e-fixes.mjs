// Regression checks from the final review: node app/test/e2e-fixes.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
const srv = spawn('python3', ['-m', 'http.server', '8766', '-d', new URL('..', import.meta.url).pathname], { stdio: 'ignore' });
await sleep(800);
const fails = [];
const assert = (c, m) => { if (!c) { fails.push(m); console.log('FAIL', m); } else console.log('ok  ', m); };
const URL_ = 'http://localhost:8766/index.html';
// A fake Spanish voice. mode 'blocked': speak errors with not-allowed. 'hang': never ends.
const fakeVoice = (mode) => `
  window.__spoken = [];
  class U { constructor(t) { this.text = t; } }
  window.SpeechSynthesisUtterance = U;
  const synth = { getVoices: () => [{ lang: 'es-MX', name: 'Fake MX' }], cancel() {}, onvoiceschanged: null,
    speak(u) { window.__spoken.push(u.text); if ('${mode}' === 'blocked') setTimeout(() => u.onerror && u.onerror({ error: 'not-allowed' }), 10); } };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });`;
const placedState = `try { localStorage.setItem('sp-trainer-state-v1', JSON.stringify({ level: 2, placed: true, counter: 0, history: [], window: [], srs: {}, sessions: 2, lastChange: 0 })); } catch {}`;
const browser = await chromium.launch();
try {
  // 1. All clips fail, no Spanish voice: the listen ticket reveals its text.
  {
    const p = await browser.newPage();
    await p.route('**/clips/*.mp3', r => r.fulfill({ status: 404, body: '' }));
    await p.goto(URL_);
    await p.getByRole('button', { name: 'Find my level' }).click();
    await p.waitForTimeout(800);
    assert(await p.locator('.ticket .es.hidden-text').count() === 0, 'failed clip + no voice: Spanish text revealed on listen ticket');
    await p.close();
  }
  // 2. Clip fails but a Spanish computer voice exists: it falls back to the voice, labelled.
  {
    const p = await browser.newPage();
    await p.addInitScript(fakeVoice('ok'));
    await p.route('**/clips/*.mp3', r => r.fulfill({ status: 404, body: '' }));
    await p.goto(URL_);
    await p.getByRole('button', { name: 'Find my level' }).click();
    await p.getByRole('button', { name: 'Play audio' }).first().click();
    await p.waitForTimeout(500);
    assert((await p.evaluate(() => window.__spoken.length)) > 0, 'failed clip falls back to computer voice');
    assert(await p.getByText(/Computer voice/).count() >= 1, 'fallback is labelled as computer voice');
    await p.close();
  }
  // 3. Blocked speech (not-allowed) does not show "No Spanish voice"; 4. hung speech does not freeze role-play.
  for (const mode of ['blocked', 'hang']) {
    const p = await browser.newPage();
    await p.addInitScript(fakeVoice(mode)); await p.addInitScript(placedState);
    await p.goto(URL_);
    await p.getByRole('button', { name: 'Start session' }).click();
    for (let i = 0; i < 12; i++) {
      const label = (await p.locator('.ticket .label').first().textContent()) || '';
      if (mode === 'blocked' && label.startsWith('Conversation')) {
        await p.waitForTimeout(400);
        assert(await p.getByText(/No Spanish voice/).count() === 0, 'blocked autoplay is not reported as "No Spanish voice"');
      }
      if (await p.locator('.ticket input[type=text]').count()) { await p.locator('.ticket input[type=text]').fill('x'); await p.getByRole('button', { name: 'Check' }).click(); }
      else await p.locator('.choice').first().click();
      await p.getByRole('button', { name: /Continue|See session results/ }).click();
    }
    if (mode === 'hang') {
      // session 3 => role-play. Pick the right answer each turn.
      for (let t = 0; t < 4; t++) {
        const choices = p.locator('.stub .choice:not([disabled])');
        await choices.first().waitFor({ timeout: 3000 });
        const n = await choices.count();
        const before = await p.locator('.bubble.me').count();
        for (let k = 0; k < n; k++) { await p.locator('.stub .choice:not([disabled])').first().click(); await p.waitForTimeout(100); if (await p.locator('.bubble.me').count() > before) break; }
        await p.waitForTimeout(t === 3 ? 7500 : 7000);
      }
      assert(await p.getByText('¡Conversación completa!').count() === 1, 'role-play advances even when speech never ends');
    }
    await p.close();
  }
} finally { await browser.close(); srv.kill(); }
process.exit(fails.length ? 1 : 0);
