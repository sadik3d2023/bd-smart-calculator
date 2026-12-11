// Browser test for shop management and personal accounts (not part of 'npm test').
//   PLAYWRIGHT=/path/to/playwright/index.mjs CHROME=/path/to/chrome node tests/browser/shop.browser.mjs
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const OUT = process.env.OUT || '/tmp';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(8766);
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !String(m.location()?.url).includes('accounts.google.com')) errors.push(m.text()); });
await p.goto('http://localhost:8766/');
await p.evaluate(() => localStorage.setItem('bdsc.settings', JSON.stringify({ lang: 'bn', googleOffered: true })));
await p.goto('http://localhost:8766/#/tool/shop'); await p.reload(); await p.waitForTimeout(500);
const shot = (n, pg = p) => pg.screenshot({ path: `${OUT}/${n}.png`, fullPage: true });
const modal = () => p.locator('.modal');
// Dialogs focus their first field after 30 ms; wait so typing goes to the intended field.
const fillIn = async (label, v) => { await p.waitForTimeout(60); await modal().locator(`label.field:has-text("${label}") input`).first().fill(v); };
const save = () => modal().locator('.modal-actions button.primary').click();
const tab = (t) => p.locator('.chips button', { hasText: t }).first().click();

await shot('shop-1-dashboard');
assert.ok(!/\bnull\b/.test(await p.locator('main').innerText()), 'no stray "null" on the shop dashboard');
// Shop details
await tab('দোকানের তথ্য');
await p.locator('label.field:has-text("দোকান / প্রতিষ্ঠানের নাম") input').fill('মাহমুদ স্টোর');
await p.locator('label.field:has-text("ঠিকানা") input').fill('বাজার রোড, কুমিল্লা');
await p.locator('label.field:has-text("মোবাইল") input').fill('01711000000');
await p.getByRole('button', { name: 'সংরক্ষণ' }).click();
// Products
await tab('পণ্য ও স্টক');
for (const [n, c, s, st] of [['মিনিকেট চাল', '62', '70', '100'], ['সয়াবিন তেল ১ লি.', '165', '175', '20'], ['চিনি', '120', '130', '3']]) {
  await p.getByRole('button', { name: /পণ্য যোগ/ }).click();
  await fillIn('পণ্যের নাম', n); await fillIn('কেনা দাম', c); await fillIn('বিক্রয় দাম', s); await fillIn('শুরুর মজুদ', st); await fillIn('মজুদ এর নিচে', '5');
  await save();
}
await shot('shop-2-products');
// Supplier
await tab('কোম্পানি/ডিলার');
await p.getByRole('button', { name: /নতুন কোম্পানি/ }).click();
await fillIn('কোম্পানি / ডিলারের নাম', 'রহমান ট্রেডার্স'); await fillIn('মোবাইল', '01811000000'); await save();
await p.waitForTimeout(200);
// Purchase from the supplier page: 50 kg rice at 64, pay 2000
await p.getByRole('button', { name: /মাল কিনুন/ }).click();
await p.locator('.chips button', { hasText: 'মিনিকেট চাল' }).click();
await p.locator('label.field:has-text("পরিমাণ") input').first().fill('50');
await p.locator('label.field:has-text("কেনা দর") input').first().fill('64');
await p.locator('label.field:has-text("পরিশোধ") input').fill('2000'); await p.locator('label.field:has-text("পরিশোধ") input').dispatchEvent('change');
await shot('shop-3-purchase');
await p.getByRole('button', { name: /সেভ করুন ও স্টকে যোগ/ }).click();
await p.waitForTimeout(200);
let st = await p.evaluate(() => ({ products: JSON.parse(localStorage.getItem('bdsc.shop.products')), sup: JSON.parse(localStorage.getItem('bdsc.shop.supplierTxns')) }));
const rice = st.products.find((x) => x.name === 'মিনিকেট চাল');
assert.equal(rice.stock, '150'); assert.equal(Number(rice.costPrice).toFixed(4), '62.6667');
assert.equal(st.sup.length, 2);
// Customer + sale with due
await p.getByRole('button', { name: '← ফিরে যান' }).click();
await tab('নতুন বিক্রি');
await p.getByRole('button', { name: /নতুন কাস্টমার/ }).click();
await fillIn('নাম', 'করিম মিয়া'); await fillIn('মোবাইল', '01912345678'); await fillIn('ঠিকানা', 'পূর্বপাড়া'); await save();
await p.locator('.chips button', { hasText: 'মিনিকেট চাল' }).click();
await p.locator('.chips button', { hasText: 'সয়াবিন তেল' }).click();
await p.locator('label.field:has-text("পরিমাণ") input').first().fill('10');
await p.locator('label.field:has-text("পরিমাণ") input').first().dispatchEvent('input');
await p.locator('label.field:has-text("ছাড়") input').fill('25'); await p.locator('label.field:has-text("ছাড়") input').dispatchEvent('change');
await p.locator('label.field:has-text("নগদ জমা") input').fill('500'); await p.locator('label.field:has-text("নগদ জমা") input').dispatchEvent('change');
await shot('shop-4-sale');
await p.getByRole('button', { name: /মেমো সেভ করুন/ }).click();
await p.waitForTimeout(300);
await shot('shop-5-memo');
st = await p.evaluate(() => ({ products: JSON.parse(localStorage.getItem('bdsc.shop.products')), sales: JSON.parse(localStorage.getItem('bdsc.shop.sales')), txns: JSON.parse(localStorage.getItem('bdsc.khata.txns')) }));
const sale = st.sales[0];
// 10 × 70 + 1 × 175 = 875 − 25 = 850; paid 500; due 350
assert.equal(sale.total, '850'); assert.equal(sale.paid, '500'); assert.equal(sale.invoiceNo, 1);
assert.equal(st.products.find((x) => x.name === 'মিনিকেট চাল').stock, '140');
assert.equal(st.txns[0].amount, '350'); assert.equal(st.txns[0].type, 'credit');
// Print preview builds (printing itself is blocked in headless)
await p.evaluate(() => { window.print = () => {}; });
const [pp] = await Promise.all([ctx.waitForEvent('page'), p.getByRole('button', { name: /প্রিন্ট/ }).first().click()]);
await pp.waitForLoadState(); await pp.waitForTimeout(1200);
const inv = await pp.locator('body').evaluate((b) => ({ cls: b.className, rows: b.querySelectorAll('.items tbody tr:not(.fill)').length, total: b.querySelector('.tv')?.textContent || '', badge: b.querySelector('.badge')?.textContent, printed: window.__printed || 0 }));
assert.equal(inv.printed, 1, 'print page opens the print dialog');
await shot('shop-5b-print-page', pp).catch(() => {}); await pp.close();
assert.ok(inv.rows >= 1 && /৮৭৫/.test(inv.total) && inv.badge === 'বিল', 'invoice prints items and total: ' + JSON.stringify(inv));
// Expense
await p.getByRole('button', { name: '← ফিরে যান' }).click();
await tab('দোকান খরচ');
await p.getByRole('button', { name: /দোকানের খরচ যোগ/ }).click();
await fillIn('টাকা', '100'); await modal().locator('.chips button', { hasText: 'নাস্তা' }).click(); await save();
// Reports
await tab('রিপোর্ট');
await shot('shop-6-report');
const reportText = await p.locator('dl.rows').first().innerText();
assert.ok(reportText.includes('৮৫০'), 'sales 850 in report');
// Delete the memo: stock and due go back
await tab('মেমো/বিল');
await p.locator('.khata-row').first().click();
p.once('dialog', (d) => d.accept());
await p.getByRole('button', { name: /মুছুন/ }).last().click();
await modal().locator('button.danger').click();
st = await p.evaluate(() => ({ products: JSON.parse(localStorage.getItem('bdsc.shop.products')), sales: JSON.parse(localStorage.getItem('bdsc.shop.sales')), txns: JSON.parse(localStorage.getItem('bdsc.khata.txns')) }));
assert.equal(st.sales.length, 0); assert.equal(st.products.find((x) => x.name === 'মিনিকেট চাল').stock, '150'); assert.equal(st.txns.length, 0);
await tab('ড্যাশবোর্ড'); await shot('shop-7-dashboard');

// Personal accounts
await p.goto('http://localhost:8766/#/tool/finance_tracker'); await p.waitForTimeout(400);
await p.getByRole('button', { name: /^\+ আয়/ }).click();
await fillIn('পরিমাণ', '40000'); await modal().locator('.chips button', { hasText: 'বেতন' }).click();
await modal().locator('label.field:has-text("কোন হিসাবে") select').selectOption('bank'); await save();
await p.getByRole('button', { name: /^− ব্যয়/ }).click();
await fillIn('পরিমাণ', '6000'); await modal().locator('.chips button', { hasText: 'বাজার' }).click(); await save();
await shot('personal-1-book');
await p.locator('.chips button', { hasText: 'হিসাব/ওয়ালেট' }).click();
await p.getByRole('button', { name: /ট্রান্সফার/ }).click();
await fillIn('পরিমাণ', '10000'); await modal().locator('label.field:has-text("যেখান থেকে") select').selectOption('bank'); await modal().locator('label.field:has-text("যেখানে") select').selectOption('cash'); await save();
await shot('personal-2-wallets');
const w = await p.locator('dl.rows').innerText(); assert.ok(w.includes('৩৪,০০০'), 'total 34000');
await p.locator('.chips button', { hasText: 'বাজেট' }).first().click();
await p.getByRole('button', { name: /বাজেট ঠিক করুন/ }).click();
await modal().locator('.chips button', { hasText: 'বাজার' }).click(); await fillIn('মাসিক সীমা', '8000'); await save();
await shot('personal-3-budget');
await p.locator('.chips button', { hasText: 'সঞ্চয় লক্ষ্য' }).click();
await p.getByRole('button', { name: /নতুন সঞ্চয় লক্ষ্য/ }).click();
await modal().locator('.chips button', { hasText: 'হজ্জ' }).click(); await fillIn('লক্ষ্য টাকা', '600000'); await fillIn('এখন পর্যন্ত জমা', '150000'); await save();
await shot('personal-4-goals');
await p.locator('.chips button', { hasText: 'ধার-দেনা' }).click();
await p.getByRole('button', { name: 'ধার দিলাম' }).click();
await fillIn('পরিমাণ', '5000'); await fillIn('ব্যক্তির নাম', 'রফিক'); await save();
await shot('personal-5-loans');
await p.locator('.chips button', { hasText: 'বার্ষিক' }).click(); await shot('personal-6-year');
// Backup round trip keeps shop data
const keys = await p.evaluate(async () => { const m = await import('/js/store.js'); const t = await m.makeBackup(); const d = JSON.parse(JSON.parse(t).data); return [Object.keys(d.shop || {}).length, (d.goals || []).length, (d.budgets || []).length]; });
assert.deepEqual(keys, [7, 1, 1]);
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'OK, no page errors');
await browser.close(); srv.close();
if (errors.length) process.exit(1);
