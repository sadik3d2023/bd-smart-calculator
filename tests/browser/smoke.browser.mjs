// Browser test (not part of 'npm test'). Needs Playwright and Chrome:
//   PLAYWRIGHT=/path/to/playwright/index.mjs CHROME=/usr/bin/google-chrome node tests/browser/smoke.browser.mjs
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(8765);
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
const errors = [];
async function shoot(name, url, { w = 412, hgt = 900, dark = false, act } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: hgt }, colorScheme: dark ? 'dark' : 'light', serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  await p.goto('http://localhost:8765/' + url); await p.waitForTimeout(600);
  if (act) await act(p);
  await p.screenshot({ path: `/tmp/${name}.png`, fullPage: false });
  await ctx.close();
}
await shoot('home', '#/');
await shoot('home-desktop', '#/', { w: 1366, hgt: 860 });
await shoot('emi', '#/tool/emi', { w: 1366, hgt: 900, act: async (p) => { const ins = p.locator('form input'); await ins.nth(0).fill('500000'); await ins.nth(1).fill('9'); await p.click('button[type=submit]'); await p.waitForTimeout(300); } });
await shoot('faraid', '#/tool/faraid', { act: async (p) => { await p.locator('form input').nth(0).fill('1200000'); await p.locator('label:has-text("পুত্র") + .input-wrap input').first().fill('2'); await p.locator('label:has-text("কন্যা") + .input-wrap input').first().fill('1'); await p.locator('label:has-text("স্ত্রী") + .input-wrap input').first().fill('1'); await p.click('button[type=submit]'); await p.waitForTimeout(300); await p.locator('.result').scrollIntoViewIfNeeded(); } });
await shoot('basic-dark', '#/tool/scientific', { dark: true, act: async (p) => { await p.evaluate(() => localStorage.setItem('bdsc.settings', JSON.stringify({ lang: 'en' }))); await p.reload(); await p.waitForTimeout(400); for (const k of ['7', '×', '8', '+', '√', '9', ')']) await p.getByRole('button', { name: k, exact: true }).first().click(); await p.locator('.key.eq').click(); } });
await shoot('smart', '#/tool/smart?q=' + encodeURIComponent('৫ কাঠা কত শতাংশ'));
await shoot('history', '#/history', { act: async (p) => { await p.evaluate(() => { location.hash = '#/tool/vat'; }); await p.waitForTimeout(300); await p.locator('form input').first().fill('1000'); await p.click('button[type=submit]'); await p.evaluate(() => { location.hash = '#/history'; }); await p.waitForTimeout(300); } });
await shoot('settings', '#/settings', { w: 1366, hgt: 900 });
await shoot('tracker', '#/tool/finance_tracker');
await shoot('land', '#/tool/land_distribution', { w: 1366, act: async (p) => { await p.click('button[type=submit]'); await p.waitForTimeout(300); } });
// every tool page renders without JS errors and every form tool can be calculated with defaults
const ctx = await browser.newContext({ serviceWorkers: 'block' }); const p = await ctx.newPage();
p.on('pageerror', (e) => errors.push('sweep: ' + e.message));
await p.goto('http://localhost:8765/#/'); await p.waitForTimeout(400);
const ids = await p.evaluate(async () => (await import('./js/tools/registry.js')).TOOLS.map((t) => t.id));
let ok = 0;
for (const id of ids) { await p.evaluate((id) => { location.hash = '#/tool/' + id; }, id); await p.waitForTimeout(40); const sub = p.locator('button[type=submit]'); if (await sub.count()) { await sub.click(); await p.waitForTimeout(20); } if (await p.locator('h1').count()) ok++; }
// xlsx export sanity
const xl = await p.evaluate(async () => { const { reportXlsx } = await import('./js/export.js'); const b = reportXlsx({ title: ['T', 'ট'], ts: Date.now(), inputs: [{ en: 'a', bn: 'ক', value: '1' }], rows: [{ en: 'x', bn: 'খ', value: '৳ 5', num: '5', hl: true }], tables: [], steps: [], notes: [] }, 'bn'); const u = new Uint8Array(await b.arrayBuffer()); return Array.from(u); });
fs.writeFileSync('/tmp/test.xlsx', Buffer.from(xl));
console.log('tools rendered', ok, 'of', ids.length);
console.log('errors:', errors.length ? errors.join('\n') : 'none');
await browser.close(); srv.close();
