// App shell: navigation, pages, settings, lock screen.
import { h, clear, toast, dialog, confirmDialog, download } from './ui/dom.js';
import { tr, trL, fmt } from './ui/ctx.js';
import { settings, saveSettings, onSettings, history, favorites, recent, tracker, khata, shop, makeBackup, restoreBackup, hashPin, DEFAULT_SETTINGS } from './store.js';
import { TOOLS, TOOL_MAP, CATEGORIES, byCategory, category, searchTools } from './tools/registry.js';
import { formTool } from './ui/form.js';
import { CUSTOM, smartScreen, aiSetupDialog } from './ui/custom.js';
import { resultCard } from './ui/result.js';
import { reportText } from './export.js';
import { khataBalance } from './engine/khata.js';
import { syncRates, lastSync } from './rates.js';
import { aiReady } from './ai.js';
import * as drive from './drive.js';
import { isEmpty } from './store.js';
import { D } from './engine/core.js';

export const VERSION = '1.8.2';
const main = document.getElementById('main');
const nav = document.getElementById('nav');

// ── Theme & language ──
function applyLook() {
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.lang = settings.lang === 'bn' ? 'bn' : 'en';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0b1020' : '#f6f7fb');
  document.title = 'Hisab One · ' + tr('All your calculations in one place', 'সব হিসাব এক জায়গায়');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook);
onSettings(() => { applyLook(); renderNav(); });

// ── Navigation ──
const NAV = [['#/', '🏠', 'Home', 'হোম'], ['#/all', '🧮', 'Calculators', 'ক্যালকুলেটর'], ['#/history', '🕘', 'History', 'ইতিহাস'], ['#/khata', '📒', 'Books', 'খাতা'], ['#/settings', '⚙️', 'Settings', 'সেটিংস']];
function renderNav() {
  clear(nav);
  const cur = location.hash.split('?')[0] || '#/';
  nav.appendChild(h('div', { class: 'brand' }, h('img', { src: 'icons/logo.png', alt: '', width: 40, height: 40 }), h('span', { class: 'brand-text' }, h('b', {}, 'Hisab One'), h('small', {}, tr('All your calculations in one place', 'সব হিসাব এক জায়গায়')))));
  NAV.forEach(([href, icon, en, bn]) => nav.appendChild(h('a', { href, class: 'nav-item' + (cur === href || (href !== '#/' && cur.startsWith(href)) ? ' active' : ''), 'aria-current': cur === href ? 'page' : null }, h('span', { class: 'nav-icon', 'aria-hidden': 'true' }, icon), h('span', {}, tr(en, bn)))));
}

function page(title, { back = false, extra = null } = {}) {
  clear(main); document.onkeydown = null;
  const head = h('header', { class: 'page-head' }, back ? h('button', { class: 'icon-btn', 'aria-label': tr('Back', 'ফিরে যান'), onclick: () => (window.history.length > 1 ? window.history.back() : (location.hash = '#/')) }, '←') : null, h('h1', {}, title), extra);
  main.appendChild(head);
  const body = h('div', { class: 'page-body' }); main.appendChild(body);
  main.focus({ preventScroll: true }); window.scrollTo(0, 0);
  return body;
}
const toolCard = (t) => h('a', { class: 'tool-card glass', href: '#/tool/' + t.id, style: { '--c': category(t.cat).color } }, h('span', { class: 'tool-icon', 'aria-hidden': 'true' }, t.icon), h('span', { class: 'tool-text' }, h('strong', {}, trL(t.title)), h('small', {}, trL(t.desc))));
const searchBox = (onq) => h('input', { type: 'search', class: 'search', placeholder: tr('Search calculators (e.g. land, EMI, GPA)', 'ক্যালকুলেটর খুঁজুন (যেমন: জমি, কিস্তি, জিপিএ)'), 'aria-label': tr('Search', 'খুঁজুন'), oninput: (e) => onq(e.target.value) });

const QUICK = [['basic', 'Calculator', 'ক্যালকুলেটর'], ['land_convert', 'Land', 'জমির হিসাব'], ['currency_convert', 'Currency', 'মুদ্রা'], ['unit_converter', 'Units', 'একক রূপান্তর']];
const greeting = () => { const hr = new Date().getHours(); return hr >= 5 && hr < 12 ? tr('Good morning', 'শুভ সকাল') : hr < 17 && hr >= 12 ? tr('Good afternoon', 'শুভ অপরাহ্ন') : hr < 21 && hr >= 17 ? tr('Good evening', 'শুভ সন্ধ্যা') : tr('Good night', 'শুভ রাত্রি'); };
const catCard = (c) => h('a', { class: 'cat-card glass', href: '#/cat/' + c.id, style: { '--c': c.color } },
  h('span', { class: 'cat-top' }, h('span', { class: 'cat-icon', 'aria-hidden': 'true' }, c.icon), h('span', { class: 'cat-count' }, fmt().int(byCategory(c.id).length))),
  h('strong', {}, trL(c.title)), h('small', {}, trL(c.desc)));

// ── iPhone/iPad: Safari has no install prompt, so show the "Add to Home Screen" steps once until dismissed ──
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
function iosInstallHint() {
  if (!isIOS() || standalone() || localStorage.getItem('bdsc.iosHintDismissed')) return null;
  const box = h('aside', { class: 'ios-hint glass', role: 'note' },
    h('button', { class: 'icon-btn close', 'aria-label': tr('Close', 'বন্ধ করুন'), onclick: () => { localStorage.setItem('bdsc.iosHintDismissed', '1'); box.remove(); } }, '✕'),
    h('h3', {}, '📲 ', tr('Install Hisab One on your iPhone', 'আইফোনে Hisab One ইনস্টল করুন')),
    h('ol', {},
      h('li', {}, tr('Open this page in Safari.', 'এই পেজটি Safari-তে খুলুন।')),
      h('li', {}, tr('Tap the Share button (square with an arrow ⬆︎).', 'শেয়ার বাটন (তীর চিহ্নসহ বাক্স ⬆︎) চাপুন।')),
      h('li', {}, tr('Choose "Add to Home Screen", then tap "Add".', '"Add to Home Screen" (হোম স্ক্রিনে যোগ করুন) বেছে নিয়ে "Add" চাপুন।')),
      h('li', {}, tr('Open it from the new icon: it runs full screen and works offline.', 'নতুন আইকন থেকে খুলুন: পুরো স্ক্রিনে চলবে, ইন্টারনেট ছাড়াও কাজ করবে।'))));
  return box;
}
function home() {
  clear(main); document.onkeydown = null;
  const relang = () => { saveSettings({ lang: settings.lang === 'bn' ? 'en' : 'bn' }); route(); };
  const retheme = () => { saveSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' }); route(); };
  main.appendChild(h('header', { class: 'dash-head' },
    h('img', { class: 'dash-logo', src: 'icons/logo.png', alt: '', width: 48, height: 48 }),
    h('div', { class: 'dash-title' }, h('h1', {}, 'Hisab One'), h('p', {}, greeting() + ' · ' + tr('All your calculations in one place', 'সব হিসাব এক জায়গায়'))),
    h('button', { class: 'round-btn', onclick: relang, 'aria-label': tr('Language', 'ভাষা') }, settings.lang === 'bn' ? 'EN' : 'বাং'),
    h('button', { class: 'round-btn', onclick: retheme, 'aria-label': tr('Theme', 'থিম') }, document.documentElement.dataset.theme === 'dark' ? '☀️' : '🌙'),
    h('a', { class: 'round-btn', href: '#/settings', 'aria-label': tr('Settings', 'সেটিংস') }, '⚙️')));
  const body = h('div', { class: 'page-body' }); main.appendChild(body);
  main.focus({ preventScroll: true }); window.scrollTo(0, 0);
  const results = h('div', { class: 'tool-grid' });
  const sections = h('div', {});
  const search = h('form', { class: 'dash-search', role: 'search', onsubmit: (e) => { e.preventDefault(); const q = e.target.q.value.trim(); if (q) location.hash = '#/tool/smart?q=' + encodeURIComponent(q); } },
    h('span', { class: 'dash-search-icon', 'aria-hidden': 'true' }, '🔍'),
    h('input', { name: 'q', type: 'search', autocomplete: 'off', placeholder: tr('Search a calculator or ask: 15% of 2500', 'ক্যালকুলেটর খুঁজুন বা লিখুন: ২৫০০ এর ১৫%'), 'aria-label': tr('Search or smart calculation', 'খুঁজুন বা স্মার্ট হিসাব'),
      oninput: (e) => { const q = e.target.value; clear(results); const r = searchTools(q); results.append(...r.slice(0, 8).map(toolCard)); sections.hidden = !!q.trim(); if (q.trim()) results.appendChild(h('button', { class: 'chip ask-chip', onclick: () => { location.hash = '#/tool/smart?q=' + encodeURIComponent(q.trim()); } }, '✨ ', tr('Ask: ', 'জিজ্ঞাসা: '), q.trim())); } }),
    h('button', { class: 'btn primary dash-go', 'aria-label': tr('Calculate', 'হিসাব করুন') }, '→'));
  body.append(search, results, sections);
  const hint = iosInstallHint(); if (hint) sections.append(hint);
  sections.append(h('h2', {}, tr('Quick access', 'দ্রুত ব্যবহার')),
    h('div', { class: 'quick-grid' }, QUICK.map(([id, en, bn]) => { const t = TOOL_MAP.get(id); return h('a', { class: 'quick-tile glass', href: '#/tool/' + id, style: { '--c': category(t.cat).color } }, h('span', { class: 'tool-icon', 'aria-hidden': 'true' }, t.icon), h('strong', {}, tr(en, bn))); })));
  const extra = h('div', { class: 'cat-grid cat-more', hidden: true }, CATEGORIES.slice(6).map(catCard));
  const toggle = h('button', { class: 'link more-link', 'aria-expanded': 'false', onclick: () => { const open = extra.hidden; extra.hidden = !open; toggle.setAttribute('aria-expanded', String(open)); toggle.textContent = open ? tr('Show less', 'কম দেখান') : tr(`${CATEGORIES.length - 6} more categories`, `আরও ${fmt().int(CATEGORIES.length - 6)}টি বিভাগ`) + ' ▾'; } }, tr(`${CATEGORIES.length - 6} more categories`, `আরও ${fmt().int(CATEGORIES.length - 6)}টি বিভাগ`) + ' ▾');
  sections.append(h('div', { class: 'sec-head' }, h('h2', {}, tr('Categories', 'বিভাগসমূহ')), h('a', { class: 'link', href: '#/all' }, tr('All calculators', 'সব ক্যালকুলেটর'))),
    h('div', { class: 'cat-grid' }, CATEGORIES.slice(0, 6).map(catCard)), extra, h('div', { class: 'more-wrap' }, toggle));
  const favs = favorites.all().map((id) => TOOL_MAP.get(id)).filter(Boolean), rec = recent.all().map((id) => TOOL_MAP.get(id)).filter(Boolean);
  if (favs.length) sections.append(h('div', { class: 'sec-head' }, h('h2', {}, tr('Favorites', 'প্রিয়')), h('a', { class: 'link', href: '#/fav' }, tr('See all', 'সব দেখুন'))), h('div', { class: 'tool-grid' }, favs.slice(0, 6).map(toolCard)));
  else sections.append(h('div', { class: 'sec-head' }, h('h2', {}, tr('Favorites', 'প্রিয়')), h('a', { class: 'link', href: '#/fav' }, tr('Open', 'খুলুন'))), h('p', { class: 'muted' }, tr('Tap ☆ on any calculator to add it here.', 'যেকোনো ক্যালকুলেটরে ☆ চাপলে এখানে যোগ হবে।')));
  if (rec.length) sections.append(h('h2', {}, tr('Recently used', 'সম্প্রতি ব্যবহৃত')), h('div', { class: 'tool-grid' }, rec.slice(0, 6).map(toolCard)));
}
function all() {
  const body = page(tr('All calculators', 'সব ক্যালকুলেটর'));
  const list = h('div', {});
  const draw = (q) => { clear(list); if (q.trim()) { list.appendChild(h('div', { class: 'tool-grid' }, searchTools(q).map(toolCard))); return; } CATEGORIES.forEach((c) => list.append(h('h2', { style: { color: c.color } }, c.icon, ' ', trL(c.title)), h('div', { class: 'tool-grid' }, byCategory(c.id).map(toolCard)))); };
  body.append(searchBox(draw), list); draw('');
}
function cat(id) {
  const c = category(id); if (!c) return notFound();
  page(trL(c.title), { back: true }).appendChild(h('div', { class: 'tool-grid' }, byCategory(id).map(toolCard)));
}
function toolPage(id, params) {
  const t = TOOL_MAP.get(id); if (!t) return notFound();
  const star = h('button', { class: 'icon-btn star', 'aria-pressed': String(favorites.has(id)), 'aria-label': tr('Favorite', 'প্রিয়'), onclick: () => { const on = favorites.toggle(id); star.textContent = on ? '★' : '☆'; star.setAttribute('aria-pressed', String(on)); toast(on ? tr('Added to favorites', 'প্রিয়তে যোগ হয়েছে') : tr('Removed from favorites', 'প্রিয় থেকে সরানো হয়েছে')); } }, favorites.has(id) ? '★' : '☆');
  const body = page(trL(t.title), { back: true, extra: star });
  body.appendChild(h('p', { class: 'lead' }, trL(t.desc)));
  recent.push(id);
  if (t.custom) {
    if (id === 'smart') return smartScreen(t, body, params.get('q') || '');
    return CUSTOM[id](t, body);
  }
  const hid = params.get('h'); const entry = hid ? history.get(hid) : null;
  formTool(t, body, { fromHistory: entry && entry.state ? entry : null });
}

function historyPage() {
  const body = page(tr('History', 'ইতিহাস'));
  let q = '', catF = '';
  const list = h('div', {});
  const f = fmt();
  function draw() {
    clear(list);
    const items = history.all().filter((e) => (!catF || e.cat === catF) && (!q || [e.name, e.title?.[0], e.title?.[1], ...(e.rows || []).map((r) => r.value)].join(' ').toLowerCase().includes(q)));
    if (!items.length) { list.appendChild(h('p', { class: 'muted' }, tr('No saved calculations yet.', 'এখনো কোনো হিসাব সংরক্ষিত নেই।'))); return; }
    items.slice(0, 300).forEach((e) => {
      const hl = (e.rows || []).find((r) => r.hl) || e.rows?.[0];
      list.appendChild(h('article', { class: 'hist glass' },
        h('button', { class: 'hist-main link', onclick: () => open(e) }, h('strong', {}, e.name || trL(e.title || ['', ''])), h('span', { class: 'muted' }, new Date(e.ts).toLocaleString(settings.lang === 'bn' ? 'bn-BD' : 'en-GB')), hl ? h('span', { class: 'hist-val' }, tr(hl.en, hl.bn) + ': ' + hl.value) : null),
        h('div', { class: 'hist-actions' },
          h('button', { class: 'icon-btn', 'aria-label': tr('Rename', 'নাম দিন'), onclick: () => rename(e) }, '✎'),
          h('button', { class: 'icon-btn', 'aria-label': tr('Delete', 'মুছুন'), onclick: async () => { if (await confirmDialog(tr('Delete this calculation?', 'এই হিসাবটি মুছবেন?'), e.name || trL(e.title), tr('Delete', 'মুছুন'), tr('Cancel', 'বাতিল'), true)) { history.remove(e.id); draw(); } } }, '🗑'))));
    });
  }
  function open(e) {
    const t = TOOL_MAP.get(e.toolId);
    if (t && !t.custom && e.state) { location.hash = `#/tool/${t.id}?h=${encodeURIComponent(e.id)}`; return; }
    dialog(e.name || trL(e.title), resultCard(e), { wide: true, actions: [{ label: tr('Close', 'বন্ধ') }] });
  }
  function rename(e) {
    let v = e.name || '';
    dialog(tr('Name this calculation', 'হিসাবের নাম দিন'), h('input', { value: v, maxlength: 80, oninput: (x) => { v = x.target.value; } }), { actions: [{ label: tr('Cancel', 'বাতিল') }, { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: () => { history.update(e.id, { name: v.trim() }); draw(); } }] });
  }
  body.append(h('div', { class: 'toolbar' },
    h('input', { type: 'search', class: 'search', placeholder: tr('Search history', 'ইতিহাসে খুঁজুন'), 'aria-label': tr('Search history', 'ইতিহাসে খুঁজুন'), oninput: (e) => { q = e.target.value.toLowerCase(); draw(); } }),
    h('select', { 'aria-label': tr('Category', 'বিভাগ'), onchange: (e) => { catF = e.target.value; draw(); } }, h('option', { value: '' }, tr('All categories', 'সব বিভাগ')), CATEGORIES.map((c) => h('option', { value: c.id }, trL(c.title)))),
    h('button', { class: 'btn ghost', onclick: () => { const items = history.all(); if (!items.length) return; download('history.txt', items.map((e) => reportText(e, settings.lang)).join('\n\n────────\n\n'), 'text/plain;charset=utf-8'); } }, '⬇ ', tr('Export all', 'সব এক্সপোর্ট')),
    h('button', { class: 'btn danger', onclick: async () => { if (await confirmDialog(tr('Clear all history?', 'সব ইতিহাস মুছবেন?'), tr('This cannot be undone.', 'এটি ফেরানো যাবে না।'), tr('Clear', 'মুছুন'), tr('Cancel', 'বাতিল'), true)) { history.clear(); draw(); } } }, tr('Clear', 'মুছুন'))), list);
  draw();
}
function favPage() {
  const body = page(tr('Favorites', 'প্রিয়'), { back: true });
  const favs = favorites.all().map((id) => TOOL_MAP.get(id)).filter(Boolean);
  body.appendChild(favs.length ? h('div', { class: 'tool-grid' }, favs.map(toolCard)) : h('p', { class: 'muted' }, tr('Tap ☆ on any calculator to add it here.', 'যেকোনো ক্যালকুলেটরে ☆ চাপলে এখানে যোগ হবে।')));
}

// ── Books tab: income-expense book and customer due book, with live summaries ──
function khataPage() {
  const body = page(tr('My books', 'আমার খাতা')), f = fmt();
  const month = new Date().toISOString().slice(0, 7);
  const mList = tracker.all().filter((e) => e.date.startsWith(month));
  const s = (t) => mList.filter((e) => e.type === t).reduce((a, e) => a.plus(e.amount), D(0));
  const bal = s('income').minus(s('expense'));
  const txns = khata.txns(), cs = khata.customers();
  const bals = cs.map((c) => khataBalance(txns.filter((x) => x.customerId === c.id)));
  const due = bals.reduce((a, b) => (b.gt(0) ? a.plus(b) : a), D(0)), owing = bals.filter((b) => b.gt(0)).length;
  const card = (id, label, value, cls, sub) => { const t = TOOL_MAP.get(id); return h('a', { class: 'hub-card glass', href: '#/tool/' + id, style: { '--c': category(t.cat).color } },
    h('span', { class: 'tool-icon', 'aria-hidden': 'true' }, t.icon),
    h('span', { class: 'tool-text' }, h('strong', {}, trL(t.title)), h('small', {}, trL(t.desc)), h('small', { class: 'hub-label' }, label), h('b', { class: 'hub-value ' + cls }, value), sub ? h('small', {}, sub) : null),
    h('span', { class: 'hub-arrow', 'aria-hidden': 'true' }, '›')); };
  const todaySales = shop.sales.all().filter((x) => x.date === new Date().toISOString().slice(0, 10)).reduce((a, x) => a.plus(x.total), D(0));
  body.append(h('div', { class: 'hub-list' },
    card('shop', tr("Today's sales", 'আজকের বিক্রি'), f.money(todaySales), 'pos'),
    card('finance_tracker', tr("This month's balance", 'এই মাসের ব্যালান্স'), f.money(bal), bal.lt(0) ? 'neg' : 'pos'),
    card('baki_khata', tr('Total due from customers', 'কাস্টমারদের কাছে মোট বাকি'), f.money(due), 'neg', tr(`${owing} of ${cs.length} customers owe money`, `${f.int(cs.length)}জন কাস্টমারের মধ্যে ${f.int(owing)}জনের বাকি আছে`))),
    h('p', { class: 'muted' }, tr('Due and EMI reminders with notifications are in the Android app.', 'নোটিফিকেশনসহ বকেয়া ও কিস্তির রিমাইন্ডার Android অ্যাপে আছে।')));
}

// ── Google sign-in and Drive backup (optional) ──
const driveErr = (e) => e?.code === -1 ? tr('Sign-in was cancelled.', 'সাইন ইন বাতিল হয়েছে।')
  : e?.code === 401 ? tr('Google needs you to sign in again', 'Google আবার সাইন ইন চাইছে')
  : e?.message === 'CHECKSUM' ? tr('Backup is damaged (checksum mismatch)', 'ব্যাকআপ ক্ষতিগ্রস্ত (চেকসাম মেলেনি)')
  : tr('Google sign-in or Drive did not respond. Check the internet and try again.', 'Google সাইন ইন বা ড্রাইভ সাড়া দেয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।');
const dateText = (ms) => new Date(ms).toLocaleString(settings.lang === 'bn' ? 'bn-BD' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
/** After signing in: offer the Drive backup when this browser is still empty, otherwise make the first backup. */
async function afterSignIn() {
  let f = null;
  try { if (isEmpty()) f = await drive.remoteInfo(); } catch { /* ignore */ }
  if (f) {
    const ok = await confirmDialog(tr('Backup found in your Drive', 'আপনার ড্রাইভে ব্যাকআপ পাওয়া গেছে'),
      tr(`A backup from ${dateText(Date.parse(f.modifiedTime))} was found. Bring it to this browser?`, `${dateText(Date.parse(f.modifiedTime))} তারিখের একটি ব্যাকআপ পাওয়া গেছে। এই ব্রাউজারে ফিরিয়ে আনবেন?`),
      tr('Restore', 'ফিরিয়ে আনুন'), tr('Skip', 'বাদ দিন'));
    if (ok) { try { const n = await drive.restore(); toast(tr(`Restored ${n} calculations`, `${fmt().int(n)}টি হিসাব ফেরানো হয়েছে`)); } catch (e) { toast(driveErr(e)); } return; }
  }
  try { if (await drive.backupNow()) toast(tr('Backed up to Google Drive', 'Google Drive-এ ব্যাকআপ হয়েছে')); } catch (e) { toast(driveErr(e)); }
}
async function googleSignIn(after) {
  let ok = false;
  try { await drive.signIn(); saveSettings({ googleOffered: true }); await afterSignIn(); drive.startNightly(); ok = true; } catch (e) { toast(driveErr(e)); }
  after?.();
  return ok;
}
const G_POINTS = () => [
  ['☁️', tr('Automatic backup of history, khata, income-expense, formulas and settings', 'ইতিহাস, বাকির খাতা, আয়-ব্যয়, সূত্র ও সেটিংসের স্বয়ংক্রিয় ব্যাকআপ')],
  ['📱', tr('Get everything back on another phone or browser by signing in again', 'অন্য ফোন বা ব্রাউজারে আবার সাইন ইন করলেই সব ফিরে পাবেন')],
  ['🔒', tr('Saved in a hidden app folder of your Drive. Only this app can open it, not us.', 'আপনার ড্রাইভের একটি গোপন অ্যাপ-ফোল্ডারে থাকে। শুধু এই অ্যাপ খুলতে পারে, আমরাও দেখতে পারি না।')],
  ['🆓', tr('Free. The app still works fully without signing in.', 'সম্পূর্ণ ফ্রি। সাইন ইন না করলেও অ্যাপ পুরোপুরি চলবে।')],
];
const G_LOGO = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>');
const G_BENEFITS = () => [
  ['☁️', tr('Automatic backup to your own Google Drive', 'নিজের Google Drive-এ স্বয়ংক্রিয় ব্যাকআপ')],
  ['🌙', tr("The day's work saved every night at 12 AM", 'প্রতিদিন রাত ১২টায় সারাদিনের কাজ সংরক্ষণ')],
  ['📱', tr('Everything back on a new phone or browser in one tap', 'নতুন ফোন বা ব্রাউজারে এক ট্যাপে সব ফিরে পাবেন')],
  ['🔒', tr('Private folder only this app can open. Free.', 'গোপন ফোল্ডার, শুধু এই অ্যাপ খুলতে পারে। সম্পূর্ণ ফ্রি।')],
];
/** Full-screen sign-in page when the app is opened (once, until the user signs in or taps "Not now"). */
function googleWelcome() {
  if (settings.googleOffered || settings.driveEmail) return;
  drive.preload();
  const close = () => { screen.remove(); document.body.classList.remove('g-open'); };
  const notNow = () => { saveSettings({ googleOffered: true }); close(); };
  const allSet = () => {
    clear(inner).append(
      h('div', { class: 'g-check', 'aria-hidden': 'true' }, '✓'),
      h('h1', {}, tr("You're all set!", 'সব ঠিক আছে!')),
      h('p', {}, tr(`Signed in as ${settings.driveName || settings.driveEmail}. Your calculations are now backed up to Google Drive.`, `${settings.driveName || settings.driveEmail} হিসেবে সাইন ইন হয়েছে। আপনার হিসাব এখন Google Drive-এ ব্যাকআপ হচ্ছে।`)),
      ...(settings.driveName ? [h('p', { class: 'muted' }, settings.driveEmail)] : []),
      h('button', { class: 'g-btn g-continue', onclick: () => { close(); route(); } }, tr('Continue', 'চালিয়ে যান')));
  };
  const signBtn = h('button', { class: 'g-btn', onclick: async () => {
    signBtn.disabled = true; signBtn.lastChild.textContent = tr('Connecting to Google…', 'Google-এর সাথে যুক্ত হচ্ছে…');
    const ok = await googleSignIn();
    if (ok) allSet(); else { signBtn.disabled = false; signBtn.lastChild.textContent = tr('Sign in with Google', 'Google দিয়ে সাইন ইন'); }
  } }, h('span', { class: 'g-logo' }, h('img', { src: G_LOGO, alt: '', width: 24, height: 24 })), h('span', {}, tr('Sign in with Google', 'Google দিয়ে সাইন ইন')));
  const inner = h('div', { class: 'g-inner' },
    h('img', { class: 'g-applogo', src: 'icons/logo.png', alt: '', width: 72, height: 72 }),
    h('h1', {}, tr('Sign in to Hisab One', 'Hisab One-এ সাইন ইন করুন')),
    h('p', { class: 'muted' }, tr('Use your Google account to keep every calculation safe', 'Google অ্যাকাউন্ট দিয়ে আপনার সব হিসাব নিরাপদ রাখুন')),
    h('div', { class: 'g-art', 'aria-hidden': 'true' }, h('span', { class: 'g-avatar' }, '👤'), ...['🧮', '✅', '📒', '🛡️'].map((e, i) => h('span', { class: 'g-float f' + i }, e))),
    h('section', { class: 'card glass g-benefits' }, h('h2', {}, tr('What you get by signing in', 'সাইন ইন করলে যা পাবেন')),
      h('ul', { class: 'g-points' }, G_BENEFITS().map(([i, t]) => h('li', {}, h('span', { class: 'g-ic', 'aria-hidden': 'true' }, i), t)))),
    signBtn,
    h('div', { class: 'g-or' }, h('span', {}, tr('or', 'অথবা'))),
    h('button', { class: 'g-btn g-ghost', onclick: notNow }, tr('Not now', 'এখন না')),
    h('p', { class: 'muted small' }, tr("Only your name, email and the app's own Drive folder are asked for. The app works fully without signing in.", 'শুধু আপনার নাম, ইমেইল ও ড্রাইভে অ্যাপের নিজস্ব ফোল্ডারের অনুমতি চাওয়া হয়। সাইন ইন ছাড়াও অ্যাপ পুরোপুরি চলবে।')));
  const screen = h('div', { class: 'g-screen', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr('Sign in to Hisab One', 'Hisab One-এ সাইন ইন করুন') },
    ...['b1', 'b2', 'b3', 'b4'].map((c) => h('i', { class: 'g-blob ' + c, 'aria-hidden': 'true' })), inner);
  document.body.append(screen); document.body.classList.add('g-open');
  setTimeout(() => signBtn.focus(), 50);
}
function driveSection() {
  const busy = (btn, job) => async () => { btn.disabled = true; try { await job(); } catch (e) { toast(driveErr(e)); if (e?.code === 401) await googleSignIn(); } btn.disabled = false; settingsPage(); };
  const sec = h('section', { class: 'card glass' }, h('h2', {}, tr('Google account and Drive backup', 'Google অ্যাকাউন্ট ও ড্রাইভ ব্যাকআপ')));
  if (!drive.hasToken()) drive.preload(); // Google's script must be ready so the sign-in window opens straight from the tap
  if (!settings.driveEmail) {
    sec.append(h('p', { class: 'muted' }, tr('Not signed in. Sign in to back up automatically to your own Google Drive.', 'সাইন ইন করা নেই। নিজের Google Drive-এ স্বয়ংক্রিয় ব্যাকআপের জন্য সাইন ইন করুন।')),
      h('ul', { class: 'g-points' }, G_POINTS().map(([i, t]) => h('li', {}, h('span', { 'aria-hidden': 'true' }, i), ' ', t))),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => googleSignIn(settingsPage) }, '🔐 ', tr('Sign in with Google', 'Google দিয়ে সাইন ইন'))));
    return sec;
  }
  const b = (label, cls, job) => { const el = h('button', { class: 'btn ' + cls }, label); el.onclick = busy(el, job); return el; };
  sec.append(
    h('p', {}, h('strong', {}, tr('Signed in as ', 'সাইন ইন: ') + (settings.driveName || settings.driveEmail)), settings.driveName ? h('span', { class: 'muted' }, ' · ' + settings.driveEmail) : null),
    h('p', { class: 'muted' }, settings.driveLast ? tr('Last backup: ', 'শেষ ব্যাকআপ: ') + dateText(settings.driveLast) : tr('No Drive backup yet', 'এখনও ড্রাইভ ব্যাকআপ হয়নি')),
    h('div', { class: 'field switch' }, h('input', { type: 'checkbox', role: 'switch', id: 's_driveAuto', checked: settings.driveAuto, onchange: (e) => saveSettings({ driveAuto: e.target.checked }) }),
      h('label', { for: 's_driveAuto' }, tr('Automatic Drive backup (while signed in, when you leave the page)', 'স্বয়ংক্রিয় ড্রাইভ ব্যাকআপ (সাইন ইন থাকা অবস্থায়, পেজ ছাড়লে)'))),
    h('div', { class: 'field switch' }, h('input', { type: 'checkbox', role: 'switch', id: 's_driveNightly', checked: settings.driveNightly, onchange: (e) => saveSettings({ driveNightly: e.target.checked }) }),
      h('label', { for: 's_driveNightly' }, tr('Daily backup at 12 AM', 'প্রতিদিন রাত ১২টায় ব্যাকআপ'))),
    h('p', { class: 'muted' }, tr('In the browser this works only while the page is open and Google is connected; otherwise it backs up the next time you open it. The Android app does it every night by itself.', 'ব্রাউজারে এটি শুধু পেজ খোলা থাকলে ও Google যুক্ত থাকলে কাজ করে; নইলে পরের বার খুললে ব্যাকআপ হয়। Android অ্যাপে প্রতি রাতে নিজে থেকেই হয়।')),
    ...(drive.hasToken() ? [] : [h('p', { class: 'muted' }, tr('In the browser Google keeps you connected for about an hour; tap Back up now to connect again.', 'ব্রাউজারে Google প্রায় এক ঘণ্টা যুক্ত রাখে; আবার যুক্ত হতে "এখনই ব্যাকআপ" চাপুন।'))]),
    h('div', { class: 'actions' },
      b('☁️ ' + tr('Back up now', 'এখনই ব্যাকআপ'), 'primary', async () => { if (!drive.hasToken()) await drive.signIn(); await drive.backupNow(); toast(tr('Backed up to Google Drive', 'Google Drive-এ ব্যাকআপ হয়েছে')); }),
      b('⬇ ' + tr('Restore from Drive', 'ড্রাইভ থেকে ফিরিয়ে আনুন'), 'ghost', async () => {
        if (!(await confirmDialog(tr('Restore from Drive?', 'ড্রাইভ থেকে ফেরাবেন?'), tr('Your current history, favorites, entries, due book and formulas in this browser will be replaced by the Drive backup.', 'এই ব্রাউজারের বর্তমান ইতিহাস, প্রিয়, এন্ট্রি, বাকির খাতা ও সূত্র ড্রাইভের ব্যাকআপ দিয়ে প্রতিস্থাপিত হবে।'), tr('Restore', 'ফেরান'), tr('Cancel', 'বাতিল'), true))) return;
        if (!drive.hasToken()) await drive.signIn();
        const n = await drive.restore();
        toast(n == null ? tr('No backup found in this Google Drive', 'এই Google Drive-এ কোনো ব্যাকআপ নেই') : tr(`Restored ${n} calculations`, `${fmt().int(n)}টি হিসাব ফেরানো হয়েছে`));
      }),
      b(tr('Delete Drive backup', 'ড্রাইভের ব্যাকআপ মুছুন'), 'danger', async () => {
        if (!(await confirmDialog(tr('Delete Drive backup?', 'ড্রাইভের ব্যাকআপ মুছবেন?'), tr('The backup file in your Google Drive will be deleted. Data in this browser stays. This cannot be undone.', 'আপনার Google Drive-এর ব্যাকআপ ফাইল মুছে যাবে। এই ব্রাউজারের ডেটা থাকবে। এটি আর ফেরানো যাবে না।'), tr('Delete', 'মুছুন'), tr('Cancel', 'বাতিল'), true))) return;
        if (!drive.hasToken()) await drive.signIn();
        toast(await drive.deleteRemote() ? tr('Drive backup deleted', 'ড্রাইভের ব্যাকআপ মুছে ফেলা হয়েছে') : tr('No backup found in this Google Drive', 'এই Google Drive-এ কোনো ব্যাকআপ নেই'));
      }),
      b(tr('Sign out', 'সাইন আউট'), 'ghost', async () => {
        if (!(await confirmDialog(tr('Sign out?', 'সাইন আউট করবেন?'), tr('Automatic backup will stop. Your Drive backup and the data in this browser stay.', 'স্বয়ংক্রিয় ব্যাকআপ বন্ধ হবে। ড্রাইভের ব্যাকআপ ও এই ব্রাউজারের ডেটা থেকে যাবে।'), tr('Sign out', 'সাইন আউট'), tr('Cancel', 'বাতিল')))) return;
        await drive.signOut();
      })));
  return sec;
}

// ── Settings ──
function settingsPage() {
  const body = page(tr('Settings', 'সেটিংস'));
  const sel = (key, label, opts, onChange) => h('label', { class: 'field' }, label, h('select', { onchange: (e) => { const v = e.target.value; saveSettings({ [key]: typeof DEFAULT_SETTINGS[key] === 'number' ? Number(v) : v }); onChange?.(); settingsPage(); } }, opts.map(([v, l]) => h('option', { value: v, selected: String(settings[key]) === String(v) }, l))));
  const tog = (key, label) => h('div', { class: 'field switch' }, h('input', { type: 'checkbox', role: 'switch', id: 's_' + key, checked: settings[key], onchange: (e) => saveSettings({ [key]: e.target.checked }) }), h('label', { for: 's_' + key }, label));
  const num = (key, label) => h('label', { class: 'field' }, label, h('input', { inputmode: 'decimal', value: settings[key], onchange: (e) => { const v = Number(e.target.value); if (v > 0 && v < 1e6) { saveSettings({ [key]: String(v) }); toast(tr('Saved', 'সংরক্ষিত')); } else { e.target.value = settings[key]; toast(tr('Enter a positive number', 'ধনাত্মক সংখ্যা দিন')); } } }));
  const fileIn = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async (e) => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    if (file.size > 20e6) return toast(tr('File is too large', 'ফাইল অনেক বড়'));
    if (!(await confirmDialog(tr('Restore backup?', 'ব্যাকআপ ফেরাবেন?'), tr('Your current history, favorites, entries, due book and formulas will be replaced.', 'বর্তমান ইতিহাস, প্রিয়, এন্ট্রি, বাকির খাতা ও সূত্র প্রতিস্থাপিত হবে।'), tr('Restore', 'ফেরান'), tr('Cancel', 'বাতিল'), true))) return;
    try { const n = await restoreBackup(await file.text()); toast(tr(`Restored ${n} calculations`, `${fmt().int(n)}টি হিসাব ফেরানো হয়েছে`)); settingsPage(); }
    catch (err) { toast({ CHECKSUM: tr('Backup is damaged (checksum mismatch)', 'ব্যাকআপ ক্ষতিগ্রস্ত (চেকসাম মেলেনি)') }[err.message] || tr('This is not a valid backup file', 'এটি সঠিক ব্যাকআপ ফাইল নয়')); }
  } });
  body.append(
    h('section', { class: 'card glass' }, h('h2', {}, tr('Language & display', 'ভাষা ও প্রদর্শন')),
      h('div', { class: 'grid2' },
        sel('lang', tr('Language', 'ভাষা'), [['bn', 'বাংলা'], ['en', 'English']]),
        sel('theme', tr('Theme', 'থিম'), [['system', tr('System', 'সিস্টেম')], ['light', tr('Light', 'লাইট')], ['dark', tr('Dark', 'ডার্ক')]]),
        sel('digits', tr('Digits', 'অঙ্ক'), [['auto', tr('Follow language', 'ভাষা অনুযায়ী')], ['bn', 'বাংলা (১২৩)'], ['en', 'English (123)']]),
        sel('grouping', tr('Number grouping', 'সংখ্যা বিভাজন'), [['lakh', '1,00,000 (লাখ)'], ['intl', '100,000']]),
        sel('precision', tr('Decimal places', 'দশমিক স্থান'), [0, 1, 2, 3, 4, 6, 8].map((n) => [n, String(n)])),
        sel('angle', tr('Angle unit', 'কোণের একক'), [['deg', tr('Degrees', 'ডিগ্রি')], ['rad', tr('Radians', 'রেডিয়ান')]]),
        sel('hijriAdjust', tr('Hijri date adjustment', 'হিজরি তারিখ সমন্বয়'), [-2, -1, 0, 1, 2].map((n) => [n, (n > 0 ? '+' : '') + n]))),
      tog('haptics', tr('Vibrate on key press (where supported)', 'বোতাম চাপলে কম্পন (যেখানে সমর্থিত)'))),
    h('section', { class: 'card glass' }, h('h2', {}, tr('Land conversion values', 'জমির রূপান্তর মান')),
      h('p', { class: 'muted' }, tr('Katha and bigha differ by district. Change them to match local practice.', 'কাঠা ও বিঘা জেলাভেদে ভিন্ন। স্থানীয় প্রচলন অনুযায়ী বদলে নিন।')),
      h('div', { class: 'grid2' }, num('decimalSqFt', tr('1 decimal = sq ft', '১ শতাংশ = বর্গফুট')), num('kathaSqFt', tr('1 katha = sq ft', '১ কাঠা = বর্গফুট')), num('kathaPerBigha', tr('1 bigha = katha', '১ বিঘা = কাঠা'))),
      h('button', { class: 'btn ghost small', onclick: () => { saveSettings({ decimalSqFt: '435.6', kathaSqFt: '720', kathaPerBigha: '20' }); settingsPage(); } }, tr('Reset to defaults', 'ডিফল্টে ফেরান'))),
    h('section', { class: 'card glass' }, h('h2', {}, tr('Online rates', 'অনলাইন রেট')),
      h('p', { class: 'muted' }, tr('Gold prices are read from the daily BAJUS rate every day; electricity, fuel, savings certificate, land registration and VAT rates are checked by hand and updated when they change. The app downloads them at most once a day and keeps the last copy for offline use.', 'স্বর্ণের দাম প্রতিদিন বাজুসের দৈনিক দর থেকে নেওয়া হয়; বিদ্যুৎ, জ্বালানি, সঞ্চয়পত্র, জমি রেজিস্ট্রেশন ও ভ্যাটের হার হাতে যাচাই করে বদলালে হালনাগাদ করা হয়। অ্যাপ দিনে সর্বোচ্চ একবার এগুলো নামায় এবং অফলাইনের জন্য শেষ কপি রাখে।')),
      tog('autoRates', tr('Fill calculators with online rates', 'ক্যালকুলেটরে অনলাইন রেট বসাও')),
      h('p', { class: 'muted' }, lastSync() ? tr('Last download: ', 'শেষ ডাউনলোড: ') + new Date(lastSync()).toLocaleString(settings.lang === 'bn' ? 'bn-BD' : 'en-GB') : tr('Not downloaded yet', 'এখনো ডাউনলোড হয়নি')),
      h('button', { class: 'btn ghost small', onclick: async () => { const d = await syncRates(true); toast(d ? tr('Rates updated', 'রেট হালনাগাদ হয়েছে') : tr('Could not download rates', 'রেট ডাউনলোড হয়নি')); settingsPage(); } }, '🔄 ', tr('Update now', 'এখনই হালনাগাদ'))),
    h('section', { class: 'card glass' }, h('h2', {}, tr('AI answers', 'AI উত্তর')),
      h('p', { class: 'muted' }, aiReady() ? tr(`On, using your own Google Gemini key (${settings.aiModel}). Ask from the search box or Smart Calculation.`, `চালু, আপনার নিজের গুগল Gemini কী দিয়ে (${settings.aiModel})। সার্চ বক্স বা স্মার্ট হিসাব থেকে প্রশ্ন করুন।`)
        : tr('Off. Add your own free Google Gemini key to get AI answers to any calculation question. Only your question is sent, and only after you agree.', 'বন্ধ। যেকোনো হিসাবের প্রশ্নে AI উত্তর পেতে নিজের ফ্রি গুগল Gemini কী যোগ করুন। শুধু আপনার প্রশ্ন পাঠানো হয়, তাও আপনার সম্মতির পরে।')),
      h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => aiSetupDialog(settingsPage) }, '🤖 ', aiReady() ? tr('Change key', 'কী বদলান') : tr('Turn on', 'চালু করুন')),
        aiReady() ? h('button', { class: 'btn danger', onclick: () => { saveSettings({ aiKey: null, aiModel: null, aiConsent: false }); settingsPage(); } }, tr('Turn off and delete key', 'বন্ধ করুন ও কী মুছুন')) : null)),
    h('section', { class: 'card glass' }, h('h2', {}, tr('Security', 'নিরাপত্তা')),
      h('p', { class: 'muted' }, settings.lock ? tr('App lock is ON. The PIN is stored only as a salted hash on this device.', 'অ্যাপ লক চালু। পিন শুধু এই ডিভাইসে লবণযুক্ত হ্যাশ হিসেবে থাকে।') : tr('Protect the app with a 4–8 digit PIN.', '৪–৮ অঙ্কের পিন দিয়ে অ্যাপ সুরক্ষিত করুন।')),
      h('div', { class: 'actions' }, settings.lock ? [h('button', { class: 'btn ghost', onclick: pinSetup }, tr('Change PIN', 'পিন বদলান')), h('button', { class: 'btn danger', onclick: () => { saveSettings({ lock: false, pinHash: null, pinSalt: null }); settingsPage(); } }, tr('Turn off lock', 'লক বন্ধ করুন'))] : h('button', { class: 'btn primary', onclick: pinSetup }, tr('Set PIN', 'পিন সেট করুন')))),
    driveSection(),
    h('section', { class: 'card glass' }, h('h2', {}, tr('Backup & restore', 'ব্যাকআপ ও রিস্টোর')),
      h('p', { class: 'muted' }, tr('A backup file is saved only where you choose. The PIN is never included.', 'ব্যাকআপ ফাইল শুধু আপনার বেছে নেওয়া জায়গায় সংরক্ষিত হয়। পিন কখনো অন্তর্ভুক্ত হয় না।')),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: async () => download(`bd-smart-calculator-backup-${new Date().toISOString().slice(0, 10)}.json`, await makeBackup(), 'application/json') }, '⬇ ', tr('Save backup', 'ব্যাকআপ সংরক্ষণ')),
        h('button', { class: 'btn ghost', onclick: () => fileIn.click() }, '⬆ ', tr('Restore backup', 'ব্যাকআপ ফেরান')), fileIn)),
    h('section', { class: 'card glass' }, h('h2', {}, tr('About', 'সম্পর্কে')),
      h('p', {}, tr('Hisab One (web) version ', 'Hisab One (ওয়েব) সংস্করণ '), fmt().digits(VERSION)),
      h('p', { class: 'muted' }, tr('Results are calculation aids. Inheritance, tax, tariff and legal figures must be confirmed with a qualified professional.', 'ফলাফলগুলো হিসাব সহায়িকা। উত্তরাধিকার, কর, ট্যারিফ ও আইনি হিসাব যোগ্য পেশাজীবীর সাথে নিশ্চিত করুন।')),
      h('a', { href: '#/privacy', class: 'btn ghost small' }, tr('Privacy policy', 'গোপনীয়তা নীতি'))));
}
function pinSetup() {
  let a = '', b = ''; const err = h('p', { class: 'error' });
  const pinInput = (set) => h('input', { type: 'password', inputmode: 'numeric', autocomplete: 'new-password', maxlength: 8, oninput: (e) => set(e.target.value) });
  dialog(tr('Set PIN', 'পিন সেট করুন'), h('div', {}, h('label', { class: 'field' }, tr('New PIN (4–8 digits)', 'নতুন পিন (৪–৮ অঙ্ক)'), pinInput((v) => { a = v; })), h('label', { class: 'field' }, tr('Repeat PIN', 'আবার পিন দিন'), pinInput((v) => { b = v; })), err),
    { actions: [{ label: tr('Cancel', 'বাতিল') }, { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: (close) => {
      if (!/^\d{4,8}$/.test(a)) { err.textContent = tr('Use 4–8 digits', '৪–৮টি অঙ্ক দিন'); return false; }
      if (a !== b) { err.textContent = tr('PINs do not match', 'পিন মেলেনি'); return false; }
      hashPin(a).then(({ hash, salt }) => { saveSettings({ lock: true, pinHash: hash, pinSalt: salt }); toast(tr('PIN set', 'পিন সেট হয়েছে')); close(); settingsPage(); });
      return false;
    } }] });
}
function privacy() {
  const body = page(tr('Privacy policy', 'গোপনীয়তা নীতি'), { back: true });
  const P = [
    ['All calculations run in your browser. Inputs, history, favorites, entries, the due book and formulas are stored only in this browser\'s local storage. Daily rates are downloaded from this site; AI answers send only your question to Google, and only if you add your own key. If you sign in with Google, a backup is kept in a hidden app folder of your own Google Drive.', 'সব হিসাব আপনার ব্রাউজারেই হয়। ইনপুট, ইতিহাস, প্রিয়, এন্ট্রি, বাকির খাতা ও সূত্র শুধু এই ব্রাউজারের লোকাল স্টোরেজে থাকে। দৈনিক রেট এই সাইট থেকে নামানো হয়; AI উত্তর চালু করলে শুধু আপনার প্রশ্ন গুগলে যায়, তাও নিজের কী যোগ করলে। Google দিয়ে সাইন ইন করলে আপনার নিজের Google Drive-এর গোপন অ্যাপ-ফোল্ডারে ব্যাকআপ থাকে।'],
    ['The app has no account, no analytics, no ads and no tracking. Nothing is uploaded.', 'অ্যাপে কোনো অ্যাকাউন্ট, অ্যানালিটিক্স, বিজ্ঞাপন বা ট্র্যাকিং নেই। কিছুই আপলোড হয় না।'],
    ['Network is used only when you tap "Refresh rates" in the Currency Converter (request to open.er-api.com, which sees your IP address like any website).', 'নেটওয়ার্ক শুধু মুদ্রা রূপান্তরে "হার রিফ্রেশ" চাপলে ব্যবহৃত হয় (open.er-api.com এ অনুরোধ যায়, যা অন্য যেকোনো ওয়েবসাইটের মতো আপনার আইপি ঠিকানা দেখে)।'],
    ['Voice input uses your browser\'s speech recognition, which may send audio to the browser vendor\'s service. It only starts when you tap the microphone.', 'ভয়েস ইনপুট আপনার ব্রাউজারের স্পিচ রিকগনিশন ব্যবহার করে, যা ব্রাউজার নির্মাতার সেবায় অডিও পাঠাতে পারে। মাইক্রোফোন চাপলেই কেবল চালু হয়।'],
    ['Backups are files you download and keep yourself. The PIN is stored only as a salted PBKDF2 hash and is never exported.', 'ব্যাকআপ হলো আপনার নিজে ডাউনলোড করে রাখা ফাইল। পিন শুধু লবণযুক্ত PBKDF2 হ্যাশ হিসেবে থাকে এবং কখনো এক্সপোর্ট হয় না।'],
    ['Clearing the site data in your browser deletes everything. Make a backup first if you need it.', 'ব্রাউজারে সাইটের ডেটা মুছলে সব মুছে যাবে। দরকার হলে আগে ব্যাকআপ নিন।'],
  ];
  body.appendChild(h('section', { class: 'card glass' }, P.map(([en, bn]) => h('p', {}, tr(en, bn)))));
}
function notFound() { page(tr('Not found', 'পাওয়া যায়নি'), { back: true }).appendChild(h('p', {}, tr('This page does not exist.', 'এই পাতাটি নেই।'))); }

// ── Lock screen ──
let unlocked = !settings.lock;
function lockScreen() {
  clear(main); nav.hidden = true;
  let pin = '', fails = Number(sessionStorage.getItem('bdsc.fails') || 0), until = Number(sessionStorage.getItem('bdsc.until') || 0);
  const dots = h('div', { class: 'pin-dots', 'aria-live': 'polite' }), msg = h('p', { class: 'error', role: 'alert' });
  const draw = () => { dots.textContent = '●'.repeat(pin.length) || ' '; };
  async function check() {
    if (Date.now() < until) { msg.textContent = tr(`Too many attempts. Wait ${Math.ceil((until - Date.now()) / 1000)} s`, `অনেকবার ভুল। ${Math.ceil((until - Date.now()) / 1000)} সেকেন্ড অপেক্ষা করুন`); pin = ''; draw(); return; }
    const { hash } = await hashPin(pin, settings.pinSalt);
    if (hash === settings.pinHash) { unlocked = true; sessionStorage.removeItem('bdsc.fails'); nav.hidden = false; route(); return; }
    fails++; pin = ''; draw();
    if (fails >= 5) { until = Date.now() + 30000; fails = 0; sessionStorage.setItem('bdsc.until', String(until)); msg.textContent = tr('Too many attempts. Try again in 30 seconds.', 'অনেকবার ভুল। ৩০ সেকেন্ড পর চেষ্টা করুন।'); }
    else msg.textContent = tr('Wrong PIN', 'ভুল পিন');
    sessionStorage.setItem('bdsc.fails', String(fails));
  }
  const key = (k) => { if (k === '⌫') pin = pin.slice(0, -1); else if (k === 'OK') { if (pin.length >= 4) check(); return; } else if (pin.length < 8) pin += k; draw(); };
  document.onkeydown = (e) => { if (/^\d$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('⌫'); else if (e.key === 'Enter') key('OK'); };
  const f = fmt();
  main.appendChild(h('section', { class: 'lock glass' }, h('img', { src: 'icons/logo.png', alt: '', width: 88, height: 88 }), h('h1', {}, tr('Enter PIN', 'পিন দিন')), dots, msg,
    h('div', { class: 'keys pin' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'].map((k) => h('button', { class: 'key' + (k === 'OK' ? ' eq' : ''), onclick: () => key(k) }, /\d/.test(k) ? f.digits(k) : k))),
    h('p', { class: 'muted' }, tr('Forgot the PIN? Clear this site\'s data in your browser settings (this also deletes saved history).', 'পিন ভুলে গেছেন? ব্রাউজারের সেটিংসে এই সাইটের ডেটা মুছুন (এতে সংরক্ষিত ইতিহাসও মুছে যাবে)।'))));
  draw();
}

// ── Router ──
function route() {
  if (settings.lock && !unlocked) return lockScreen();
  const [path, qs] = (location.hash.slice(1) || '/').split('?');
  const params = new URLSearchParams(qs || ''), parts = path.split('/').filter(Boolean);
  renderNav();
  try {
    if (!parts.length) home();
    else if (parts[0] === 'all') all();
    else if (parts[0] === 'cat') cat(parts[1]);
    else if (parts[0] === 'tool') toolPage(parts[1], params);
    else if (parts[0] === 'history') historyPage();
    else if (parts[0] === 'fav') favPage();
    else if (parts[0] === 'khata') khataPage();
    else if (parts[0] === 'settings') settingsPage();
    else if (parts[0] === 'privacy') privacy();
    else notFound();
  } catch (e) { console.error(e); clear(main).appendChild(h('p', { class: 'error' }, tr('Something went wrong. Please reload.', 'কিছু ভুল হয়েছে। পাতাটি আবার লোড করুন।'))); }
}
window.addEventListener('hashchange', route);
applyLook(); route();
// Daily online rates: refresh in the background; reopen an untouched calculator page so it shows the new values.
if (drive.cameBackFromGoogle()) {
  // Back from Google's sign-in page (iPhone/iPad and home-screen apps).
  saveSettings({ googleOffered: true });
  drive.finishRedirect().then(async () => { await afterSignIn(); drive.startNightly(); toast(tr(`Signed in as ${settings.driveName || settings.driveEmail}`, `${settings.driveName || settings.driveEmail} হিসেবে সাইন ইন হয়েছে`)); route(); },
    (e) => toast(driveErr(e)));
} else if (unlocked) googleWelcome();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') drive.autoBackup(); });
drive.startNightly();
{ const before = lastSync(); syncRates().then(() => { if (lastSync() !== before && location.hash.startsWith('#/tool/') && !document.querySelector('.result-slot > *')) route(); }); }

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
