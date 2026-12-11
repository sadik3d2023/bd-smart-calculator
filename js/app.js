// App shell: navigation, pages, settings, lock screen.
import { h, clear, toast, dialog, confirmDialog, download } from './ui/dom.js';
import { tr, trL, fmt } from './ui/ctx.js';
import { settings, saveSettings, onSettings, history, favorites, recent, makeBackup, restoreBackup, hashPin, DEFAULT_SETTINGS } from './store.js';
import { TOOLS, TOOL_MAP, CATEGORIES, byCategory, category, searchTools } from './tools/registry.js';
import { formTool } from './ui/form.js';
import { CUSTOM, smartScreen } from './ui/custom.js';
import { resultCard } from './ui/result.js';
import { reportText } from './export.js';

export const VERSION = '1.1.1';
const main = document.getElementById('main');
const nav = document.getElementById('nav');

// ── Theme & language ──
function applyLook() {
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.lang = settings.lang === 'bn' ? 'bn' : 'en';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0b1220' : '#eef4f1');
  document.title = 'Hisab One · ' + tr('All your calculations in one place', 'সব হিসাব এক জায়গায়');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook);
onSettings(() => { applyLook(); renderNav(); });

// ── Navigation ──
const NAV = [['#/', '🏠', 'Home', 'হোম'], ['#/all', '🧮', 'Calculators', 'ক্যালকুলেটর'], ['#/history', '🕘', 'History', 'ইতিহাস'], ['#/fav', '⭐', 'Favorites', 'প্রিয়'], ['#/settings', '⚙️', 'Settings', 'সেটিংস']];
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

const L2 = (en, bn) => tr(en, bn);
function home() {
  const body = page('Hisab One');
  const results = h('div', { class: 'tool-grid' });
  const sections = h('div', {});
  const FEATURED = [['family', L2('Income-expense book, budget, shared costs, loans', 'আয়-ব্যয়ের খাতা, বাজেট, খরচ ভাগাভাগি, ধার')], ['business', L2('Sales, profit, receivable-payable, stock', 'বিক্রয়, লাভ, পাওনা-দেনা, মজুদ')], ['money', L2('EMI, DPS, interest, VAT, tax, currency', 'কিস্তি, ডিপিএস, সুদ, ভ্যাট, আয়কর, মুদ্রা')]];
  const featured = h('div', { class: 'featured' }, FEATURED.map(([id, sub]) => { const c = category(id); return h('a', { class: 'feat-card glass', href: '#/cat/' + id, style: { '--c': c.color } }, h('span', { class: 'cat-icon', 'aria-hidden': 'true' }, c.icon), h('span', { class: 'tool-text' }, h('strong', {}, trL(c.title)), h('small', {}, sub), h('small', { class: 'feat-count' }, fmt().int(byCategory(id).length) + ' ' + tr('calculators', 'টি ক্যালকুলেটর'))), h('span', { class: 'feat-arrow', 'aria-hidden': 'true' }, '→')); }));
  body.append(h('h2', {}, tr('Main sections', 'প্রধান হিসাব')), featured, h('section', { class: 'hero' },
      h('div', { class: 'hero-text' },
        h('p', { class: 'hero-kicker' }, tr('All your calculations in one place', 'সব হিসাব এক জায়গায়')),
        h('p', { class: 'hero-sub' }, tr('84 calculators for land, inheritance, money, business and daily life. Works offline.', 'জমি, উত্তরাধিকার, টাকা, ব্যবসা ও দৈনন্দিন কাজের ৮৪টি ক্যালকুলেটর। অফলাইনেও চলে।')),
        h('div', { class: 'hero-actions' },
          h('a', { class: 'btn hero-btn', href: '#/tool/basic' }, tr('Calculator', 'ক্যালকুলেটর')),
          h('a', { class: 'btn hero-btn', href: '#/tool/scientific' }, tr('Scientific', 'বৈজ্ঞানিক')),
          h('a', { class: 'btn hero-btn', href: '#/all' }, tr('All tools', 'সব টুল')))),
      h('img', { class: 'hero-logo', src: 'icons/logo.png', alt: '', width: 120, height: 120 })),
    h('form', { class: 'smart-quick glass', onsubmit: (e) => { e.preventDefault(); const q = e.target.q.value.trim(); if (q) location.hash = '#/tool/smart?q=' + encodeURIComponent(q); } },
      h('input', { name: 'q', placeholder: tr('Ask: 5 katha in decimal, 15% of 2500…', 'প্রশ্ন: ৫ কাঠা কত শতাংশ, ২৫০০ এর ১৫%…'), 'aria-label': tr('Smart calculation', 'স্মার্ট হিসাব') }), h('button', { class: 'btn primary' }, '=')),
    searchBox((q) => { clear(results); const r = searchTools(q); results.append(...r.map(toolCard)); sections.hidden = !!q.trim(); if (q.trim() && !r.length) results.appendChild(h('p', { class: 'muted' }, tr('No calculator found', 'কোনো ক্যালকুলেটর পাওয়া যায়নি'))); }),
    results, sections);
  const favs = favorites.all().map((id) => TOOL_MAP.get(id)).filter(Boolean), rec = recent.all().map((id) => TOOL_MAP.get(id)).filter(Boolean);
  if (favs.length) sections.append(h('h2', {}, tr('Favorites', 'প্রিয়')), h('div', { class: 'tool-grid' }, favs.slice(0, 6).map(toolCard)));
  if (rec.length) sections.append(h('h2', {}, tr('Recently used', 'সম্প্রতি ব্যবহৃত')), h('div', { class: 'tool-grid' }, rec.slice(0, 6).map(toolCard)));
  sections.append(h('h2', {}, tr('Other categories', 'অন্যান্য বিভাগ')), h('div', { class: 'cat-grid' }, CATEGORIES.filter((c) => !FEATURED.some(([id]) => id === c.id)).map((c) => h('a', { class: 'cat-card glass', href: '#/cat/' + c.id, style: { '--c': c.color } }, h('span', { class: 'cat-icon', 'aria-hidden': 'true' }, c.icon), h('strong', {}, trL(c.title)), h('small', {}, fmt().int(byCategory(c.id).length) + ' ' + tr('tools', 'টি'))))));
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
  const body = page(tr('Favorites', 'প্রিয়'));
  const favs = favorites.all().map((id) => TOOL_MAP.get(id)).filter(Boolean);
  body.appendChild(favs.length ? h('div', { class: 'tool-grid' }, favs.map(toolCard)) : h('p', { class: 'muted' }, tr('Tap ☆ on any calculator to add it here.', 'যেকোনো ক্যালকুলেটরে ☆ চাপলে এখানে যোগ হবে।')));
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
    if (!(await confirmDialog(tr('Restore backup?', 'ব্যাকআপ ফেরাবেন?'), tr('Your current history, favorites, entries and formulas will be replaced.', 'বর্তমান ইতিহাস, প্রিয়, এন্ট্রি ও সূত্র প্রতিস্থাপিত হবে।'), tr('Restore', 'ফেরান'), tr('Cancel', 'বাতিল'), true))) return;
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
    h('section', { class: 'card glass' }, h('h2', {}, tr('Security', 'নিরাপত্তা')),
      h('p', { class: 'muted' }, settings.lock ? tr('App lock is ON. The PIN is stored only as a salted hash on this device.', 'অ্যাপ লক চালু। পিন শুধু এই ডিভাইসে লবণযুক্ত হ্যাশ হিসেবে থাকে।') : tr('Protect the app with a 4–8 digit PIN.', '৪–৮ অঙ্কের পিন দিয়ে অ্যাপ সুরক্ষিত করুন।')),
      h('div', { class: 'actions' }, settings.lock ? [h('button', { class: 'btn ghost', onclick: pinSetup }, tr('Change PIN', 'পিন বদলান')), h('button', { class: 'btn danger', onclick: () => { saveSettings({ lock: false, pinHash: null, pinSalt: null }); settingsPage(); } }, tr('Turn off lock', 'লক বন্ধ করুন'))] : h('button', { class: 'btn primary', onclick: pinSetup }, tr('Set PIN', 'পিন সেট করুন')))),
    h('section', { class: 'card glass' }, h('h2', {}, tr('Backup & restore', 'ব্যাকআপ ও রিস্টোর')),
      h('p', { class: 'muted' }, tr('All data stays in this browser. A backup is a JSON file you save yourself; nothing is uploaded. The PIN is never included.', 'সব তথ্য এই ব্রাউজারেই থাকে। ব্যাকআপ হলো একটি JSON ফাইল যা আপনি নিজে সংরক্ষণ করেন; কিছুই আপলোড হয় না। পিন কখনো অন্তর্ভুক্ত হয় না।')),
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
    ['All calculations run in your browser. Inputs, history, favorites, entries and formulas are stored only in this browser\'s local storage.', 'সব হিসাব আপনার ব্রাউজারেই হয়। ইনপুট, ইতিহাস, প্রিয়, এন্ট্রি ও সূত্র শুধু এই ব্রাউজারের লোকাল স্টোরেজে থাকে।'],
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
    else if (parts[0] === 'settings') settingsPage();
    else if (parts[0] === 'privacy') privacy();
    else notFound();
  } catch (e) { console.error(e); clear(main).appendChild(h('p', { class: 'error' }, tr('Something went wrong. Please reload.', 'কিছু ভুল হয়েছে। পাতাটি আবার লোড করুন।'))); }
}
window.addEventListener('hashchange', route);
applyLook(); route();

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
