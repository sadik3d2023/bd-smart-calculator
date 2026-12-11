// Personal accounts: income-expense book with wallets, monthly budgets, savings goals, loans by person and a yearly summary.
import { h, clear, dialog, confirmDialog, append } from './dom.js';
import { tr, fmt } from './ctx.js';
import { tracker, plans } from '../store.js';
import { D, parseNumber } from '../engine/core.js';
import { toISO, todayUTC } from '../engine/life.js';
import { walletBalances } from '../engine/shop.js';
import { dataTable, exportButtons } from './result.js';
import { chartBlock } from './charts.js';

export const ENTRY_TYPES = { income: ['Income', 'আয়', 1], expense: ['Expense', 'ব্যয়', -1], transfer: ['Transfer between wallets', 'এক হিসাব থেকে অন্য হিসাবে', 0], loan_given: ['Loan given', 'ধার দিলাম', -1], loan_taken: ['Loan taken', 'ধার নিলাম', 1], repay_in: ['Loan repaid to me', 'ধার ফেরত পেলাম', 1], repay_out: ['I repaid a loan', 'ধার শোধ করলাম', -1] };
const LOANS = ['loan_given', 'loan_taken', 'repay_in', 'repay_out'];
export const WALLETS = [['cash', 'Cash', 'নগদ'], ['bank', 'Bank', 'ব্যাংক'], ['bkash', 'bKash', 'বিকাশ'], ['nagad', 'Nagad', 'নগদ (মোবাইল)'], ['rocket', 'Rocket', 'রকেট'], ['upay', 'Upay', 'উপায়'], ['card', 'Card', 'কার্ড']];
const walletName = (id) => { const w = WALLETS.find((x) => x[0] === (id || 'cash')); return w ? tr(w[1], w[2]) : id; };
const INCOME = [['Salary', 'বেতন'], ['Business', 'ব্যবসা'], ['House rent received', 'বাড়ি ভাড়া আয়'], ['Agriculture', 'কৃষি'], ['Remittance', 'প্রবাসী আয়'], ['Freelancing', 'ফ্রিল্যান্সিং'], ['Profit / interest', 'মুনাফা / সুদ'], ['Tuition', 'টিউশনি'], ['Gift', 'উপহার'], ['Other', 'অন্যান্য']];
const EXPENSE = [['Groceries', 'বাজার'], ['House rent', 'বাড়ি ভাড়া'], ['Electricity', 'বিদ্যুৎ বিল'], ['Gas', 'গ্যাস বিল'], ['Water', 'পানির বিল'], ['Internet', 'ইন্টারনেট'], ['Mobile recharge', 'মোবাইল রিচার্জ'], ['Transport', 'যাতায়াত'], ['Education', 'শিক্ষা'], ['Medical', 'চিকিৎসা / ওষুধ'], ['Clothing', 'পোশাক'], ['Installment / EMI', 'কিস্তি / ইএমআই'], ['Savings / DPS', 'সঞ্চয় / ডিপিএস'], ['Zakat / charity', 'যাকাত / দান'], ['Sent to family', 'পরিবারকে পাঠানো'], ['Insurance', 'বীমা'], ['Entertainment', 'বিনোদন'], ['Gift / social', 'উপহার / সামাজিকতা'], ['Household help', 'কাজের লোক'], ['Other', 'অন্যান্য']];
const TABS = [['book', 'Book', 'খাতা'], ['wallets', 'Wallets', 'হিসাব/ওয়ালেট'], ['budget', 'Budget', 'বাজেট'], ['goals', 'Savings goals', 'সঞ্চয় লক্ষ্য'], ['loans', 'Loans by person', 'ধার-দেনা'], ['year', 'Yearly', 'বার্ষিক']];
const today = () => toISO(todayUTC());
const num = (s) => parseNumber(String(s ?? ''));
const catOf = (e) => e.category || e.note || '';
const field = (label, input) => h('label', { class: 'field' }, label, input);
const row = (k, v, cls = '') => h('div', { class: 'row ' + cls }, h('dt', {}, k), h('dd', {}, v));
const pills = (list, cur, on) => h('div', { class: 'chips' }, list.map(([k, en, bn]) => h('button', { class: 'chip', 'aria-pressed': String(cur === k), style: cur === k ? { 'border-color': 'var(--primary)', color: 'var(--primary)' } : null, onclick: () => on(k) }, tr(en, bn))));
const chips = (list, on) => h('div', { class: 'chips' }, list.map((x) => h('button', { class: 'chip', type: 'button', onclick: () => on(x) }, x)));
const sum = (l, type) => l.filter((e) => e.type === type).reduce((a, e) => a.plus(e.amount), D(0));
const bar = (frac, color) => h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: { width: Math.min(100, Math.max(0, frac * 100)).toFixed(1) + '%', background: color } }));
const monthName = (ym) => { const f = fmt(); const [y, m] = ym.split('-').map(Number); return tr(new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }), ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'][m - 1] + ' ' + f.digits(y)); };
const shiftMonth = (ym, n) => { const d = new Date(ym + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };

export function financeTracker(t, root) {
  let tab = 'book', month = today().slice(0, 7), all = false, q = '', year = Number(today().slice(0, 4));
  const tabsEl = h('div', {}), body = h('div', {});
  body.append = (...kids) => append(body, kids);
  function render() { clear(tabsEl); clear(body); tabsEl.append(pills(TABS, tab, (k) => { tab = k; render(); })); ({ book, wallets, budget, goals, loans, yearly })[tab === 'year' ? 'yearly' : tab](); }

  function book() {
    const f = fmt(); const entries = tracker.all();
    const list = all ? entries : entries.filter((e) => e.date.startsWith(month));
    const shown = list.filter((e) => !q || catOf(e).toLowerCase().includes(q) || (e.note || '').toLowerCase().includes(q) || (e.person || '').toLowerCase().includes(q));
    const inc = sum(list, 'income'), exp = sum(list, 'expense');
    const given = sum(entries, 'loan_given').minus(sum(entries, 'repay_in')), taken = sum(entries, 'loan_taken').minus(sum(entries, 'repay_out'));
    const byCat = new Map(); list.filter((e) => e.type === 'expense').forEach((e) => { const k = catOf(e) || '—'; byCat.set(k, (byCat.get(k) || D(0)).plus(e.amount)); });
    const report = { toolId: t.id, cat: t.cat, title: t.title, ts: Date.now(), inputs: [{ en: 'Month', bn: 'মাস', value: all ? tr('All', 'সব') : month }],
      rows: [{ en: 'Income', bn: 'আয়', value: f.money(inc), num: inc.toFixed() }, { en: 'Expense', bn: 'ব্যয়', value: f.money(exp), num: exp.toFixed() },
        { en: 'Savings (income − expense)', bn: 'সঞ্চয় (আয় − ব্যয়)', value: f.money(inc.minus(exp)), num: inc.minus(exp).toFixed(), hl: true },
        { en: 'Others owe me', bn: 'অন্যের কাছে পাওনা', value: f.money(given), num: given.toFixed() }, { en: 'I owe others', bn: 'আমার দেনা', value: f.money(taken), num: taken.toFixed() }],
      tables: [{ titleEn: 'Entries', titleBn: 'এন্ট্রি', headersEn: ['Date', 'Type', 'Head / person', 'Wallet', 'Note', 'Amount'], headersBn: ['তারিখ', 'ধরন', 'খাত / ব্যক্তি', 'হিসাব', 'নোট', 'পরিমাণ'],
        rows: shown.map((e) => [e.date, tr(ENTRY_TYPES[e.type]?.[0] || e.type, ENTRY_TYPES[e.type]?.[1] || e.type), LOANS.includes(e.type) ? e.person || '' : e.category || '', walletName(e.account), e.note || '', f.money(e.amount)]),
        numeric: shown.map((e) => [null, null, null, null, null, String(e.amount)]) }], steps: [], notes: [] };
    body.append(
      h('div', { class: 'actions' }, h('button', { class: 'icon-btn', onclick: () => { month = shiftMonth(month, -1); all = false; render(); } }, '‹'), h('strong', { class: 'grow', style: { textAlign: 'center' } }, all ? tr('All time', 'সব সময়') : monthName(month)),
        h('button', { class: 'icon-btn', onclick: () => { month = shiftMonth(month, 1); all = false; render(); } }, '›'), h('button', { class: 'chip', 'aria-pressed': String(all), onclick: () => { all = !all; render(); } }, (all ? '✓ ' : '') + tr('All', 'সব'))),
      h('dl', { class: 'rows' }, report.rows.map((r) => row(tr(r.en, r.bn), r.value, r.hl ? 'hl' : ''))),
      inc.gt(0) ? h('p', { class: 'muted' }, tr('Savings rate: ', 'সঞ্চয়ের হার: ') + f.pct(inc.minus(exp).div(inc).times(100), 2)) : null,
      byCat.size ? chartBlock({ kind: 'donut', titleEn: 'Expense by head', titleBn: 'খাতভিত্তিক ব্যয়', labelsEn: [...byCat.keys()], labelsBn: [...byCat.keys()], values: [...byCat.values()].map((v) => v.toFixed()) }) : null,
      h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => addDialog('income') }, '+ ', tr('Income', 'আয়')), h('button', { class: 'btn primary', onclick: () => addDialog('expense') }, '− ', tr('Expense', 'ব্যয়')),
        h('input', { type: 'search', class: 'search', value: q, placeholder: tr('Search entries', 'এন্ট্রি খুঁজুন'), oninput: (e) => { q = e.target.value.trim().toLowerCase(); const pos = e.target.selectionStart; render(); const s = body.querySelector('input[type=search]'); s?.focus(); s?.setSelectionRange(pos, pos); } })),
      shown.length ? h('ul', { class: 'entries' }, shown.map((e) => { const sgn = ENTRY_TYPES[e.type]?.[2] ?? 0; return h('li', { class: 'entry' },
        h('span', { class: 'tag ' + (sgn > 0 ? 'pos' : sgn < 0 ? 'neg' : '') }, tr(ENTRY_TYPES[e.type]?.[0] || e.type, ENTRY_TYPES[e.type]?.[1] || e.type)),
        h('span', { class: 'grow' }, f.digits(e.date), ' · ', LOANS.includes(e.type) ? (e.person || '') : (catOf(e) || ''), ' · ', walletName(e.account), e.type === 'transfer' ? ' → ' + walletName(e.toAccount) : '', e.category && e.note ? ' · ' + e.note : ''),
        h('strong', {}, (sgn > 0 ? '+ ' : sgn < 0 ? '− ' : '') + f.money(e.amount)),
        h('button', { class: 'icon-btn', 'aria-label': tr('Delete', 'মুছুন'), onclick: async () => { if (await confirmDialog(tr('Delete entry?', 'এন্ট্রি মুছবেন?'), catOf(e) || e.date, tr('Delete', 'মুছুন'), tr('Cancel', 'বাতিল'), true)) { tracker.remove(e.id); render(); } } }, '🗑')); }))
        : h('p', { class: 'muted' }, tr('No entries.', 'কোনো এন্ট্রি নেই।')),
      shown.length ? exportButtons(report) : null);
  }

  function addDialog(type, preset = {}) {
    const entries = tracker.all();
    const s = { type, amount: preset.amount || '', category: '', person: preset.person || '', note: '', account: 'cash', toAccount: 'bank', date: today() };
    const err = h('p', { class: 'error' }); const dyn = h('div', { class: 'grid2' });
    const wallets = [...new Set([...WALLETS.map((w) => w[0]), ...entries.flatMap((e) => [e.account, e.toAccount]).filter(Boolean)])];
    const wSel = (val, on) => h('select', { onchange: (e) => on(e.target.value) }, wallets.map((w) => h('option', { value: w, selected: w === val }, walletName(w))));
    function draw() {
      clear(dyn);
      if (s.type === 'transfer') { dyn.append(field(tr('From', 'যেখান থেকে'), wSel(s.account, (v) => { s.account = v; })), field(tr('To', 'যেখানে'), wSel(s.toAccount, (v) => { s.toAccount = v; }))); return; }
      if (LOANS.includes(s.type)) {
        const pIn = h('input', { maxlength: 60, value: s.person, oninput: (e) => { s.person = e.target.value; } });
        const people = [...new Set(entries.filter((e) => LOANS.includes(e.type)).map((e) => e.person).filter(Boolean))];
        dyn.append(field(tr("Person's name", 'ব্যক্তির নাম'), pIn), people.length ? chips(people, (p) => { s.person = p; pIn.value = p; }) : null);
      } else {
        const cIn = h('input', { maxlength: 60, value: s.category, oninput: (e) => { s.category = e.target.value; } });
        const used = [...new Set(entries.filter((e) => e.type === s.type).map((e) => e.category).filter(Boolean))];
        const presets = (s.type === 'income' ? INCOME : EXPENSE).map((x) => tr(x[0], x[1]));
        dyn.append(field(tr('Head', 'খাত'), cIn), chips([...new Set([...used, ...presets])].slice(0, 24), (c) => { s.category = c; cIn.value = c; }));
      }
      dyn.append(field(tr('Wallet', 'কোন হিসাবে'), wSel(s.account, (v) => { s.account = v; })));
    }
    draw();
    dialog(tr('Add entry', 'এন্ট্রি যোগ'), h('div', {},
      h('div', { class: 'grid2' }, field(tr('Type', 'ধরন'), h('select', { onchange: (e) => { s.type = e.target.value; draw(); } }, Object.entries(ENTRY_TYPES).map(([k, v]) => h('option', { value: k, selected: k === s.type }, tr(v[0], v[1]))))),
        field(tr('Amount (Tk)', 'পরিমাণ (টাকা)'), h('input', { inputmode: 'decimal', value: s.amount, oninput: (e) => { s.amount = e.target.value; } }))),
      dyn, h('div', { class: 'grid2' }, field(tr('Note', 'নোট'), h('input', { maxlength: 120, oninput: (e) => { s.note = e.target.value; } })), field(tr('Date', 'তারিখ'), h('input', { type: 'date', value: s.date, onchange: (e) => { s.date = e.target.value; } }))), err),
    { actions: [{ label: tr('Cancel', 'বাতিল') }, { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: () => {
      const a = num(s.amount);
      if (!a || !a.gt(0) || a.gt('1e13')) { err.textContent = tr('Enter an amount above zero', 'শূন্যের বেশি পরিমাণ দিন'); return false; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date)) { err.textContent = tr('Choose a date', 'তারিখ বেছে নিন'); return false; }
      if (s.type === 'transfer' && s.account === s.toAccount) { err.textContent = tr('Choose two different wallets', 'দুটি আলাদা হিসাব বেছে নিন'); return false; }
      if (LOANS.includes(s.type) && !s.person.trim()) { err.textContent = tr("Enter the person's name", 'ব্যক্তির নাম লিখুন'); return false; }
      tracker.add({ type: s.type, amount: a.toFixed(), category: s.type === 'transfer' || LOANS.includes(s.type) ? '' : s.category.trim(), note: s.note.trim(), person: LOANS.includes(s.type) ? s.person.trim() : '', account: s.account, toAccount: s.type === 'transfer' ? s.toAccount : '', date: s.date });
      month = s.date.slice(0, 7); render();
    } }] });
  }

  function wallets() {
    const f = fmt(); const m = walletBalances(tracker.all()); const total = [...m.values()].reduce((a, b) => a.plus(b), D(0));
    body.append(h('dl', { class: 'rows' }, row(tr('Money in hand (all wallets)', 'হাতে মোট টাকা (সব হিসাব)'), f.money(total), 'hl'), [...m].map(([k, v]) => row(walletName(k), f.money(v)))),
      h('p', { class: 'muted' }, tr('From the entries in your book. Add an opening balance as Income to start a wallet.', 'খাতার এন্ট্রি থেকে হিসাব। শুরুর টাকা "আয়" হিসেবে যোগ করে নিন।')),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => addDialog('transfer') }, '⇄ ', tr('Transfer (e.g. bKash cash out)', 'ট্রান্সফার (যেমন: বিকাশ থেকে ক্যাশ আউট)'))));
  }

  function budget() {
    const f = fmt(); const ym = today().slice(0, 7);
    const spent = new Map(); tracker.all().filter((e) => e.type === 'expense' && e.date.startsWith(ym)).forEach((e) => { const k = catOf(e); spent.set(k, (spent.get(k) || D(0)).plus(e.amount)); });
    const bs = plans.budgets.all();
    const lim = bs.reduce((a, b) => a.plus(b.limit), D(0)), sp = [...spent.values()].reduce((a, b) => a.plus(b), D(0));
    const [y, m] = ym.split('-').map(Number); const daysLeft = new Date(Date.UTC(y, m, 0)).getUTCDate() - Number(today().slice(8)) + 1;
    const left = lim.minus(sp);
    body.append(h('h3', {}, monthName(ym)), h('dl', { class: 'rows' }, row(tr('Budget', 'বাজেট'), f.money(lim)), row(tr('Spent', 'খরচ হয়েছে'), f.money(sp)), lim.gt(0) ? row(tr('Left', 'বাকি আছে'), f.money(left), 'hl') : null),
      lim.gt(0) && left.gt(0) ? h('p', { class: 'muted' }, tr(`You can spend about ${f.money(left.div(daysLeft).floor())} a day for the rest of the month.`, `মাসের বাকি দিনগুলোতে দিনে প্রায় ${f.money(left.div(daysLeft).floor())} খরচ করতে পারবেন।`)) : null,
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => budgetDialog(null) }, '+ ', tr('Set a budget', 'বাজেট ঠিক করুন'))),
      bs.length ? h('div', {}, bs.map((b) => { const s = spent.get(b.category) || D(0); const fr = D(b.limit).gt(0) ? s.div(b.limit).toNumber() : 0; return h('div', { class: 'card glass', style: { padding: '10px', margin: '6px 0', cursor: 'pointer' }, onclick: () => budgetDialog(b) },
        h('div', { class: 'actions' }, h('strong', { class: 'grow' }, b.category), h('small', {}, f.money(s) + ' / ' + f.money(b.limit))), bar(fr, fr > 1 ? '#DC2626' : fr > 0.8 ? '#EA580C' : '#16A34A'),
        fr > 1 ? h('small', { class: 'error' }, tr('Over budget by ', 'বাজেটের চেয়ে বেশি ') + f.money(s.minus(b.limit))) : null); }))
        : h('p', { class: 'muted' }, tr('Set a monthly limit for groceries, rent, transport… and see how much is left.', 'বাজার, ভাড়া, যাতায়াত… প্রতিটির মাসিক সীমা ঠিক করুন, কত বাকি আছে দেখুন।')));
  }
  function budgetDialog(b) {
    const s = { category: b?.category || '', limit: b ? D(b.limit).toFixed() : '' }; const err = h('p', { class: 'error' });
    const cIn = h('input', { maxlength: 60, value: s.category, disabled: !!b, oninput: (e) => { s.category = e.target.value; } });
    const cats = [...new Set([...tracker.all().filter((e) => e.type === 'expense').map(catOf).filter(Boolean), ...EXPENSE.map((x) => tr(x[0], x[1]))])].slice(0, 24);
    dialog(tr('Monthly budget', 'মাসিক বাজেট'), h('div', {}, field(tr('Head', 'খাত'), cIn), b ? null : chips(cats, (c) => { s.category = c; cIn.value = c; }),
      field(tr('Limit per month ৳', 'মাসিক সীমা ৳'), h('input', { inputmode: 'decimal', value: s.limit, oninput: (e) => { s.limit = e.target.value; } })), err),
    { actions: [b ? { label: tr('Delete', 'মুছুন'), danger: true, onClick: () => { plans.budgets.remove(b.id); render(); } } : null, { label: tr('Cancel', 'বাতিল') },
      { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: () => { const v = num(s.limit); if (!s.category.trim() || !v?.gt(0)) { err.textContent = tr('Enter the head and limit', 'খাত ও সীমা লিখুন'); return false; }
        const ex = plans.budgets.all().find((x) => x.category === s.category.trim()); plans.budgets.save({ ...(b || ex || {}), category: s.category.trim(), limit: v.toFixed() }); render(); } }].filter(Boolean) });
  }

  function goals() {
    const f = fmt(); const gs = plans.goals.all();
    body.append(h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => goalDialog(null) }, '🎯 ', tr('New savings goal', 'নতুন সঞ্চয় লক্ষ্য'))),
      gs.length ? h('div', {}, gs.map((g) => { const tg = D(g.target), sv = D(g.saved || 0), fr = tg.gt(0) ? sv.div(tg).toNumber() : 0, left = tg.minus(sv);
        let perMonth = null; if (left.gt(0) && g.date) { const now = today(); const months = Math.max(1, (Number(g.date.slice(0, 4)) - Number(now.slice(0, 4))) * 12 + Number(g.date.slice(5, 7)) - Number(now.slice(5, 7))); perMonth = left.div(months).ceil(); }
        return h('div', { class: 'card glass', style: { padding: '12px', margin: '6px 0' } },
          h('div', { class: 'actions' }, h('strong', { class: 'grow' }, g.name), h('b', {}, f.pct(Math.min(100, fr * 100), 0))), bar(fr, '#16A34A'),
          h('p', {}, f.money(sv) + ' / ' + f.money(tg)), perMonth ? h('p', { class: 'muted' }, tr(`Save ${f.money(perMonth)} a month to reach it by ${f.date(g.date)}`, `${f.money(perMonth)} মাসে জমালে ${f.date(g.date)}-এর মধ্যে পৌঁছাবেন`)) : null,
          left.lte(0) ? h('p', { style: { color: '#16A34A', fontWeight: 600 } }, tr('Goal reached!', 'লক্ষ্য পূরণ হয়েছে!')) : null,
          h('div', { class: 'actions' }, h('button', { class: 'btn small', onclick: () => moveDialog(g, true) }, tr('Add money', 'টাকা জমা')), h('button', { class: 'btn ghost small', onclick: () => moveDialog(g, false) }, tr('Withdraw', 'টাকা তুলুন')), h('button', { class: 'icon-btn', onclick: () => goalDialog(g) }, '✎'))); }))
        : h('p', { class: 'muted' }, tr("Save for Hajj, a wedding, a motorcycle, children's education or an emergency fund, and track progress.", 'হজ্জ, বিয়ে, মোটরসাইকেল, সন্তানের পড়াশোনা বা জরুরি তহবিলের জন্য লক্ষ্য ঠিক করে সঞ্চয়ের অগ্রগতি দেখুন।')));
  }
  function goalDialog(g) {
    const s = { name: g?.name || '', target: g ? D(g.target).toFixed() : '', saved: g ? D(g.saved || 0).toFixed() : '', date: g?.date || String(Number(today().slice(0, 4)) + 1) + today().slice(4) }; const err = h('p', { class: 'error' });
    const nIn = h('input', { maxlength: 60, value: s.name, oninput: (e) => { s.name = e.target.value; } });
    dialog(tr('Savings goal', 'সঞ্চয় লক্ষ্য'), h('div', {}, field(tr('Goal (e.g. Hajj)', 'লক্ষ্য (যেমন: হজ্জ)'), nIn),
      chips([['Emergency fund', 'জরুরি তহবিল'], ['Hajj / Umrah', 'হজ্জ / ওমরাহ'], ['Wedding', 'বিয়ে'], ["Children's education", 'সন্তানের পড়াশোনা'], ['House / land', 'বাড়ি / জমি'], ['Motorcycle', 'মোটরসাইকেল'], ['Eid shopping', 'ঈদের কেনাকাটা']].map((x) => tr(x[0], x[1])), (c) => { s.name = c; nIn.value = c; }),
      h('div', { class: 'grid2' }, field(tr('Target ৳', 'লক্ষ্য টাকা ৳'), h('input', { inputmode: 'decimal', value: s.target, oninput: (e) => { s.target = e.target.value; } })), field(tr('Already saved ৳', 'এখন পর্যন্ত জমা ৳'), h('input', { inputmode: 'decimal', value: s.saved, oninput: (e) => { s.saved = e.target.value; } })),
        field(tr('Target date', 'লক্ষ্যের তারিখ'), h('input', { type: 'date', value: s.date, onchange: (e) => { s.date = e.target.value; } }))), err),
    { actions: [g ? { label: tr('Delete', 'মুছুন'), danger: true, onClick: () => { plans.goals.remove(g.id); render(); } } : null, { label: tr('Cancel', 'বাতিল') },
      { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: () => { const tg = num(s.target); if (!s.name.trim() || !tg?.gt(0)) { err.textContent = tr('Enter the goal and target', 'লক্ষ্য ও টাকা লিখুন'); return false; }
        plans.goals.save({ ...(g || {}), name: s.name.trim(), target: tg.toFixed(), saved: (num(s.saved) || D(0)).toFixed(), date: s.date }); render(); } }].filter(Boolean) });
  }
  function moveDialog(g, add) {
    let v = ''; const err = h('p', { class: 'error' });
    dialog(g.name + ' · ' + (add ? tr('Add money', 'টাকা জমা') : tr('Withdraw', 'টাকা তুলুন')), h('div', {}, field(tr('Amount ৳', 'টাকা ৳'), h('input', { inputmode: 'decimal', oninput: (e) => { v = e.target.value; } })), err),
      { actions: [{ label: tr('Cancel', 'বাতিল') }, { label: tr('Save', 'সংরক্ষণ'), primary: true, onClick: () => { const a = num(v); if (!a?.gt(0)) { err.textContent = tr('Enter an amount above zero', 'শূন্যের বেশি পরিমাণ দিন'); return false; }
        let n = D(g.saved || 0).plus(add ? a : a.neg()); if (n.lt(0)) n = D(0); plans.goals.save({ ...g, saved: n.toFixed() }); render(); } }] });
  }

  function loans() {
    const f = fmt(); const ls = tracker.all().filter((e) => LOANS.includes(e.type));
    const people = new Map(); ls.forEach((e) => { const p = e.person || '—'; const x = people.get(p) || { owes: D(0), iOwe: D(0) }; if (e.type === 'loan_given') x.owes = x.owes.plus(e.amount); if (e.type === 'repay_in') x.owes = x.owes.minus(e.amount); if (e.type === 'loan_taken') x.iOwe = x.iOwe.plus(e.amount); if (e.type === 'repay_out') x.iOwe = x.iOwe.minus(e.amount); people.set(p, x); });
    const tot = [...people.values()].reduce((a, x) => ({ o: a.o.plus(x.owes.gt(0) ? x.owes : 0), i: a.i.plus(x.iOwe.gt(0) ? x.iOwe : 0) }), { o: D(0), i: D(0) });
    body.append(h('dl', { class: 'rows' }, row(tr('Others owe me', 'অন্যের কাছে পাওনা'), f.money(tot.o), 'hl'), row(tr('I owe others', 'আমার দেনা'), f.money(tot.i), 'hl')),
      h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => addDialog('loan_given') }, tr('I gave a loan', 'ধার দিলাম')), h('button', { class: 'btn', onclick: () => addDialog('loan_taken') }, tr('I took a loan', 'ধার নিলাম'))),
      people.size ? h('ul', { class: 'entries' }, [...people].map(([p, x]) => h('li', { class: 'entry' }, h('strong', { class: 'grow' }, p),
        x.owes.isZero() ? null : h('span', { class: 'tag pos' }, tr('Owes me ', 'আমার পাওনা ') + f.money(x.owes)), x.iOwe.isZero() ? null : h('span', { class: 'tag neg' }, tr('I owe ', 'আমার দেনা ') + f.money(x.iOwe)),
        x.owes.isZero() && x.iOwe.isZero() ? h('span', { class: 'tag pos' }, tr('Settled', 'পরিশোধিত')) : null,
        x.owes.gt(0) ? h('button', { class: 'btn ghost small', onclick: () => addDialog('repay_in', { person: p, amount: x.owes.toFixed() }) }, tr('Got money back', 'টাকা ফেরত পেলাম')) : null,
        x.iOwe.gt(0) ? h('button', { class: 'btn ghost small', onclick: () => addDialog('repay_out', { person: p, amount: x.iOwe.toFixed() }) }, tr('I repaid', 'শোধ করলাম')) : null)))
        : h('p', { class: 'muted' }, tr('No loans recorded', 'কোনো ধার-দেনা নেই')));
  }

  function yearly() {
    const f = fmt(); const ys = String(year); const list = tracker.all().filter((e) => e.date.startsWith(ys));
    const months = Array.from({ length: 12 }, (_, i) => { const ym = ys + '-' + String(i + 1).padStart(2, '0'); const l = list.filter((e) => e.date.startsWith(ym)); return [ym, sum(l, 'income'), sum(l, 'expense')]; });
    const inc = sum(list, 'income'), exp = sum(list, 'expense'); const active = months.filter((m) => !m[1].isZero() || !m[2].isZero()).length || 1;
    body.append(h('div', { class: 'actions' }, h('button', { class: 'icon-btn', onclick: () => { year--; render(); } }, '‹'), h('strong', { class: 'grow', style: { textAlign: 'center' } }, f.digits(year)), h('button', { class: 'icon-btn', onclick: () => { year++; render(); } }, '›')),
      h('dl', { class: 'rows' }, row(tr('Income', 'আয়'), f.money(inc)), row(tr('Expense', 'ব্যয়'), f.money(exp)), row(tr('Saved', 'সঞ্চয়'), f.money(inc.minus(exp)), 'hl'), row(tr('Average monthly expense', 'গড় মাসিক ব্যয়'), f.money(exp.div(active)))),
      exp.gt(0) ? chartBlock({ kind: 'bar', titleEn: 'Expense by month', titleBn: 'মাসভিত্তিক ব্যয়', labelsEn: months.map((m) => monthName(m[0])), labelsBn: months.map((m) => monthName(m[0])), values: months.map((m) => m[2].toFixed()) }) : null,
      dataTable(null, [tr('Month', 'মাস'), tr('Income', 'আয়'), tr('Expense', 'ব্যয়'), tr('Saved', 'সঞ্চয়')], months.map((m) => [monthName(m[0]), f.money(m[1]), f.money(m[2]), f.money(m[1].minus(m[2]))])));
  }

  root.appendChild(h('section', { class: 'card glass' }, tabsEl, body, h('p', { class: 'muted' }, tr('Entries are stored only in this browser. Use Settings → Backup to keep a copy.', 'এন্ট্রি শুধু এই ব্রাউজারে থাকে। কপি রাখতে সেটিংস → ব্যাকআপ ব্যবহার করুন।'))));
  render();
}
