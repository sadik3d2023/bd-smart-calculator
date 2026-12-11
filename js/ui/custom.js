// Custom screens: keypad calculators, smart calculation, unit converter, currency, finance book, custom formulas.
import { h, clear, toast, dialog, confirmDialog, vibrate } from './dom.js';
import { tr, trL, ctx, fmt } from './ctx.js';
import { settings, saveSettings, history, recent, tracker, formulas, rates, khata, toolState } from '../store.js';
import { khataBalance, waNumber, reminderText } from '../engine/khata.js';
import { aiReady, askAI, setupKey } from '../ai.js';
import { syncRates } from '../rates.js';

/** Plain-text rendering of an AI answer (no HTML from the network is ever inserted). */
const aiText = (s) => s.replace(/^#{1,6}\s*/gm, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^\s*[*-]\s+/gm, '• ');

/** Dialog to add the user's own free Gemini key, with an explicit consent checkbox. */
export function aiSetupDialog(onDone) {
  let key = settings.aiKey || '', agree = !!settings.aiConsent; const err = h('p', { class: 'error' });
  dialog(tr('AI answers (free, with your own key)', 'AI উত্তর (ফ্রি, আপনার নিজের কী দিয়ে)'), h('div', {},
    h('ol', { class: 'steps-list' },
      h('li', {}, tr('Open ', 'খুলুন: '), h('a', { href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener' }, 'aistudio.google.com/apikey'), tr(' and sign in with your Google account.', ' এবং আপনার গুগল অ্যাকাউন্ট দিয়ে সাইন ইন করুন।')),
      h('li', {}, tr('Tap "Create API key" and copy it. The free tier needs no card.', '"Create API key" চেপে কী কপি করুন। ফ্রি ব্যবহারে কোনো কার্ড লাগে না।')),
      h('li', {}, tr('Paste it below.', 'নিচে পেস্ট করুন।'))),
    h('label', { class: 'field' }, tr('Gemini API key', 'Gemini API কী'), h('input', { type: 'password', autocomplete: 'off', value: key, oninput: (e) => { key = e.target.value; } })),
    h('div', { class: 'field switch' }, h('input', { type: 'checkbox', id: 'ai_ok', checked: agree, onchange: (e) => { agree = e.target.checked; } }),
      h('label', { for: 'ai_ok' }, tr('I agree that my questions (not my saved data) are sent to Google Gemini to get an answer. On the free tier Google may use them to improve its products, so I will not type personal details.', 'আমি রাজি যে উত্তর পেতে আমার প্রশ্ন (সংরক্ষিত তথ্য নয়) গুগল Gemini-তে পাঠানো হবে। ফ্রি ব্যবহারে গুগল এগুলো তাদের সেবা উন্নত করতে ব্যবহার করতে পারে, তাই আমি ব্যক্তিগত তথ্য লিখব না।'))),
    h('p', { class: 'muted' }, tr('The key is kept only on this device and is never included in backups.', 'কী শুধু এই ডিভাইসে থাকে, ব্যাকআপে যায় না।')), err),
  { actions: [{ label: tr('Cancel', 'বাতিল') }, { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: (close) => {
    if (!agree) { err.textContent = tr('Please tick the agreement first', 'আগে সম্মতির ঘরে টিক দিন'); return false; }
    err.textContent = tr('Checking the key…', 'কী যাচাই হচ্ছে…');
    setupKey(key).then(() => { saveSettings({ aiConsent: true }); toast(tr('AI answers are on', 'AI উত্তর চালু হয়েছে')); close(); onDone?.(); })
      .catch((e) => { err.textContent = e.message === 'FORMAT' ? tr('This does not look like an API key', 'এটি সঠিক API কী মনে হচ্ছে না') : e.message === 'NO_MODEL' ? tr('No usable Gemini model for this key', 'এই কী দিয়ে ব্যবহারযোগ্য Gemini মডেল নেই') : tr('Key not accepted: ', 'কী গ্রহণ হয়নি: ') + e.message; });
    return false;
  } }] });
}
import { evaluate, EvalError, toFraction, D, parseNumber } from '../engine/core.js';
import { smartParse } from '../engine/smart.js';
import { UNIT_CATEGORIES, UNITS, convertUnit, toISO, todayUTC } from '../engine/life.js';
import { resultCard, dataTable, exportButtons } from './result.js';

export const evalErrorText = (e) => ({
  EMPTY: tr('Enter an expression', 'একটি হিসাব লিখুন'), INVALID: tr('Invalid expression', 'ভুল রাশি'),
  DIVISION_BY_ZERO: tr('Cannot divide by zero', 'শূন্য দিয়ে ভাগ করা যায় না'), OVERFLOW: tr('Number too large', 'সংখ্যা অনেক বড়'),
  DOMAIN: tr("Outside the function's domain", 'ফাংশনের সীমার বাইরে'), MISMATCHED_PARENTHESES: tr('Check the brackets', 'বন্ধনী মিলিয়ে দেখুন'),
}[e.code] || tr('Invalid expression', 'ভুল রাশি'));

function saveSimple(t, inputs, rows, notes = []) {
  const report = { toolId: t.id, cat: t.cat, title: t.title, ts: Date.now(), inputs, rows, tables: [], steps: [], notes };
  recent.push(t.id); return history.add(report);
}

// ── Keypad calculator ──
export function keypad(t, root, scientific) {
  const f = fmt();
  let expr = '', memory = D(0), deg = settings.angle !== 'rad', showFrac = false, last = null;
  const tape = [];
  const display = h('input', { class: 'calc-input', 'aria-label': tr('Expression', 'রাশি'), inputmode: 'none', autocomplete: 'off', oninput: (e) => { expr = e.target.value; preview(); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); equals(); } } });
  const out = h('div', { class: 'calc-out', 'aria-live': 'polite' });
  const memEl = h('span', { class: 'chip' });
  const tapeEl = h('ol', { class: 'tape' });
  const modeBtn = h('button', { class: 'chip', onclick: () => { deg = !deg; saveSettings({ angle: deg ? 'deg' : 'rad' }); upd(); preview(); } });
  const fracBtn = scientific ? h('button', { class: 'chip', onclick: () => { showFrac = !showFrac; upd(); preview(); } }) : null;
  const show = (v) => { if (showFrac) { try { const [n, d] = toFraction(v.toNumber()); if (d !== 1) return f.digits(`${n}/${d}`); } catch { } } return f.calc(v); };
  function upd() { display.value = f.bangla ? f.digits(expr) : expr; memEl.textContent = 'M = ' + f.calc(memory); modeBtn.textContent = deg ? 'DEG' : 'RAD'; if (fracBtn) fracBtn.textContent = showFrac ? 'a/b ✓' : 'a/b'; }
  function preview() { out.classList.remove('err'); try { out.textContent = expr ? '= ' + show(evaluate(expr, deg)) : ''; } catch { out.textContent = ''; } }
  function equals() {
    try {
      const v = evaluate(expr, deg); last = v; out.textContent = '= ' + show(v); out.classList.remove('err');
      tape.unshift([expr, v]); if (tape.length > 30) tape.pop(); renderTape();
      saveSimple(t, [{ en: 'Expression', bn: 'রাশি', value: expr }], [{ en: 'Result', bn: 'ফলাফল', value: show(v), num: v.toFixed(), hl: true }]);
      expr = v.toFixed(); upd(); vibrate(settings.haptics);
    } catch (e) { out.textContent = e instanceof EvalError ? evalErrorText(e) : tr('Error', 'ত্রুটি'); out.classList.add('err'); }
  }
  function renderTape() { clear(tapeEl); tape.forEach(([x, v]) => tapeEl.appendChild(h('li', {}, h('button', { class: 'link', onclick: () => { expr += v.toFixed(); upd(); preview(); } }, `${f.bangla ? f.digits(x) : x} = ${show(v)}`)))); }
  const press = (k) => {
    vibrate(settings.haptics);
    if (k === 'AC') { expr = ''; out.textContent = ''; }
    else if (k === '⌫') expr = expr.slice(0, -1);
    else if (k === '=') return equals();
    else if (k === 'MC') memory = D(0);
    else if (k === 'MR') expr += memory.toFixed();
    else if (k === 'M+' || k === 'M−') { try { const v = expr ? evaluate(expr, deg) : last ?? D(0); memory = k === 'M+' ? memory.plus(v) : memory.minus(v); toast('M = ' + f.calc(memory)); } catch (e) { toast(evalErrorText(e)); } }
    else if (k === 'Ans') { if (last) expr += last.toFixed(); }
    else expr += k;
    upd(); preview();
  };
  const basicKeys = [['AC', '(', ')', '÷'], ['7', '8', '9', '×'], ['4', '5', '6', '−'], ['1', '2', '3', '+'], ['%', '0', '.', '='], ['MC', 'MR', 'M+', 'M−'], ['⌫', 'Ans', '00', '^']];
  const sciKeys = [['sin(', 'cos(', 'tan(', 'π'], ['asin(', 'acos(', 'atan(', 'e'], ['ln(', 'log(', 'sqrt(', '!'], ['^2', '^', 'abs(', ' mod ']];
  const label = (k) => ({ 'sqrt(': '√', 'asin(': 'sin⁻¹', 'acos(': 'cos⁻¹', 'atan(': 'tan⁻¹', '^2': 'x²', '^': 'xʸ', ' mod ': 'mod', 'abs(': '|x|' }[k] || (k.length > 1 ? k.replace('(', '') : k)).replace(/[0-9]/g, (d) => (f.bangla && /^[0-9]+$/.test(k) ? f.digits(d) : d));
  const grid = (keys, cls) => h('div', { class: 'keys ' + cls }, keys.flat().map((k) => h('button', { class: 'key' + (/^[0-9.]+$|^00$/.test(k) ? ' num' : k === '=' ? ' eq' : /[+−×÷^%]/.test(k) ? ' op' : ''), onclick: () => press(k) }, label(k))));
  root.appendChild(h('div', { class: 'two-pane' },
    h('section', { class: 'card glass calc' }, h('div', { class: 'calc-display' }, h('div', { class: 'calc-top' }, modeBtn, fracBtn, memEl), display, out), scientific ? grid(sciKeys, 'sci') : null, grid(basicKeys, 'basic')),
    h('section', { class: 'card glass' }, h('h2', {}, tr('Tape', 'হিসাবের খাতা')), tapeEl, h('p', { class: 'muted' }, tr('Each = is saved in History. Tap a line to reuse its answer.', 'প্রতিটি = ইতিহাসে সংরক্ষিত হয়। উত্তর আবার ব্যবহার করতে লাইনে চাপুন।')))));
  document.onkeydown = (e) => { if (document.activeElement === display || e.target.closest?.('input,select,textarea')) return; const m = { Enter: '=', Backspace: '⌫', Escape: 'AC', '*': '×', '/': '÷', '-': '−' }; const k = m[e.key] || (/^[0-9.+()%^]$/.test(e.key) ? e.key : null); if (k) { e.preventDefault(); press(k); } };
  upd();
}

// ── Smart calculation ──
export function smartScreen(t, root, initial = '') {
  const input = h('textarea', { class: 'smart-input', rows: 2, placeholder: tr('e.g. 15% of 2500, 5 katha in decimal, 1200 taka divided among 4', 'যেমন: ২৫০০ এর ১৫%, ৫ কাঠা কত শতাংশ, ১২০০ টাকা ৪ জনে ভাগ'), value: initial,
    onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } } });
  const outEl = h('div', { class: 'result-slot' });
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  const mic = SR ? h('button', { class: 'btn ghost', type: 'button', 'aria-label': tr('Speak', 'বলুন'), onclick: () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = settings.lang === 'bn' ? 'bn-BD' : 'en-US'; rec.interimResults = false; rec.maxAlternatives = 1;
    mic.classList.add('listening');
    rec.onresult = (e) => { input.value = e.results[0][0].transcript; go(); };
    rec.onerror = (e) => toast(e.error === 'not-allowed' ? tr('Microphone permission denied', 'মাইক্রোফোনের অনুমতি নেই') : tr('Voice input failed; please type', 'ভয়েস ইনপুট কাজ করেনি; লিখে দিন'));
    rec.onend = () => { mic.classList.remove('listening'); rec = null; };
    rec.start();
  } }, '🎤 ', tr('Speak', 'বলুন')) : null;
  function go() {
    const q = input.value.trim(); if (!q) return;
    const c = ctx(), r = smartParse(q, c.land);
    clear(outEl);
    if (!r.ok) {
      if (aiReady()) return ai(q);
      outEl.appendChild(h('div', { class: 'card glass', role: 'alert' }, h('p', { class: 'error' }, tr(r.en, r.bn)),
        h('p', { class: 'muted' }, tr('For any other question, turn on free AI answers with your own Google key.', 'অন্য যেকোনো প্রশ্নের জন্য নিজের গুগল কী দিয়ে ফ্রি AI উত্তর চালু করুন।')),
        h('button', { class: 'btn', onclick: () => aiSetupDialog(() => ai(q)) }, '🤖 ', tr('Turn on AI answers', 'AI উত্তর চালু করুন'))));
      return;
    }
    const unit = tr(r.unitEn, r.unitBn);
    const rows = [{ en: 'Answer', bn: 'উত্তর', value: c.fmt.num(r.value, 6) + (unit ? ' ' + unit : ''), num: r.value.toFixed(), hl: true }];
    const notes = [{ en: r.en, bn: c.fmt.bangla ? c.fmt.digits(r.bn) : r.bn }];
    saveSimple(t, [{ en: 'Question', bn: 'প্রশ্ন', value: q }], rows, notes);
    outEl.appendChild(resultCard({ toolId: t.id, title: t.title, ts: Date.now(), inputs: [{ en: 'Question', bn: 'প্রশ্ন', value: q }], rows, tables: [], steps: [], notes }));
  }
  async function ai(q) {
    q = (q ?? input.value).trim(); if (!q) return;
    if (!aiReady()) return aiSetupDialog(() => ai(q));
    clear(outEl); const box = h('section', { class: 'card glass ai-answer', 'aria-live': 'polite' }, h('p', { class: 'muted' }, '🤖 ', tr('Thinking…', 'ভাবছে…'))); outEl.appendChild(box);
    try {
      const text = await askAI(q, await syncRates());
      clear(box).append(h('h3', {}, '🤖 ', tr('AI answer', 'AI উত্তর')), h('div', { class: 'ai-text' }, aiText(text)),
        h('p', { class: 'muted' }, tr('AI can make mistakes. Check important figures with the matching calculator.', 'AI ভুল করতে পারে। গুরুত্বপূর্ণ হিসাব সংশ্লিষ্ট ক্যালকুলেটরে মিলিয়ে নিন।')));
      saveSimple(t, [{ en: 'Question', bn: 'প্রশ্ন', value: q }], [{ en: 'AI answer', bn: 'AI উত্তর', value: aiText(text).slice(0, 2000) }]);
    } catch (e) {
      clear(box).append(h('p', { class: 'error' }, e.status === 429 ? tr('Free AI limit reached for now. Try again later.', 'এখনকার ফ্রি AI সীমা শেষ। কিছুক্ষণ পরে চেষ্টা করুন।')
        : e.status === 400 || e.status === 403 ? tr('Google did not accept the key. Check it in Settings.', 'গুগল কী গ্রহণ করেনি। সেটিংসে কী দেখে নিন।')
        : tr('Could not reach the AI. Check the internet connection.', 'AI-এর সাথে যোগাযোগ হয়নি। ইন্টারনেট সংযোগ দেখুন।')));
    }
  }
  const examples = settings.lang === 'bn' ? ['২৫০০ এর ১৫%', '৫ কাঠা কত শতাংশ', '১২০০ টাকা ৪ জনে ভাগ', '১০০০ বর্গফুট কত বর্গমিটার', 'আজ থেকে ৯০ দিন পর'] : ['15% of 2500', '5 katha in decimal', '1200 taka divided among 4', '1000 sq ft to sq m', '90 days from today'];
  root.appendChild(h('div', { class: 'two-pane' },
    h('section', { class: 'card glass' },
      h('label', { class: 'field' }, tr('Ask in Bangla or English', 'বাংলা বা ইংরেজিতে প্রশ্ন করুন'), input),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: go }, '= ', tr('Calculate', 'হিসাব করুন')), h('button', { class: 'btn', type: 'button', onclick: () => ai() }, '🤖 ', tr('Ask AI', 'AI-কে জিজ্ঞাসা')), mic),
      !SR ? h('p', { class: 'muted' }, tr('Voice input is not supported in this browser. Typing works everywhere.', 'এই ব্রাউজারে ভয়েস ইনপুট নেই। লিখে প্রশ্ন করা যাবে।')) : h('p', { class: 'muted' }, tr('Voice recognition is done by your browser and may use its online service.', 'ভয়েস শনাক্তকরণ আপনার ব্রাউজার করে এবং এর অনলাইন সেবা ব্যবহার করতে পারে।')),
      h('div', { class: 'chips' }, examples.map((x) => h('button', { class: 'chip', onclick: () => { input.value = x; go(); } }, x)))),
    outEl));
  if (initial) go();
}

// ── Unit converter ──
export function unitConverter(t, root) {
  const f = fmt();
  let cat = 'LENGTH', from = 'ft', to = 'm', val = '1';
  const out = h('div', {});
  const catSel = h('select', { 'aria-label': tr('Category', 'ধরন'), onchange: (e) => { cat = e.target.value; from = UNITS[cat][0].id; to = UNITS[cat][1]?.id ?? from; build(); } }, UNIT_CATEGORIES.map((c) => h('option', { value: c.id }, tr(c.en, c.bn))));
  const valIn = h('input', { inputmode: 'decimal', value: val, 'aria-label': tr('Value', 'মান'), oninput: (e) => { val = e.target.value; calc(); } });
  const fromSel = h('select', { 'aria-label': tr('From', 'থেকে'), onchange: (e) => { from = e.target.value; calc(); } });
  const toSel = h('select', { 'aria-label': tr('To', 'তে'), onchange: (e) => { to = e.target.value; calc(); } });
  function build() {
    catSel.value = cat;
    for (const s of [fromSel, toSel]) { clear(s); UNITS[cat].forEach((u) => s.appendChild(h('option', { value: u.id }, tr(u.en, u.bn)))); }
    fromSel.value = from; toSel.value = to; calc();
  }
  function calc() {
    clear(out);
    const v = parseNumber(val); if (!v) { out.appendChild(h('p', { class: 'error' }, tr('Enter a number', 'একটি সংখ্যা লিখুন'))); return; }
    try {
      const r = convertUnit(v.toNumber(), cat, from, to);
      const fu = UNITS[cat].find((u) => u.id === from), tu = UNITS[cat].find((u) => u.id === to);
      out.appendChild(h('div', { class: 'big' }, `${f.num(v, 6)} ${tr(fu.en, fu.bn)} = `, h('strong', {}, f.num(r, 8)), ` ${tr(tu.en, tu.bn)}`));
      out.appendChild(dataTable(tr('All units', 'সব একক'), [tr('Unit', 'একক'), tr('Value', 'মান')], UNITS[cat].map((u) => { let x; try { x = f.num(convertUnit(v.toNumber(), cat, from, u.id), 8); } catch { x = '–'; } return [tr(u.en, u.bn), x]; })));
      out.appendChild(h('div', { class: 'actions' }, h('button', { class: 'btn ghost', onclick: () => { saveSimple(t, [{ en: 'Value', bn: 'মান', value: `${val} ${fu.en}` }], [{ en: `${fu.en} → ${tu.en}`, bn: `${fu.bn} → ${tu.bn}`, value: f.num(r, 8) + ' ' + tr(tu.en, tu.bn), num: String(r), hl: true }]); toast(tr('Saved to history', 'ইতিহাসে সংরক্ষিত')); } }, '💾 ', tr('Save', 'সংরক্ষণ'))));
    } catch (e) { out.appendChild(h('p', { class: 'error' }, tr(e.message, 'মানটি সম্ভব নয়'))); }
  }
  root.appendChild(h('section', { class: 'card glass' },
    h('div', { class: 'grid2' }, h('label', { class: 'field' }, tr('Category', 'ধরন'), catSel), h('label', { class: 'field' }, tr('Value', 'মান'), valIn),
      h('label', { class: 'field' }, tr('From', 'থেকে'), fromSel), h('label', { class: 'field' }, tr('To', 'তে'), toSel)),
    h('button', { class: 'btn ghost small', onclick: () => { [from, to] = [to, from]; build(); } }, '⇅ ', tr('Swap', 'অদলবদল')), out));
  build();
}

// ── Currency ──
const RATE_URL = 'https://open.er-api.com/v6/latest/USD';
let fetchedThisSession = 0;
export function currencyScreen(t, root) {
  const f = fmt();
  const status = h('p', { class: 'muted', role: 'status' });
  const out = h('div', {});
  let amount = '100', from = 'USD', to = 'BDT', manual = '';
  const codes = () => Object.keys(rates.get()?.rates || { USD: 1, BDT: 0 }).sort();
  const fromSel = h('select', { onchange: (e) => { from = e.target.value; calc(); } }), toSel = h('select', { onchange: (e) => { to = e.target.value; calc(); } });
  const fill = () => { for (const s of [fromSel, toSel]) { clear(s); codes().forEach((c) => s.appendChild(h('option', { value: c }, c))); } fromSel.value = from; toSel.value = to; };
  function describe() {
    const r = rates.get();
    if (!r) { status.textContent = tr('No saved rates yet. Connect to the internet and tap Refresh, or enter your own rate below.', 'এখনো কোনো হার সংরক্ষিত নেই। ইন্টারনেটে যুক্ত হয়ে রিফ্রেশ চাপুন, বা নিচে নিজের হার দিন।'); status.className = 'warn'; return; }
    const when = new Date(r.updated).toLocaleString(settings.lang === 'bn' ? 'bn-BD' : 'en-GB');
    const fresh = fetchedThisSession && Date.now() - fetchedThisSession < 3600000;
    status.className = fresh ? 'ok' : 'warn';
    status.textContent = fresh ? tr(`Rates downloaded just now (provider update: ${when}).`, `এইমাত্র হার নামানো হয়েছে (সরবরাহকারীর হালনাগাদ: ${when})।`)
      : tr(`Saved rates from ${when}. They may be outdated; tap Refresh for current rates.`, `${when} এর সংরক্ষিত হার। এটি পুরনো হতে পারে; বর্তমান হারের জন্য রিফ্রেশ চাপুন।`);
  }
  async function refresh() {
    status.textContent = tr('Downloading rates…', 'হার নামানো হচ্ছে…'); status.className = 'muted';
    try {
      const res = await fetch(RATE_URL, { cache: 'no-store' }); const j = await res.json();
      if (j.result !== 'success' || !j.rates?.BDT) throw new Error('bad');
      rates.set({ rates: j.rates, updated: (j.time_last_update_unix || Date.now() / 1000) * 1000, fetched: Date.now() }); fetchedThisSession = Date.now();
    } catch { toast(tr('Could not download rates (offline?)', 'হার নামানো যায়নি (অফলাইন?)')); }
    fill(); describe(); calc();
  }
  function calc() {
    clear(out);
    const a = parseNumber(amount); if (!a) { out.appendChild(h('p', { class: 'error' }, tr('Enter an amount', 'পরিমাণ লিখুন'))); return; }
    let rate, src;
    const m = parseNumber(manual);
    if (m && m.gt(0)) { rate = m; src = tr('your rate', 'আপনার দেওয়া হার'); }
    else { const r = rates.get()?.rates; if (!r?.[from] || !r?.[to]) return; rate = D(r[to]).div(r[from]); src = tr('saved rate', 'সংরক্ষিত হার'); }
    const v = a.times(rate);
    out.appendChild(h('div', { class: 'big' }, `${f.num(a, 2)} ${from} = `, h('strong', {}, f.num(v, 4)), ` ${to}`));
    out.appendChild(h('p', { class: 'muted' }, `1 ${from} = ${f.num(rate, 6)} ${to} (${src})`));
    out.appendChild(h('button', { class: 'btn ghost', onclick: () => { saveSimple(t, [{ en: 'Amount', bn: 'পরিমাণ', value: `${amount} ${from}` }, { en: 'Rate', bn: 'হার', value: `1 ${from} = ${rate.toSignificantDigits(8).toFixed()} ${to}` }], [{ en: 'Converted', bn: 'রূপান্তরিত', value: f.num(v, 4) + ' ' + to, num: v.toFixed(), hl: true }], [{ en: `Rate source: ${src}. Exchange rates change constantly; banks and exchange houses add their own margins.`, bn: `হারের উৎস: ${src}। বিনিময় হার সবসময় বদলায়; ব্যাংক ও মানি এক্সচেঞ্জ নিজস্ব মার্জিন যোগ করে।` }]); toast(tr('Saved to history', 'ইতিহাসে সংরক্ষিত')); } }, '💾 ', tr('Save', 'সংরক্ষণ')));
  }
  root.appendChild(h('section', { class: 'card glass' }, status,
    h('div', { class: 'grid2' },
      h('label', { class: 'field' }, tr('Amount', 'পরিমাণ'), h('input', { inputmode: 'decimal', value: amount, oninput: (e) => { amount = e.target.value; calc(); } })),
      h('label', { class: 'field' }, tr('Own rate (optional)', 'নিজের হার (ঐচ্ছিক)'), h('input', { inputmode: 'decimal', placeholder: tr('1 FROM = ? TO', '১ FROM = ? TO'), oninput: (e) => { manual = e.target.value; calc(); } })),
      h('label', { class: 'field' }, tr('From', 'থেকে'), fromSel), h('label', { class: 'field' }, tr('To', 'তে'), toSel)),
    h('div', { class: 'actions' }, h('button', { class: 'btn ghost', onclick: () => { [from, to] = [to, from]; fill(); calc(); } }, '⇅ ', tr('Swap', 'অদলবদল')), h('button', { class: 'btn primary', onclick: refresh }, '↻ ', tr('Refresh rates', 'হার রিফ্রেশ'))),
    out, h('p', { class: 'note' }, tr('Reference rates from open.er-api.com (ExchangeRate-API). Not a bank quote. Rates are only downloaded when you tap Refresh.', 'রেফারেন্স হার open.er-api.com (ExchangeRate-API) থেকে। এটি ব্যাংকের দর নয়। আপনি রিফ্রেশ চাপলেই কেবল হার নামানো হয়।'))));
  fill(); describe(); calc();
}

// ── Income & expense book ──
const ENTRY_TYPES = { income: ['Income', 'আয়', 1], expense: ['Expense', 'ব্যয়', -1], loan_given: ['Loan given', 'ধার দিলাম', -1], loan_taken: ['Loan taken', 'ধার নিলাম', 1], repay_in: ['Loan repaid to me', 'ধার ফেরত পেলাম', 1], repay_out: ['I repaid a loan', 'ধার শোধ করলাম', -1] };
export function financeTracker(t, root) {
  const f = fmt(); let month = toISO(todayUTC()).slice(0, 7);
  const body = h('div', {});
  function render() {
    clear(body);
    const all = tracker.all(), list = all.filter((e) => e.date.startsWith(month));
    const sum = (types, l = list) => l.filter((e) => types.includes(e.type)).reduce((a, e) => a.plus(e.amount), D(0));
    const inc = sum(['income']), exp = sum(['expense']), cash = list.reduce((a, e) => a.plus(D(e.amount).times(ENTRY_TYPES[e.type][2])), D(0));
    const people = new Map();
    for (const e of all) if (e.type.startsWith('loan') || e.type.startsWith('repay')) { const p = e.person || '—'; const s = { loan_given: 1, repay_in: -1, loan_taken: -1, repay_out: 1 }[e.type]; people.set(p, (people.get(p) || D(0)).plus(D(e.amount).times(s))); }
    const report = { toolId: t.id, cat: t.cat, title: t.title, ts: Date.now(), inputs: [{ en: 'Month', bn: 'মাস', value: month }],
      rows: [{ en: 'Income', bn: 'আয়', value: f.money(inc), num: inc.toFixed() }, { en: 'Expense', bn: 'ব্যয়', value: f.money(exp), num: exp.toFixed() },
        { en: 'Savings (income − expense)', bn: 'সঞ্চয় (আয় − ব্যয়)', value: f.money(inc.minus(exp)), num: inc.minus(exp).toFixed(), hl: true }, { en: 'Net cash flow incl. loans', bn: 'ধারসহ নিট নগদ প্রবাহ', value: f.money(cash), num: cash.toFixed() }],
      tables: [{ titleEn: 'Entries', titleBn: 'এন্ট্রি', headersEn: ['Date', 'Type', 'Note', 'Person', 'Amount'], headersBn: ['তারিখ', 'ধরন', 'বিবরণ', 'ব্যক্তি', 'পরিমাণ'],
        rows: list.map((e) => [e.date, tr(ENTRY_TYPES[e.type][0], ENTRY_TYPES[e.type][1]), e.note || '', e.person || '', f.money(e.amount)]), numeric: list.map((e) => [null, null, null, null, String(e.amount)]) }], steps: [], notes: [] };
    body.append(
      h('div', { class: 'actions' }, h('input', { type: 'month', value: month, 'aria-label': tr('Month', 'মাস'), onchange: (e) => { month = e.target.value || month; render(); } }),
        h('button', { class: 'btn primary', onclick: addDialog }, '+ ', tr('Add entry', 'এন্ট্রি যোগ'))),
      h('dl', { class: 'rows' }, report.rows.map((r) => h('div', { class: 'row' + (r.hl ? ' hl' : '') }, h('dt', {}, tr(r.en, r.bn)), h('dd', {}, r.value)))),
      people.size ? dataTable(tr('Loans outstanding (all time)', 'বকেয়া ধার (সব সময়)'), [tr('Person', 'ব্যক্তি'), tr('Balance', 'বাকি')], [...people].filter(([, v]) => !v.isZero()).map(([p, v]) => [p, (v.gt(0) ? tr('owes you ', 'আপনার কাছে দেনা ') : tr('you owe ', 'আপনি দেবেন ')) + f.money(v.abs())])) : null,
      list.length ? h('ul', { class: 'entries' }, list.map((e) => h('li', { class: 'entry' },
        h('span', { class: 'tag ' + (ENTRY_TYPES[e.type][2] > 0 ? 'pos' : 'neg') }, tr(ENTRY_TYPES[e.type][0], ENTRY_TYPES[e.type][1])),
        h('span', { class: 'grow' }, f.digits(e.date), ' · ', e.note || '', e.person ? ` (${e.person})` : ''), h('strong', {}, f.money(e.amount)),
        h('button', { class: 'icon-btn', 'aria-label': tr('Delete', 'মুছুন'), onclick: async () => { if (await confirmDialog(tr('Delete entry?', 'এন্ট্রি মুছবেন?'), e.note || e.date, tr('Delete', 'মুছুন'), tr('Cancel', 'বাতিল'), true)) { tracker.remove(e.id); render(); } } }, '🗑')))) : h('p', { class: 'muted' }, tr('No entries this month.', 'এই মাসে কোনো এন্ট্রি নেই।')),
      list.length ? exportButtons(report) : null);
  }
  function addDialog() {
    const s = { type: 'expense', amount: '', note: '', person: '', date: toISO(todayUTC()) };
    const err = h('p', { class: 'error' });
    dialog(tr('Add entry', 'এন্ট্রি যোগ'), h('div', { class: 'grid2' },
      h('label', { class: 'field' }, tr('Type', 'ধরন'), h('select', { onchange: (e) => { s.type = e.target.value; } }, Object.entries(ENTRY_TYPES).map(([k, v]) => h('option', { value: k, selected: k === s.type }, tr(v[0], v[1]))))),
      h('label', { class: 'field' }, tr('Amount (Tk)', 'পরিমাণ (টাকা)'), h('input', { inputmode: 'decimal', oninput: (e) => { s.amount = e.target.value; } })),
      h('label', { class: 'field' }, tr('Note', 'বিবরণ'), h('input', { maxlength: 120, oninput: (e) => { s.note = e.target.value; } })),
      h('label', { class: 'field' }, tr('Person (for loans)', 'ব্যক্তি (ধারের জন্য)'), h('input', { maxlength: 60, oninput: (e) => { s.person = e.target.value; } })),
      h('label', { class: 'field' }, tr('Date', 'তারিখ'), h('input', { type: 'date', value: s.date, onchange: (e) => { s.date = e.target.value; } })), err),
    { actions: [{ label: tr('Cancel', 'বাতিল') }, { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: () => {
      const a = parseNumber(s.amount);
      if (!a || !a.gt(0) || a.gt('1e13')) { err.textContent = tr('Enter an amount above zero', 'শূন্যের বেশি পরিমাণ দিন'); return false; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date)) { err.textContent = tr('Choose a date', 'তারিখ বেছে নিন'); return false; }
      tracker.add({ type: s.type, amount: a.toFixed(), note: s.note.trim(), person: s.person.trim(), date: s.date }); month = s.date.slice(0, 7); render();
    } }] });
  }
  root.appendChild(h('section', { class: 'card glass' }, body, h('p', { class: 'muted' }, tr('Entries are stored only in this browser. Use Settings → Backup to keep a copy.', 'এন্ট্রি শুধু এই ব্রাউজারে থাকে। কপি রাখতে সেটিংস → ব্যাকআপ ব্যবহার করুন।'))));
  render();
}

// ── Customer due book (baki khata) ──
export function bakiKhata(t, root) {
  const f = fmt(); let openId = null, query = '';
  const body = h('div', {});
  const balOf = (id, txns) => khataBalance(txns.filter((x) => x.customerId === id));
  function render() { clear(body); openId && khata.customers().some((c) => c.id === openId) ? detail() : list(); }
  function list() {
    const cs = khata.customers(), txns = khata.txns();
    const withBal = cs.map((c) => ({ c, b: balOf(c.id, txns) }));
    const total = withBal.reduce((a, x) => (x.b.gt(0) ? a.plus(x.b) : a), D(0)), owing = withBal.filter((x) => x.b.gt(0)).length;
    const shown = withBal.sort((a, b) => b.b.comparedTo(a.b));
    const items = h('ul', { class: 'entries khata-list' });
    const fill = () => { clear(items); items.append(...shown.filter((x) => !query.trim() || x.c.name.toLowerCase().includes(query.trim().toLowerCase()) || (x.c.phone || '').includes(query.trim())).map(({ c, b }) => h('li', { class: 'entry' },
      h('button', { class: 'link grow khata-row', onclick: () => { openId = c.id; render(); } }, h('strong', {}, c.name), c.phone ? h('small', { class: 'muted' }, ' ' + c.phone) : null),
      h('span', { class: 'tag ' + (b.gt(0) ? 'neg' : 'pos') }, b.gt(0) ? tr('Due', 'বাকি') : b.lt(0) ? tr('Advance', 'অগ্রিম') : tr('Settled', 'পরিশোধিত')),
      h('strong', {}, f.money(b.abs()))))); };
    fill();
    body.append(
      h('dl', { class: 'rows' }, h('div', { class: 'row hl' }, h('dt', {}, tr('Total due from customers', 'কাস্টমারদের কাছে মোট বাকি')), h('dd', {}, f.money(total))),
        h('div', { class: 'row' }, h('dt', {}, tr('Customers who owe', 'যাদের বাকি আছে')), h('dd', {}, tr(`${owing} of ${cs.length}`, `${f.int(cs.length)}জনের মধ্যে ${f.int(owing)}জন`)))),
      h('div', { class: 'actions' }, h('input', { type: 'search', class: 'search', value: query, placeholder: tr('Search name or number', 'নাম বা নম্বর খুঁজুন'), 'aria-label': tr('Search', 'খুঁজুন'), oninput: (e) => { query = e.target.value; fill(); } }),
        h('button', { class: 'btn primary', onclick: () => customerDialog(null) }, '+ ', tr('New customer', 'নতুন কাস্টমার'))),
      cs.length ? items : h('p', { class: 'muted' }, tr('No customers yet. Add one to start.', 'এখনো কোনো কাস্টমার নেই। যোগ করে শুরু করুন।')));
  }
  function detail() {
    const c = khata.customers().find((x) => x.id === openId), txns = khata.txns().filter((x) => x.customerId === c.id).sort((a, b) => (b.date + b.createdAt > a.date + a.createdAt ? 1 : -1));
    const b = khataBalance(txns);
    const msg = () => reminderText(c.name, f.money(b), (toolState.get('baki_khata') || {}).shop, settings.lang === 'bn');
    const needShop = (go) => { if ((toolState.get('baki_khata') || {}).shop) return go(); shopDialog(go); };
    const wa = waNumber(c.phone);
    body.append(
      h('div', { class: 'actions' }, h('button', { class: 'btn ghost small', onclick: () => { openId = null; render(); } }, '← ', tr('All customers', 'সব কাস্টমার')),
        h('button', { class: 'icon-btn', 'aria-label': tr('Edit', 'সম্পাদনা'), onclick: () => customerDialog(c) }, '✎'),
        h('button', { class: 'icon-btn', 'aria-label': tr('Delete', 'মুছুন'), onclick: async () => { if (await confirmDialog(tr('Delete customer?', 'কাস্টমার মুছবেন?'), tr(`${c.name} and all their entries will be deleted.`, `${c.name} ও তার সব এন্ট্রি মুছে যাবে।`), tr('Delete', 'মুছুন'), tr('Cancel', 'বাতিল'), true)) { khata.removeCustomer(c.id); openId = null; render(); } } }, '🗑')),
      h('h2', {}, c.name, c.phone ? h('small', { class: 'muted' }, '  ' + c.phone) : null),
      h('dl', { class: 'rows' }, h('div', { class: 'row hl' }, h('dt', {}, b.lt(0) ? tr('Advance', 'অগ্রিম') : tr('Due', 'বাকি')), h('dd', {}, f.money(b.abs())))),
      b.gt(0) ? h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: () => needShop(() => window.open('https://wa.me/' + (wa || '') + '?text=' + encodeURIComponent(msg()), '_blank', 'noopener')) }, '💬 WhatsApp'),
        h('button', { class: 'btn', onclick: () => needShop(() => { location.href = 'sms:' + (c.phone || '').replace(/[^\d+]/g, '') + (/iP(hone|ad|od)/.test(navigator.userAgent) ? '&' : '?') + 'body=' + encodeURIComponent(msg()); }) }, '✉️ SMS'),
        h('button', { class: 'btn ghost', onclick: () => needShop(async () => { try { if (navigator.share) await navigator.share({ text: msg() }); else { await navigator.clipboard.writeText(msg()); toast(tr('Message copied', 'মেসেজ কপি হয়েছে')); } } catch { /* cancelled */ } }) }, tr('Share', 'শেয়ার'))) : null,
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => txnDialog(c, 'credit') }, tr('Gave on credit', 'বাকি দিলাম')), h('button', { class: 'btn', onclick: () => txnDialog(c, 'payment') }, tr('Received payment', 'জমা পেলাম'))),
      txns.length ? h('ul', { class: 'entries' }, txns.map((x) => h('li', { class: 'entry' },
        h('span', { class: 'tag ' + (x.type === 'credit' ? 'neg' : 'pos') }, x.type === 'credit' ? tr('Credit', 'বাকি') : tr('Payment', 'জমা')),
        h('span', { class: 'grow' }, f.digits(x.date), x.note ? ' · ' + x.note : ''), h('strong', {}, (x.type === 'credit' ? '+ ' : '− ') + f.money(x.amount)),
        h('button', { class: 'icon-btn', 'aria-label': tr('Delete', 'মুছুন'), onclick: async () => { if (await confirmDialog(tr('Delete entry?', 'এন্ট্রি মুছবেন?'), f.money(x.amount), tr('Delete', 'মুছুন'), tr('Cancel', 'বাতিল'), true)) { khata.removeTxn(x.id); render(); } } }, '🗑')))) : h('p', { class: 'muted' }, tr('No entries yet.', 'এখনো কোনো এন্ট্রি নেই।')));
  }
  function customerDialog(c) {
    const s = { name: c?.name || '', phone: c?.phone || '', note: c?.note || '' }; const err = h('p', { class: 'error' });
    dialog(c ? tr('Edit customer', 'কাস্টমার সম্পাদনা') : tr('New customer', 'নতুন কাস্টমার'), h('div', { class: 'grid2' },
      h('label', { class: 'field' }, tr('Customer name', 'কাস্টমারের নাম'), h('input', { maxlength: 60, value: s.name, oninput: (e) => { s.name = e.target.value; } })),
      h('label', { class: 'field' }, tr('Mobile number', 'মোবাইল নম্বর'), h('input', { type: 'tel', maxlength: 20, value: s.phone, oninput: (e) => { s.phone = e.target.value; } })),
      h('label', { class: 'field' }, tr('Note', 'নোট'), h('input', { maxlength: 120, value: s.note, oninput: (e) => { s.note = e.target.value; } })), err),
    { actions: [{ label: tr('Cancel', 'বাতিল') }, { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: () => {
      if (!s.name.trim()) { err.textContent = tr('Enter a name', 'নাম লিখুন'); return false; }
      const e = khata.saveCustomer({ ...(c || {}), name: s.name.trim(), phone: s.phone.trim(), note: s.note.trim() }); openId = e.id; render();
    } }] });
  }
  function txnDialog(c, type) {
    const s = { amount: '', note: '', date: toISO(todayUTC()) }; const err = h('p', { class: 'error' });
    dialog(type === 'credit' ? tr('Gave on credit', 'বাকি দিলাম') : tr('Received payment', 'জমা পেলাম'), h('div', { class: 'grid2' },
      h('label', { class: 'field' }, tr('Amount (Tk)', 'পরিমাণ (টাকা)'), h('input', { inputmode: 'decimal', oninput: (e) => { s.amount = e.target.value; } })),
      h('label', { class: 'field' }, type === 'credit' ? tr('Items (optional)', 'কী নিলেন (ঐচ্ছিক)') : tr('Note', 'নোট'), h('input', { maxlength: 120, oninput: (e) => { s.note = e.target.value; } })),
      h('label', { class: 'field' }, tr('Date', 'তারিখ'), h('input', { type: 'date', value: s.date, onchange: (e) => { s.date = e.target.value; } })), err),
    { actions: [{ label: tr('Cancel', 'বাতিল') }, { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: () => {
      const a = parseNumber(s.amount);
      if (!a || !a.gt(0) || a.gt('1e13')) { err.textContent = tr('Enter an amount above zero', 'শূন্যের বেশি পরিমাণ দিন'); return false; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date)) { err.textContent = tr('Choose a date', 'তারিখ বেছে নিন'); return false; }
      khata.addTxn({ customerId: c.id, type, amount: a.toFixed(), note: s.note.trim(), date: s.date }); render();
    } }] });
  }
  function shopDialog(then) {
    let name = ''; const err = h('p', { class: 'error' });
    dialog(tr('Your shop name', 'আপনার দোকানের নাম'), h('div', {}, h('label', { class: 'field' }, tr('Shown in the reminder message', 'তাগাদা মেসেজে দেখাবে'), h('input', { maxlength: 60, oninput: (e) => { name = e.target.value; } })), err),
      { actions: [{ label: tr('Cancel', 'বাতিল') }, { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: () => { if (!name.trim()) { err.textContent = tr('Enter a name', 'নাম লিখুন'); return false; } toolState.set('baki_khata', { shop: name.trim() }); then(); } }] });
  }
  root.appendChild(h('section', { class: 'card glass' }, body, h('p', { class: 'muted' }, tr('Entries are stored only in this browser. Use Settings → Backup to keep a copy.', 'এন্ট্রি শুধু এই ব্রাউজারে থাকে। কপি রাখতে সেটিংস → ব্যাকআপ ব্যবহার করুন।'))));
  render();
}

// ── Custom formulas ──
const VARS = /\[([^\[\]]{1,30})\]/g;
export function customFormulas(t, root) {
  const f = fmt();
  const body = h('div', {});
  function list() {
    clear(body);
    const all = formulas.all();
    body.append(h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => edit({}) }, '+ ', tr('New formula', 'নতুন সূত্র'))),
      all.length ? h('ul', { class: 'entries' }, all.map((x) => h('li', { class: 'entry' }, h('button', { class: 'link grow', onclick: () => use(x) }, x.name, h('span', { class: 'muted' }, '  ' + x.expr)),
        h('button', { class: 'icon-btn', 'aria-label': tr('Edit', 'সম্পাদনা'), onclick: () => edit(x) }, '✎'),
        h('button', { class: 'icon-btn', 'aria-label': tr('Delete', 'মুছুন'), onclick: async () => { if (await confirmDialog(tr('Delete formula?', 'সূত্র মুছবেন?'), x.name, tr('Delete', 'মুছুন'), tr('Cancel', 'বাতিল'), true)) { formulas.remove(x.id); list(); } } }, '🗑')))) :
        h('p', { class: 'muted' }, tr('Write a formula with variables in square brackets, e.g. [length] * [width] * [rate]', 'বর্গবন্ধনীতে চলক দিয়ে সূত্র লিখুন, যেমন: [দৈর্ঘ্য] * [প্রস্থ] * [দর]')));
  }
  function edit(x) {
    const s = { name: x.name || '', expr: x.expr || '' }; const err = h('p', { class: 'error' });
    dialog(tr('Formula', 'সূত্র'), h('div', {}, h('label', { class: 'field' }, tr('Name', 'নাম'), h('input', { value: s.name, maxlength: 60, oninput: (e) => { s.name = e.target.value; } })),
      h('label', { class: 'field' }, tr('Formula', 'সূত্র'), h('input', { value: s.expr, maxlength: 300, placeholder: '[a] * [b] / 100', oninput: (e) => { s.expr = e.target.value; } })), err),
    { actions: [{ label: tr('Cancel', 'বাতিল') }, { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: () => {
      if (!s.name.trim() || !s.expr.trim()) { err.textContent = tr('Enter a name and a formula', 'নাম ও সূত্র দিন'); return false; }
      try { evaluate(s.expr.replace(VARS, '1')); } catch (e) { if (!(e instanceof EvalError) || e.code !== 'DIVISION_BY_ZERO') { err.textContent = evalErrorText(e); return false; } }
      formulas.save({ id: x.id, name: s.name.trim(), expr: s.expr.trim() }); list();
    } }] });
  }
  function use(x) {
    clear(body);
    const names = [...new Set([...x.expr.matchAll(VARS)].map((m) => m[1]))], vals = {};
    const out = h('div', {});
    const run = () => {
      clear(out);
      try {
        const expr = x.expr.replace(VARS, (_, n) => { const v = parseNumber(vals[n] ?? ''); if (!v) throw Object.assign(new Error(), { missing: n }); return '(' + v.toFixed() + ')'; });
        const v = evaluate(expr, settings.angle !== 'rad');
        const report = { toolId: t.id, cat: t.cat, title: [x.name, x.name], ts: Date.now(), inputs: names.map((n) => ({ en: n, bn: n, value: vals[n] })), rows: [{ en: 'Result', bn: 'ফলাফল', value: f.calc(v), num: v.toFixed(), hl: true }], tables: [], steps: [{ en: x.expr, bn: x.expr }], notes: [] };
        recent.push(t.id); history.add(report); out.appendChild(resultCard(report));
      } catch (e) { out.appendChild(h('p', { class: 'error' }, e.missing ? tr(`Enter a number for ${e.missing}`, `${e.missing} এর মান দিন`) : evalErrorText(e))); }
    };
    body.append(h('button', { class: 'btn ghost small', onclick: list }, '← ', tr('All formulas', 'সব সূত্র')), h('h2', {}, x.name), h('p', { class: 'muted' }, x.expr),
      h('div', { class: 'grid2' }, names.map((n) => h('label', { class: 'field' }, n, h('input', { inputmode: 'decimal', oninput: (e) => { vals[n] = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') run(); } })))),
      h('button', { class: 'btn primary', onclick: run }, '= ', tr('Calculate', 'হিসাব করুন')), out);
  }
  root.appendChild(h('section', { class: 'card glass' }, body)); list();
}

import { shopScreen } from './shop.js';
import { financeTracker as personalBook } from './personal.js';
export const CUSTOM = { shop: shopScreen, basic: (t, r) => keypad(t, r, false), scientific: (t, r) => keypad(t, r, true), smart: smartScreen, unit_converter: unitConverter, currency_convert: currencyScreen, finance_tracker: personalBook, custom_formula: customFormulas, baki_khata: bakiKhata };
