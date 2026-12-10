// Browser test (not part of 'npm test'). Needs Playwright and Chrome:
//   PLAYWRIGHT=/path/to/playwright/index.mjs CHROME=/usr/bin/google-chrome node tests/browser/features.browser.mjs
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(8766);
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, acceptDownloads: true });
const p = await ctx.newPage(); const errors = [], results = {};
p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const base = 'http://localhost:8766/';
await p.goto(base + '#/'); await p.waitForTimeout(500);
await p.evaluate(() => { localStorage.setItem('bdsc.settings', JSON.stringify({ lang: 'en' })); }); await p.reload(); await p.waitForTimeout(400);
// service worker registers and caches
results.sw = await p.evaluate(async () => { const r = await navigator.serviceWorker.ready; await new Promise((res) => setTimeout(res, 800)); const keys = await caches.keys(); const c = await caches.open(keys[0]); return { active: !!r.active, cached: (await c.keys()).length }; });
// finance tracker entry
await p.goto(base + '#/tool/finance_tracker'); await p.waitForTimeout(300);
await p.getByRole('button', { name: '+ Add entry' }).click();
await p.locator('.modal select').selectOption('income'); await p.locator('.modal input').nth(0).fill('25000'); await p.locator('.modal input').nth(1).fill('Salary');
await p.locator('.modal').getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForTimeout(200);
await p.getByRole('button', { name: '+ Add entry' }).click();
await p.locator('.modal select').selectOption('loan_given'); await p.locator('.modal input').nth(0).fill('3000'); await p.locator('.modal input').nth(2).fill('Rahim');
await p.locator('.modal').getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForTimeout(200);
await p.screenshot({ path: '/tmp/tracker2.png' });
results.tracker = await p.locator('.rows').innerText();
// custom formula
await p.goto(base + '#/tool/custom_formula'); await p.waitForTimeout(300);
await p.getByRole('button', { name: '+ New formula' }).click(); await p.locator('.modal input').nth(0).fill('Room area'); await p.locator('.modal input').nth(1).fill('[length] * [width]');
await p.locator('.modal').getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForTimeout(200);
await p.getByRole('button', { name: /Room area/ }).click(); await p.locator('.grid2 input').nth(0).fill('12'); await p.locator('.grid2 input').nth(1).fill('৫'); await p.getByRole('button', { name: '= Calculate' }).click(); await p.waitForTimeout(200);
results.formula = await p.locator('.row.hl dd').innerText();
// unit converter
await p.goto(base + '#/tool/unit_converter'); await p.waitForTimeout(300);
results.unit = await p.locator('.big').innerText();
// currency (network may be blocked here — must show stale/no-rate warning, never "live")
await p.goto(base + '#/tool/currency_convert'); await p.waitForTimeout(300);
results.currencyBefore = await p.locator('section p').first().innerText();
await p.getByRole('button', { name: /Refresh rates/ }).click(); await p.waitForTimeout(4000);
results.currencyAfter = await p.locator('section p').first().innerText();
await p.screenshot({ path: '/tmp/currency.png' });
// backup round trip
await p.goto(base + '#/settings'); await p.waitForTimeout(300);
const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /Save backup/ }).click()]);
const bpath = '/tmp/backup.json'; await dl.saveAs(bpath);
const backup = JSON.parse(fs.readFileSync(bpath, 'utf8')); results.backup = { app: backup.app, hasSha: backup.sha256.length === 64, history: JSON.parse(backup.data).history.length, hasPin: /pinHash/.test(backup.data) };
await p.evaluate(() => { localStorage.removeItem('bdsc.history'); localStorage.removeItem('bdsc.tracker'); });
await p.locator('input[type=file]').setInputFiles(bpath); await p.getByRole('button', { name: 'Restore', exact: true }).click(); await p.waitForTimeout(500);
results.restored = await p.evaluate(() => ({ history: JSON.parse(localStorage.getItem('bdsc.history')).length, tracker: JSON.parse(localStorage.getItem('bdsc.tracker')).length }));
// tampered backup rejected
const bad = { ...backup, data: backup.data.replace('Salary', 'Salarx') }; fs.writeFileSync('/tmp/bad.json', JSON.stringify(bad));
await p.locator('input[type=file]').setInputFiles('/tmp/bad.json'); await p.getByRole('button', { name: 'Restore', exact: true }).click(); await p.waitForTimeout(400);
results.tamper = await p.locator('#toast').innerText();
// PIN lock
await p.getByRole('button', { name: 'Set PIN' }).click(); await p.locator('.modal input').nth(0).fill('2468'); await p.locator('.modal input').nth(1).fill('2468'); await p.locator('.modal').getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForTimeout(1500);
results.pinStored = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('bdsc.settings')); return { lock: s.lock, hashLen: s.pinHash?.length, plain: JSON.stringify(s).includes('2468') }; });
await p.reload(); await p.waitForTimeout(500);
results.lockShown = await p.locator('.lock h1').innerText();
for (const k of '1111') await p.getByRole('button', { name: k, exact: true }).click(); await p.getByRole('button', { name: 'OK' }).click(); await p.waitForTimeout(1200);
results.wrong = await p.locator('.lock .error').innerText();
for (const k of '2468') await p.getByRole('button', { name: k, exact: true }).click(); await p.getByRole('button', { name: 'OK' }).click(); await p.waitForTimeout(1500);
results.unlocked = await p.locator('main h1').innerText();
// offline reload served by service worker
await ctx.setOffline(true); await p.goto(base + '#/tool/vat'); await p.waitForTimeout(800);
results.offlineTitle = await p.locator('main h1').innerText().catch(() => 'FAILED');
console.log(JSON.stringify(results, null, 1)); console.log('errors:', errors.length ? errors : 'none');
await browser.close(); srv.close();
