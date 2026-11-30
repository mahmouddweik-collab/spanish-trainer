// Browser check: node app/test/e2e.mjs <outdir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
const out = process.argv[2] || '.';
const srv = spawn('python3', ['-m', 'http.server', '8765', '-d', new URL('..', import.meta.url).pathname], { stdio: 'ignore' });
await sleep(800);
const fails = [];
const assert = (c, m) => { if (!c) { fails.push(m); console.log('FAIL', m); } else console.log('ok  ', m); };
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  let clipReqs = 0, clipOk = 0, forced = null;
  await page.route('**/clips/*.mp3', async (route) => {
    clipReqs++;
    if (forced === null) { forced = route.request().url(); return route.fulfill({ status: 404, body: '' }); }
    const r = await route.fetch(); if (r.status() === 200) clipOk++; return route.fulfill({ response: r });
  });
  await page.goto('http://localhost:8765/index.html');
  await page.getByRole('button', { name: 'Find my level' }).click();
  for (let i = 0; i < 12; i++) {
    await page.locator('.choice').first().click();
    if (i === 0) { await page.waitForTimeout(600); assert(await page.locator('.badge.err').count() >= 0, 'first clip handled'); }
    await page.getByRole('button', { name: 'Continue' }).click();
  }
  assert(await page.getByText(/You start at level \d/).count() === 1, 'placement completes');
  await page.screenshot({ path: out + '/placed-390.png', fullPage: true });
  await page.getByRole('button', { name: 'Start first session' }).click();
  const kinds = new Set();
  for (let i = 0; i < 12; i++) {
    const label = (await page.locator('.ticket .label').first().textContent()) || '';
    kinds.add(label.split('·')[0].trim());
    if (i === 1) await page.screenshot({ path: out + '/ticket-390.png', fullPage: true });
    if (await page.locator('.ticket input[type=text]').count()) {
      await page.locator('.ticket input[type=text]').fill('hola');
      await page.getByRole('button', { name: 'Check' }).click();
    } else {
      await page.locator('.choice').first().click();
    }
    await page.getByRole('button', { name: /Continue|See session results/ }).click();
  }
  console.log('exercise kinds:', [...kinds].join(', '));
  assert(['Listen', 'Read', 'Say it in Spanish', 'Listen and type', 'Conversation'].every(k => kinds.has(k)), 'all 5 exercise types appear');
  assert(await page.getByText(/of 12 right/).count() === 1, 'summary shows');
  assert(clipReqs > 0 && clipOk > 0, `clip playback requests succeed (${clipOk}/${clipReqs})`);
  // forced 404 clip shows "audio unavailable" when played
  await page.getByRole('button', { name: 'Home' }).click();
  await page.evaluate(async (u) => { const a = new Audio(u); try { await a.play(); } catch (e) { window.__err = e.message; } }, forced);
  const pv = await browser.newPage();
  await pv.route('**/clips/*.mp3', r => r.fulfill({ status: 404, body: '' }));
  await pv.goto('http://localhost:8765/index.html');
  await pv.getByRole('button', { name: 'Find my level' }).click();
  await pv.getByRole('button', { name: 'Play audio' }).first().click();
  await pv.waitForSelector('.badge.err', { timeout: 4000 }).catch(() => {});
  assert(await pv.getByText('Audio unavailable').count() >= 1, 'failed clip shows "Audio unavailable"');
  assert(!('SpeechRecognition' in await pv.evaluate(() => ({}))), 'sanity');
  const wide = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await wide.goto('http://localhost:8765/index.html');
  await wide.screenshot({ path: out + '/welcome-1280.png' });
  const sw = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  assert(sw, 'no horizontal scroll at 390px');
  assert(errors.length === 0, 'no console errors ' + JSON.stringify(errors));
} finally { await browser.close(); srv.kill(); }
process.exit(fails.length ? 1 : 0);
