// Date, units, family, education, utility and everyday calculators (port of LifeTools.kt).
import { D, InputError, L, num, text, choice, sw, date, time, group, opt, TK, PCT } from './dsl.js';
import { tool } from './mathLand.js';
import * as M from '../engine/money.js';
import * as K from '../engine/life.js';

const DAY = 86400000;
const bd = (x) => D(x).toSignificantDigits(15);
const HIJRI_NOTE = L('Hijri date uses the tabular Islamic calendar. Actual dates in Bangladesh follow moon sighting and may differ by 1–2 days; adjust in Settings if needed.',
  'হিজরি তারিখ গাণিতিক ইসলামি ক্যালেন্ডার অনুযায়ী। বাংলাদেশে চাঁদ দেখার উপর নির্ভর করে প্রকৃত তারিখ ১–২ দিন ভিন্ন হতে পারে।');
const WEEKEND_OPTIONS = [opt('fs', 'Friday & Saturday', 'শুক্র ও শনি'), opt('f', 'Friday only', 'শুধু শুক্রবার'), opt('ss', 'Saturday & Sunday', 'শনি ও রবি'), opt('none', 'No weekend', 'কোনো ছুটি নেই')];
const weekend = (id) => ({ fs: [5, 6], f: [5], ss: [6, 0] }[id] || []);
const SYS_OPTIONS = Object.values(K.GRADING).map((s) => opt(s.id, s.en, s.bn));
const KM = L('km', 'কিমি');

const periodRow = (c, o, p, label) => o.row(label, c.bn ? `${c.fmt.int(p.years)} বছর ${c.fmt.int(p.months)} মাস ${c.fmt.int(p.days)} দিন` : `${p.years} years ${p.months} months ${p.days} days`, null, true);
function calendarRows(c, o, t) {
  const f = c.fmt, b = K.toBangla(t), h = K.toHijri(t, Number(c.settings.hijriAdjust || 0));
  o.row(L('Gregorian', 'ইংরেজি'), f.date(t));
  o.row(L('Bangla (Bangladesh calendar)', 'বাংলা (বঙ্গাব্দ)'), c.bn ? `${f.int(b.day)} ${K.BANGLA_MONTHS_BN[b.month - 1]} ${f.digits(b.year)} বঙ্গাব্দ` : `${b.day} ${K.BANGLA_MONTHS_EN[b.month - 1]} ${b.year} BS`);
  o.row(L('Hijri (approx.)', 'হিজরি (আনুমানিক)'), c.bn ? `${f.int(h.day)} ${K.HIJRI_MONTHS_BN[h.month - 1]} ${f.digits(h.year)} হিজরি` : `${h.day} ${K.HIJRI_MONTHS_EN[h.month - 1]} ${h.year} AH`);
}
const wrap = (fn, en, bn) => { try { return fn(); } catch (e) { if (e instanceof InputError) throw e; throw new InputError(en ?? e.message, bn); } };

export const lifeTools = () => [
  // ── Date ──
  tool('age', 'date', L('Age Calculator', 'বয়স ক্যালকুলেটর'), L('Exact age and next birthday', 'সঠিক বয়স ও পরবর্তী জন্মদিন'), '🎂', [
    date('dob', 'Date of birth', 'জন্ম তারিখ', '2000-01-01'), date('on', 'Age on date', 'যে তারিখে বয়স', 'today'),
  ], (c, i, o) => {
    const f = c.fmt, a = wrap(() => K.age(i.date('dob'), i.date('on')), 'Birth date is after the selected date', 'জন্ম তারিখ নির্বাচিত তারিখের পরে');
    periodRow(c, o, a, L('Age', 'বয়স'));
    o.row(L('Total months', 'মোট মাস'), f.int(a.totalMonths), a.totalMonths); o.row(L('Total weeks', 'মোট সপ্তাহ'), f.int(a.totalWeeks), a.totalWeeks);
    o.row(L('Total days', 'মোট দিন'), f.int(a.totalDays), a.totalDays);
    o.row(L('Next birthday in', 'পরবর্তী জন্মদিন'), f.int(a.nextBirthdayInDays) + ' ' + c.t(L('days', 'দিন পর')), a.nextBirthdayInDays);
    const wd = new Date(i.date('dob')).getUTCDay();
    o.row(L('Born on', 'জন্মবার'), c.bn ? K.WEEKDAYS_BN[wd] : K.WEEKDAYS_EN[wd]);
    calendarRows(c, o, i.date('dob'));
  }, 'age boyosh birthday'),

  tool('date_diff', 'date', L('Date Difference', 'তারিখের পার্থক্য'), L('Days, weeks, months and years between dates', 'দুই তারিখের মাঝে দিন, সপ্তাহ, মাস, বছর'), '📆', [
    date('a', 'From', 'শুরু', 'today'), date('b', 'To', 'শেষ', 'today'), sw('incl', 'Include end date', 'শেষ দিনও গণনা'),
  ], (c, i, o) => {
    const f = c.fmt; let [s, e] = [i.date('a'), i.date('b')]; if (s > e) [s, e] = [e, s];
    const p = K.period(s, e), days = K.daysBetween(s, e) + (i.bool('incl') ? 1 : 0);
    periodRow(c, o, p, L('Difference', 'পার্থক্য'));
    o.row(L('Days', 'দিন'), f.int(days), days); o.row(L('Weeks', 'সপ্তাহ'), f.num(days / 7, 2), bd(days / 7));
    o.row(L('Months (total)', 'মোট মাস'), f.int(p.years * 12 + p.months), p.years * 12 + p.months); o.row(L('Hours', 'ঘণ্টা'), f.int(days * 24), days * 24);
  }, 'date difference day counter'),

  tool('date_add', 'date', L('Add / Subtract Date', 'তারিখ যোগ / বিয়োগ'), L('Find a date after or before a period', 'নির্দিষ্ট সময় পরে বা আগে কোন তারিখ'), '🗓️', [
    date('d', 'Start date', 'শুরুর তারিখ', 'today'), choice('op', 'Operation', 'প্রক্রিয়া', [opt('add', 'Add', 'যোগ'), opt('sub', 'Subtract', 'বিয়োগ')]),
    num('y', 'Years', 'বছর', '0', { int: true }), num('m', 'Months', 'মাস', '0', { int: true }), num('dd', 'Days', 'দিন', '0', { int: true }),
  ], (c, i, o) => {
    const s = i.choice('op') === 'add' ? 1 : -1;
    let r = K.addYMD(i.date('d'), s * i.int('y'), 0, 0); r = K.addYMD(r, 0, s * i.int('m'), s * i.int('dd'));
    if (!Number.isFinite(r) || Math.abs(new Date(r).getUTCFullYear()) > 9999) throw new InputError('Date out of range', 'তারিখ সীমার বাইরে');
    o.row(L('Result date', 'ফলাফলের তারিখ'), c.fmt.date(r), null, true);
    calendarRows(c, o, r);
    o.row(L('Days from start', 'শুরু থেকে দিন'), c.fmt.int(K.daysBetween(i.date('d'), r)));
  }, 'add days due date'),

  tool('time_diff', 'date', L('Time Difference', 'সময়ের পার্থক্য'), L('Hours and minutes between two times', 'দুই সময়ের মাঝে ঘণ্টা ও মিনিট'), '⏱️', [
    date('d1', 'Start date', 'শুরুর তারিখ', 'today'), time('t1', 'Start time (24h)', 'শুরুর সময় (২৪ ঘণ্টা)', '09:00'),
    date('d2', 'End date', 'শেষ তারিখ', 'today'), time('t2', 'End time (24h)', 'শেষ সময় (২৪ ঘণ্টা)', '17:30'),
    num('rate', 'Hourly rate (optional)', 'ঘণ্টাপ্রতি মজুরি (ঐচ্ছিক)', '', { optional: true, unit: TK }),
  ], (c, i, o) => {
    const f = c.fmt, mins = Math.abs((i.date('d2') - i.date('d1')) / 60000 + i.time('t2') - i.time('t1'));
    const h = Math.floor(mins / 60), m = mins % 60;
    o.row(L('Duration', 'সময়কাল'), c.bn ? `${f.int(h)} ঘণ্টা ${f.int(m)} মিনিট` : `${h} h ${m} min`, null, true);
    o.row(L('Total minutes', 'মোট মিনিট'), f.int(mins), mins); o.row(L('Decimal hours', 'দশমিক ঘণ্টা'), f.num(mins / 60, 2), bd(mins / 60));
    const r = i.numOrNull('rate'); if (r) { const pay = r.times(mins).div(60); o.row(L('Pay', 'মজুরি'), f.money(pay), pay); }
  }, 'time hours minutes overtime'),

  tool('working_days', 'date', L('Working Days', 'কর্মদিবস'), L('Excluding weekends and holidays', 'সাপ্তাহিক ও অন্যান্য ছুটি বাদে'), '💼', [
    date('a', 'From', 'শুরু', 'today'), date('b', 'To', 'শেষ', 'today'), choice('we', 'Weekend', 'সাপ্তাহিক ছুটি', WEEKEND_OPTIONS),
    group('hol', 'Other holidays', 'অন্যান্য ছুটি', 'Holiday', 'ছুটি', [date('d', 'Date', 'তারিখ', 'today')], 0, 0),
  ], (c, i, o) => {
    const f = c.fmt, a = i.date('a'), b = i.date('b');
    const total = Math.abs(K.daysBetween(a, b)) + 1;
    if (total > 366 * 200) throw new InputError('Range is too long', 'সময়সীমা অনেক বড়');
    const n = K.workingDays(a, b, weekend(i.choice('we')), [...new Set(i.rows('hol').map((r) => r.date('d')))]);
    o.row(L('Working days', 'কর্মদিবস'), f.int(n), n, true); o.row(L('Total days (inclusive)', 'মোট দিন (দুই প্রান্তসহ)'), f.int(total), total);
    o.row(L('Days off', 'ছুটির দিন'), f.int(total - n), total - n);
  }, 'working days office'),

  tool('birthday', 'date', L('Birthday / Event Countdown', 'জন্মদিন / ইভেন্ট কাউন্টডাউন'), L('Days left until a date', 'কোনো তারিখ আসতে কত দিন বাকি'), '🎉', [
    date('d', 'Birthday or event date', 'জন্মদিন বা ইভেন্টের তারিখ', '2000-12-16'), sw('yearly', 'Repeats every year', 'প্রতি বছর ঘুরে আসে', true),
  ], (c, i, o) => {
    const f = c.fmt, today = K.todayUTC(), src = i.date('d'); let target = src;
    if (i.bool('yearly')) {
      const ty = K.ymd(today)[0], sy = K.ymd(src)[0];
      target = K.addYMD(src, ty - sy, 0, 0); if (target < today) target = K.addYMD(src, ty - sy + 1, 0, 0);
    }
    const days = K.daysBetween(today, target);
    if (days < 0) o.row(L('Passed', 'পার হয়েছে'), f.int(-days) + ' ' + c.t(L('days ago', 'দিন আগে')), null, true);
    else o.row(L('Days left', 'বাকি দিন'), f.int(days), days, true);
    o.row(L('On', 'তারিখ'), f.date(target));
    if (i.bool('yearly')) o.row(L('Turning / anniversary', 'পূর্ণ হবে'), f.int(K.ymd(target)[0] - K.ymd(src)[0]) + ' ' + c.t(L('years', 'বছর')));
  }, 'birthday countdown event'),

  tool('calendar_convert', 'date', L('Bangla, English & Hijri Date', 'বাংলা, ইংরেজি ও হিজরি তারিখ'), L('Convert between calendars', 'ক্যালেন্ডারের মধ্যে রূপান্তর'), '📅', [
    choice('mode', 'From', 'যা থেকে', [opt('g', 'English (Gregorian) date', 'ইংরেজি তারিখ'), opt('b', 'Bangla date', 'বাংলা তারিখ')]),
    date('d', 'Date', 'তারিখ', 'today'),
    num('by', 'Bangla year', 'বঙ্গাব্দ', '1433', { int: true, when: ['mode', ['b']] }),
    choice('bm', 'Bangla month', 'বাংলা মাস', K.BANGLA_MONTHS_EN.map((en, k) => opt(String(k + 1), en, K.BANGLA_MONTHS_BN[k])), '1', { when: ['mode', ['b']] }),
    num('bd', 'Day', 'দিন', '1', { int: true, when: ['mode', ['b']] }),
  ], (c, i, o) => {
    const g = i.choice('mode') === 'g' ? i.date('d') : wrap(() => K.fromBangla(i.int('by'), Number(i.choice('bm')), i.int('bd')), 'This Bangla date does not exist', 'এই বাংলা তারিখটি নেই');
    calendarRows(c, o, g);
    o.note('Bangla dates follow the revised Bangladesh calendar (Pohela Boishakh = 14 April).', 'বাংলা তারিখ বাংলাদেশের সংশোধিত বঙ্গাব্দ অনুযায়ী (পহেলা বৈশাখ = ১৪ এপ্রিল)।');
    o.note(HIJRI_NOTE);
  }, 'bangla date hijri arabic calendar bongabdo'),

  tool('duration_days', 'date', L('Day / Month / Year Counter', 'দিন / মাস / বছর গণনা'), L('Convert years, months, weeks to days', 'বছর, মাস, সপ্তাহকে দিনে রূপান্তর'), '⏳', [
    num('y', 'Years', 'বছর', '0', { int: true }), num('m', 'Months', 'মাস', '0', { int: true }), num('w', 'Weeks', 'সপ্তাহ', '0', { int: true }), num('d', 'Days', 'দিন', '0', { int: true }),
    date('from', 'Counting from', 'যে তারিখ থেকে', 'today'),
  ], (c, i, o) => {
    const f = c.fmt, from = i.date('from'), end = K.addYMD(K.addYMD(from, i.int('y'), 0, 0), 0, i.int('m'), i.int('w') * 7 + i.int('d'));
    if (Math.abs(new Date(end).getUTCFullYear()) > 9999) throw new InputError('Date out of range', 'তারিখ সীমার বাইরে');
    const days = K.daysBetween(from, end);
    o.row(L('Total days', 'মোট দিন'), f.int(days), days, true);
    o.row(L('Total weeks', 'মোট সপ্তাহ'), f.num(days / 7, 2), bd(days / 7)); o.row(L('Total hours', 'মোট ঘণ্টা'), f.int(days * 24), days * 24);
    o.row(L('Ends on', 'শেষ হবে'), f.date(from + days * DAY));
    o.note('Months and years are counted on the real calendar from the start date.', 'শুরুর তারিখ থেকে প্রকৃত ক্যালেন্ডার ধরে মাস ও বছর গণনা করা হয়েছে।');
  }, 'days counter'),

  // ── Units / Family (custom screens) ──
  tool('unit_converter', 'units', L('Unit Converter', 'একক রূপান্তর'), L('Length, weight, volume, temperature and 10 more', 'দৈর্ঘ্য, ওজন, আয়তন, তাপমাত্রা ও আরও ১০টি'), '📐', null, null, 'convert unit length weight kg maund seer'),
  tool('finance_tracker', 'family', L('Income & Expense Book', 'আয়-ব্যয়ের খাতা'), L('Daily entries, loans and monthly summary', 'দৈনিক এন্ট্রি, ধার ও মাসিক সারাংশ'), '👛', null, null, 'expense tracker ledger khata hisab'),

  tool('family_budget', 'family', L('Family Budget', 'পারিবারিক বাজেট'), L('Monthly income vs. expenses', 'মাসিক আয় বনাম ব্যয়'), '👨‍👩‍👧', [
    group('inc', 'Income', 'আয়', 'Income', 'আয়', [text('name', 'Source', 'উৎস'), num('amt', 'Amount', 'পরিমাণ', '', { unit: TK })], 2),
    group('exp', 'Expenses', 'ব্যয়', 'Expense', 'ব্যয়', [text('name', 'Item (rent, bazar, school…)', 'খাত (ভাড়া, বাজার, স্কুল…)'), num('amt', 'Amount', 'পরিমাণ', '', { unit: TK })], 4),
  ], (c, i, o) => {
    const f = c.fmt, exp = i.rows('exp'), b = M.budget(i.rows('inc').map((r) => r.num('amt')), exp.map((r) => r.num('amt')));
    o.row(L('Total income', 'মোট আয়'), f.money(b.income), b.income); o.row(L('Total expenses', 'মোট ব্যয়'), f.money(b.expenses), b.expenses);
    o.row(b.balance.gte(0) ? L('Savings', 'সঞ্চয়') : L('Deficit', 'ঘাটতি'), f.money(b.balance.abs()), b.balance, true);
    if (b.savingsRate) o.row(L('Savings rate', 'সঞ্চয়ের হার'), f.pct(b.savingsRate));
    o.chart(L('Income vs expenses', 'আয় বনাম ব্যয়'), 'bar', [[L('Income', 'আয়'), b.income], [L('Expenses', 'ব্যয়'), b.expenses]]);
    o.chart(L('Where the money goes', 'টাকা কোথায় যায়'), 'donut', exp.map((r, k) => { const n = r.str('name') || String(k + 1); return [L(n, n), r.num('amt')]; }).filter(([, v]) => v.gt(0)));
    if (b.expenses.gt(0)) o.table(L('Where the money goes', 'টাকা কোথায় যায়'), [L('Item', 'খাত'), L('Amount', 'পরিমাণ'), L('Share', 'অংশ')],
      exp.map((r, k) => [r.str('name') || String(k + 1), f.money(r.num('amt')), f.pct(r.num('amt').div(b.expenses).times(100))]));
  }, 'budget family monthly'),

  tool('expense_split', 'family', L('Expense Sharing', 'খরচ ভাগাভাগি'), L('Who pays whom after a shared trip or meal', 'একসাথে খরচের পর কে কাকে দেবে'), '🔀', [
    group('p', 'People and what they paid', 'ব্যক্তি ও তাদের খরচ', 'Person', 'ব্যক্তি', [text('name', 'Name', 'নাম'), num('paid', 'Paid', 'খরচ করেছেন', '0', { unit: TK })], 3, 2),
  ], (c, i, o) => {
    const f = c.fmt, map = new Map();
    i.rows('p').forEach((r, k) => map.set(r.str('name') || String(k + 1), r.num('paid')));
    if (map.size < 2) throw new InputError('Add at least two people with different names', 'ভিন্ন নামে অন্তত দুইজন দিন');
    const s = M.splitExpenses([...map.entries()]);
    o.row(L('Total spent', 'মোট খরচ'), f.money(s.total), s.total); o.row(L("Each person's share", 'প্রত্যেকের ভাগ'), f.money(s.each));
    if (!s.transfers.length) o.row(L('Settlement', 'সমন্বয়'), c.t(L('Everyone is settled', 'সবাই সমান খরচ করেছেন')), null, true);
    s.transfers.forEach(([from, to, amt]) => o.row(L(`${from} → ${to}`, `${from} → ${to}`), f.money(amt), amt, true));
  }, 'split share trip mess'),

  tool('loan_tracker', 'family', L('Loan Repayment Tracker', 'ঋণ পরিশোধ ট্র্যাকার'), L('Remaining balance after paid installments', 'পরিশোধিত কিস্তির পর বাকি'), '💸', [
    num('p', 'Loan amount', 'ঋণের পরিমাণ', '', { unit: TK }), num('r', 'Interest rate (yearly)', 'সুদের হার (বার্ষিক)', '', { unit: PCT }),
    num('n', 'Total installments (months)', 'মোট কিস্তি (মাস)', '12', { int: true }), num('paid', 'Installments paid', 'পরিশোধিত কিস্তি', '0', { int: true }),
  ], (c, i, o) => {
    const f = c.fmt, l = wrap(() => M.loan(i.num('p'), i.num('r'), i.int('n')), 'Check amount and months', 'পরিমাণ ও মাস যাচাই করুন');
    const paid = Math.min(Math.max(i.int('paid'), 0), l.schedule.length);
    const bal = paid === 0 ? i.num('p') : l.schedule[paid - 1].balance;
    const pi = l.schedule.slice(0, paid).reduce((a, r) => a.plus(r.interest), D(0));
    o.row(L('Installment', 'কিস্তি'), f.money(l.emi), l.emi); o.row(L('Remaining balance', 'বাকি ঋণ'), f.money(bal), bal, true);
    o.row(L('Installments left', 'বাকি কিস্তি'), f.int(l.schedule.length - paid)); o.row(L('Paid so far', 'এ পর্যন্ত পরিশোধ'), f.money(l.emi.times(paid)));
    o.row(L('Interest paid so far', 'এ পর্যন্ত সুদ'), f.money(pi), pi);
    o.row(L('Progress', 'অগ্রগতি'), f.pct(D(paid * 100).div(l.schedule.length)));
  }, 'loan tracker'),

  // ── Education ──
  tool('board_gpa', 'education', L('SSC / HSC GPA', 'এসএসসি / এইচএসসি জিপিএ'), L('Board GPA with 4th subject', 'চতুর্থ বিষয়সহ বোর্ড জিপিএ'), '🎓', [
    group('subs', 'Subjects (marks out of full marks)', 'বিষয়সমূহ (প্রাপ্ত নম্বর)', 'Subject', 'বিষয়',
      [text('name', 'Subject', 'বিষয়'), num('m', 'Marks', 'নম্বর'), num('f', 'Full marks', 'পূর্ণ নম্বর', '100'), sw('opt', '4th / optional subject', 'চতুর্থ / ঐচ্ছিক বিষয়')], 6),
  ], (c, i, o) => {
    const f = c.fmt, subs = i.rows('subs').map((r, k) => ({ name: r.str('name') || String(k + 1), marks: r.dbl('m'), full: r.dbl('f'), optional: r.bool('opt') }));
    if (subs.filter((s) => s.optional).length > 1) throw new InputError('Only one optional (4th) subject is allowed', 'শুধু একটি চতুর্থ বিষয় দেওয়া যায়');
    const r = wrap(() => K.boardGpa(subs), null, 'নম্বর ০ থেকে পূর্ণ নম্বরের মধ্যে দিন');
    o.row(L('GPA', 'জিপিএ'), f.num(r.gpa, 2) + ' (' + r.letter + ')', r.gpa, true);
    if (r.failed) o.note('Failed in a compulsory subject, so GPA is 0.00 (F).', 'আবশ্যিক বিষয়ে অকৃতকার্য, তাই জিপিএ ০.০০ (F)।');
    o.table(L('Subject grades', 'বিষয়ভিত্তিক গ্রেড'), [L('Subject', 'বিষয়'), L('Marks %', 'নম্বর %'), L('Grade', 'গ্রেড'), L('Point', 'পয়েন্ট')],
      r.graded.map(([s, g]) => [s.name + (s.optional ? ' *' : ''), f.num((s.marks / s.full) * 100, 1), g.letter, f.num(g.point, 2)]));
    o.step('GPA = sum of compulsory points (+ optional point above 2) ÷ number of compulsory subjects, max 5.00', 'জিপিএ = আবশ্যিক বিষয়ের পয়েন্টের যোগফল (+ চতুর্থ বিষয়ের ২-এর উপরের পয়েন্ট) ÷ আবশ্যিক বিষয়ের সংখ্যা, সর্বোচ্চ ৫.০০');
  }, 'ssc hsc gpa result jsc'),

  tool('university_gpa', 'education', L('University GPA (Credits)', 'বিশ্ববিদ্যালয় জিপিএ (ক্রেডিট)'), L('Credit-weighted GPA, UGC scale', 'ক্রেডিটভিত্তিক জিপিএ, ইউজিসি স্কেল'), '🏅', [
    choice('sys', 'Grading system', 'গ্রেডিং পদ্ধতি', SYS_OPTIONS, 'ugc'),
    group('subs', 'Courses', 'কোর্সসমূহ', 'Course', 'কোর্স', [text('name', 'Course', 'কোর্স'), num('m', 'Marks %', 'নম্বর %'), num('c', 'Credits', 'ক্রেডিট', '3')], 4),
  ], (c, i, o) => {
    const f = c.fmt, sys = K.GRADING[i.choice('sys')], subs = i.rows('subs').map((r, k) => ({ name: r.str('name') || String(k + 1), marks: r.dbl('m'), full: 100, credit: r.dbl('c') }));
    const r = wrap(() => K.weightedGpa(subs, sys), null, 'নম্বর ০–১০০ ও ক্রেডিট শূন্যের বেশি দিন');
    o.row(L('GPA', 'জিপিএ'), f.num(r.gpa, 2) + ' (' + r.letter + ')', r.gpa, true);
    o.row(L('Total credits', 'মোট ক্রেডিট'), f.num(subs.reduce((a, s) => a + s.credit, 0), 1));
    o.table(L('Course grades', 'কোর্সভিত্তিক গ্রেড'), [L('Course', 'কোর্স'), L('Credit', 'ক্রেডিট'), L('Grade', 'গ্রেড'), L('Point', 'পয়েন্ট')],
      r.graded.map(([s, g]) => [s.name, f.num(s.credit, 1), g.letter, f.num(g.point, 2)]));
  }, 'university cgpa gpa credit'),

  tool('cgpa', 'education', L('CGPA (Semesters)', 'সিজিপিএ (সেমিস্টার)'), L('Combine semester GPAs by credits', 'সেমিস্টারের জিপিএ ক্রেডিটসহ যোগ'), '📈', [
    group('sem', 'Semesters', 'সেমিস্টার', 'Semester', 'সেমিস্টার', [num('g', 'GPA', 'জিপিএ'), num('c', 'Credits', 'ক্রেডিট', '15')], 2),
    num('target', 'Target CGPA (optional)', 'লক্ষ্য সিজিপিএ (ঐচ্ছিক)', '', { optional: true }), num('next', 'Next semester credits', 'পরের সেমিস্টারের ক্রেডিট', '15', { optional: true }),
  ], (c, i, o) => {
    const f = c.fmt, s = i.rows('sem').map((r) => [r.dbl('g'), r.dbl('c')]);
    if (s.some((x) => x[0] > 5)) throw new InputError('GPA cannot be above 5', 'জিপিএ ৫ এর বেশি হতে পারে না');
    const cg = wrap(() => K.cgpa(s), 'Credits must be above zero', 'ক্রেডিট শূন্যের বেশি দিন'), done = s.reduce((a, x) => a + x[1], 0);
    o.row(L('CGPA', 'সিজিপিএ'), f.num(cg, 2), cg, true); o.row(L('Credits completed', 'সম্পন্ন ক্রেডিট'), f.num(done, 1));
    const target = i.numOrNull('target'), next = i.numOrNull('next');
    if (target && next && next.gt(0)) {
      const need = (target.toNumber() * (done + next.toNumber()) - cg * done) / next.toNumber();
      o.row(L('GPA needed next semester', 'পরের সেমিস্টারে দরকারি জিপিএ'), need > 4 ? c.t(L(`Not reachable (needs ${need.toFixed(2)})`, `অর্জন সম্ভব নয় (${f.num(need, 2)} দরকার)`)) : f.num(Math.max(need, 0), 2));
    }
  }, 'cgpa semester'),

  tool('marks_percent', 'education', L('Marks, Percentage & Grade', 'নম্বর, শতাংশ ও গ্রেড'), L('Percentage and grade from marks', 'নম্বর থেকে শতাংশ ও গ্রেড'), '📝', [
    num('m', 'Marks obtained', 'প্রাপ্ত নম্বর'), num('f', 'Full marks', 'পূর্ণ নম্বর', '100'), choice('sys', 'Grading system', 'গ্রেডিং পদ্ধতি', SYS_OPTIONS, 'board'),
  ], (c, i, o) => {
    const f = c.fmt, pct = wrap(() => K.percent(i.dbl('m'), i.dbl('f')), 'Marks must be between 0 and full marks', 'নম্বর ০ থেকে পূর্ণ নম্বরের মধ্যে দিন');
    const sys = K.GRADING[i.choice('sys')], g = K.grade(sys, pct);
    o.row(L('Percentage', 'শতাংশ'), f.pct(pct), bd(pct), true); o.row(L('Grade', 'গ্রেড'), g.letter); o.row(L('Grade point', 'গ্রেড পয়েন্ট'), f.num(g.point, 2));
    o.table(L('Grading scale', 'গ্রেডিং স্কেল'), [L('Marks from', 'নম্বর থেকে'), L('Grade', 'গ্রেড'), L('Point', 'পয়েন্ট')], sys.bands.map((b) => [f.num(b.min, 0) + '%', b.letter, f.num(b.point, 2)]));
  }, 'marks percentage grade result'),

  tool('weighted_average', 'education', L('Weighted Average / Exam Result', 'ভারিত গড় / পরীক্ষার ফলাফল'), L('Class tests, midterm, final with weights', 'ক্লাস টেস্ট, মিডটার্ম, ফাইনাল ভারসহ'), '⚖️', [
    group('parts', 'Components', 'অংশসমূহ', 'Component', 'অংশ', [text('name', 'Name', 'নাম'), num('score', 'Score %', 'নম্বর %'), num('w', 'Weight %', 'ভার %')], 3),
  ], (c, i, o) => {
    const f = c.fmt, parts = i.rows('parts').map((r) => [r.dbl('score'), r.dbl('w')]), tw = parts.reduce((a, p) => a + p[1], 0);
    if (!(tw > 0)) throw new InputError('Weights must add up to more than zero', 'ভারের যোগফল শূন্যের বেশি হতে হবে');
    const avg = parts.reduce((a, p) => a + p[0] * p[1], 0) / tw;
    o.row(L('Weighted result', 'ভারিত ফলাফল'), f.pct(avg), bd(avg), true);
    if (Math.abs(tw - 100) > 0.001) o.note(`Weights add up to ${tw.toFixed(1)}%, result is normalised.`, `ভারের যোগফল ${f.num(tw, 1)}%, ফলাফল সমন্বয় করা হয়েছে।`);
    o.row(L('Simple average', 'সাধারণ গড়'), f.pct(parts.reduce((a, p) => a + p[0], 0) / parts.length));
  }, 'weighted average exam'),

  // ── Utility ──
  tool('electricity_bill', 'utility', L('Electricity Bill', 'বিদ্যুৎ বিল'), L('Slab tariff, demand charge and VAT', 'স্ল্যাব দর, ডিমান্ড চার্জ ও ভ্যাট'), '⚡', [
    choice('mode', 'Units from', 'ইউনিট', [opt('units', 'Units used', 'ব্যবহৃত ইউনিট'), opt('meter', 'Meter readings', 'মিটার রিডিং')]),
    num('units', 'Units (kWh)', 'ইউনিট (কিলোওয়াট-ঘণ্টা)', '', { when: ['mode', ['units']] }),
    num('prev', 'Previous reading', 'আগের রিডিং', '', { when: ['mode', ['meter']] }), num('cur', 'Current reading', 'বর্তমান রিডিং', '', { when: ['mode', ['meter']] }),
    num('load', 'Sanctioned load', 'অনুমোদিত লোড', '2', { unit: L('kW', 'কিলোওয়াট') }),
    num('s1', '0–75 rate', '০–৭৫ দর', '5.26', { unit: TK }), num('s2', '76–200 rate', '৭৬–২০০ দর', '8.50', { unit: TK }), num('s3', '201–300 rate', '২০১–৩০০ দর', '9.10', { unit: TK }),
    num('s4', '301–400 rate', '৩০১–৪০০ দর', '9.62', { unit: TK }), num('s5', '401–600 rate', '৪০১–৬০০ দর', '15.01', { unit: TK }), num('s6', 'Above 600 rate', '৬০০+ দর', '17.35', { unit: TK }),
    num('life', 'Lifeline rate (≤50 units)', 'লাইফলাইন দর (≤৫০ ইউনিট)', '4.63', { unit: TK }), num('demand', 'Demand charge per kW', 'কিলোওয়াট প্রতি ডিমান্ড চার্জ', '42', { unit: TK }),
    num('meter', 'Meter rent', 'মিটার ভাড়া', '40', { unit: TK }), num('vat', 'VAT', 'ভ্যাট', '5', { unit: PCT }),
  ], (c, i, o) => {
    const f = c.fmt;
    const units = i.choice('mode') === 'units' ? i.num('units') : i.num('cur').minus(i.num('prev'));
    if (units.isNeg()) throw new InputError('Current reading is lower than previous', 'বর্তমান রিডিং আগের চেয়ে কম');
    const t = { slabs: [[75, i.num('s1')], [125, i.num('s2')], [100, i.num('s3')], [100, i.num('s4')], [200, i.num('s5')], [null, i.num('s6')]], lifelineLimit: 50, lifelineRate: i.num('life'), demandPerKw: i.num('demand'), meterRent: i.num('meter'), vat: i.num('vat') };
    const b = K.electricityBill(units, i.num('load'), t);
    o.row(L('Units', 'ইউনিট'), f.num(units, 2), units);
    o.table(L('Energy charge by slab', 'স্ল্যাব অনুযায়ী বিদ্যুৎ চার্জ'), [L('Units', 'ইউনিট'), L('Rate', 'দর'), L('Charge', 'চার্জ')],
      b.breakdown.map(([u, r, ch]) => [f.num(u), f.num(r), f.money(ch)]), b.breakdown.map(([u, r, ch]) => [u.toFixed(), r.toFixed(), ch.toFixed()]));
    o.row(L('Energy charge', 'বিদ্যুৎ চার্জ'), f.money(b.energy), b.energy); o.row(L('Demand charge', 'ডিমান্ড চার্জ'), f.money(b.demand), b.demand);
    o.row(L('Meter rent', 'মিটার ভাড়া'), f.money(b.meterRent), b.meterRent); o.row(L('VAT', 'ভ্যাট'), f.money(b.vat), b.vat);
    o.row(L('Estimated bill', 'আনুমানিক বিল'), f.money(b.total), b.total, true);
    o.note('Default rates are BERC residential (LT-A) energy rates as revised in June 2026 (0–75 and lifeline slabs unchanged after BERC withdrew that part of the increase). Demand charge and meter rent are typical values; check your bill. Tariffs change; edit the rates to match your latest bill.',
      'ডিফল্ট দর জুন ২০২৬-এ সংশোধিত বিইআরসি আবাসিক (এলটি-এ) দর (বিইআরসি বৃদ্ধি প্রত্যাহার করায় লাইফলাইন ও ০–৭৫ স্ল্যাব অপরিবর্তিত)। ডিমান্ড চার্জ ও মিটার ভাড়া সাধারণ মান; বিল দেখে নিন। দর পরিবর্তন হয়; সর্বশেষ বিল দেখে দর বদলে নিন।');
  }, 'electricity bill desco dpdc bpdb palli bidyut'),

  tool('appliance', 'utility', L('Appliance Consumption', 'যন্ত্রের বিদ্যুৎ খরচ'), L('Daily and monthly units and cost', 'দৈনিক ও মাসিক ইউনিট ও খরচ'), '💡', [
    group('a', 'Appliances', 'যন্ত্রসমূহ', 'Appliance', 'যন্ত্র', [text('name', 'Appliance', 'যন্ত্র'), num('w', 'Watt', 'ওয়াট'), num('h', 'Hours per day', 'দৈনিক ঘণ্টা'), num('q', 'Quantity', 'সংখ্যা', '1', { int: true })], 3),
    num('rate', 'Average price per unit', 'প্রতি ইউনিটের গড় দাম', '8', { unit: TK }), num('days', 'Days in month', 'মাসের দিন', '30', { int: true }),
  ], (c, i, o) => {
    const f = c.fmt, days = i.int('days'), list = i.rows('a').map((r, k) => ({ name: r.str('name') || String(k + 1), watt: r.dbl('w'), hours: r.dbl('h'), qty: r.int('q') }));
    const [d, m] = wrap(() => K.consumption(list, days), 'Hours must be 0–24', 'ঘণ্টা ০–২৪ এর মধ্যে দিন');
    o.row(L('Daily units', 'দৈনিক ইউনিট'), f.num(d, 2) + ' kWh', bd(d)); o.row(L('Monthly units', 'মাসিক ইউনিট'), f.num(m, 1) + ' kWh', bd(m), true);
    const cost = i.num('rate').times(bd(m)); o.row(L('Monthly cost (approx.)', 'মাসিক খরচ (আনুমানিক)'), f.money(cost), cost);
    o.row(L('Total load', 'মোট লোড'), f.num(list.reduce((a, x) => a + x.watt * x.qty, 0) / 1000, 3) + ' kW');
    o.table(L('By appliance', 'যন্ত্রভিত্তিক'), [L('Appliance', 'যন্ত্র'), L('kWh/month', 'ইউনিট/মাস')], list.map((x) => [x.name, f.num((x.watt * x.hours * x.qty * days) / 1000, 1)]));
  }, 'fan light ac fridge watt'),

  tool('watt_kw', 'utility', L('Watt, Volt & Ampere', 'ওয়াট, ভোল্ট ও অ্যাম্পিয়ার'), L('P = V × I, W ↔ kW, horsepower', 'P = V × I, ওয়াট ↔ কিলোওয়াট, অশ্বশক্তি'), '🔌', [
    num('w', 'Watt (leave empty to find)', 'ওয়াট (জানতে খালি রাখুন)', '', { optional: true }), num('v', 'Volt', 'ভোল্ট', '220', { optional: true }), num('a', 'Ampere', 'অ্যাম্পিয়ার', '', { optional: true }),
  ], (c, i, o) => {
    const f = c.fmt, n = (k) => i.numOrNull(k)?.toNumber() ?? null, W = n('w'), V = n('v'), A = n('a');
    let w, v, a;
    if (W == null && V != null && A != null) [w, v, a] = [V * A, V, A];
    else if (V == null && W != null && A != null && A !== 0) [w, v, a] = [W, W / A, A];
    else if (A == null && W != null && V != null && V !== 0) [w, v, a] = [W, V, W / V];
    else throw new InputError('Fill exactly two of watt, volt and ampere', 'ওয়াট, ভোল্ট ও অ্যাম্পিয়ারের যেকোনো দুটি দিন');
    o.row(L('Watt', 'ওয়াট'), f.num(w, 2) + ' W', bd(w), true); o.row(L('Kilowatt', 'কিলোওয়াট'), f.num(w / 1000, 4) + ' kW'); o.row(L('Volt', 'ভোল্ট'), f.num(v, 2) + ' V'); o.row(L('Ampere', 'অ্যাম্পিয়ার'), f.num(a, 3) + ' A');
    o.row(L('Horsepower', 'অশ্বশক্তি'), f.num(w / 745.7, 3) + ' hp'); o.row(L('Units per hour', 'ঘণ্টায় ইউনিট'), f.num(w / 1000, 3) + ' kWh');
  }, 'watt volt ampere kw hp'),

  tool('solar', 'utility', L('Solar System Estimate', 'সোলার সিস্টেম হিসাব'), L('Panels, battery and inverter size', 'প্যানেল, ব্যাটারি ও ইনভার্টারের মাপ'), '☀️', [
    num('wh', 'Daily energy need', 'দৈনিক বিদ্যুৎ চাহিদা', '1500', { unit: L('Wh', 'ওয়াট-ঘণ্টা') }), num('peak', 'Highest load at once', 'একসাথে সর্বোচ্চ লোড', '500', { unit: L('W', 'ওয়াট') }),
    num('sun', 'Sun hours per day', 'দৈনিক রোদ (ঘণ্টা)', '4.5'), num('pw', 'Panel size', 'প্যানেলের মাপ', '300', { unit: L('W', 'ওয়াট') }),
    choice('bv', 'Battery voltage', 'ব্যাটারির ভোল্টেজ', [opt('12', '12 V', '১২ ভোল্ট'), opt('24', '24 V', '২৪ ভোল্ট'), opt('48', '48 V', '৪৮ ভোল্ট')]), num('days', 'Backup days', 'ব্যাকআপ দিন', '1'),
  ], (c, i, o) => {
    const f = c.fmt, s = wrap(() => K.solar(i.dbl('wh'), i.dbl('peak'), i.dbl('sun'), i.dbl('pw'), Number(i.choice('bv')), i.dbl('days')), 'Values must be above zero', 'মানগুলো শূন্যের বেশি দিন');
    o.row(L('Panel capacity needed', 'প্রয়োজনীয় প্যানেল ক্ষমতা'), f.num(s.needW, 0) + ' W', bd(s.needW)); o.row(L('Number of panels', 'প্যানেলের সংখ্যা'), f.int(s.panels), s.panels, true);
    o.row(L('Battery capacity', 'ব্যাটারির ক্ষমতা'), f.num(s.batteryAh, 0) + ' Ah @ ' + f.digits(i.choice('bv')) + 'V', bd(s.batteryAh)); o.row(L('Inverter size', 'ইনভার্টারের মাপ'), f.num(s.inverterVa, 0) + ' VA', bd(s.inverterVa));
    o.note('Rough sizing: 25% system loss, 50% battery depth of discharge, 25% inverter headroom. Get a site survey before buying.', 'আনুমানিক হিসাব: ২৫% সিস্টেম লস, ব্যাটারির ৫০% ডিসচার্জ, ইনভার্টারে ২৫% অতিরিক্ত। কেনার আগে বিশেষজ্ঞের পরামর্শ নিন।');
  }, 'solar panel battery ips'),

  // ── Other ──
  tool('bmi', 'other', L('BMI', 'বিএমআই'), L('Body mass index with Asian cut-offs', 'এশীয় মানদণ্ডসহ বডি মাস ইনডেক্স'), '⚖️', [
    num('kg', 'Weight', 'ওজন', '', { unit: L('kg', 'কেজি') }), choice('hu', 'Height in', 'উচ্চতার একক', [opt('ftin', 'Feet + inch', 'ফুট + ইঞ্চি'), opt('cm', 'Centimetre', 'সেন্টিমিটার')]),
    num('ft', 'Feet', 'ফুট', '5', { when: ['hu', ['ftin']] }), num('in', 'Inch', 'ইঞ্চি', '6', { when: ['hu', ['ftin']] }), num('cm', 'Centimetre', 'সেন্টিমিটার', '', { when: ['hu', ['cm']] }),
  ], (c, i, o) => {
    const f = c.fmt, cm = i.choice('hu') === 'cm' ? i.dbl('cm') : (i.dbl('ft') * 12 + i.dbl('in')) * 2.54;
    const b = wrap(() => K.bmi(i.dbl('kg'), cm), null, 'ওজন ১–৫০০ কেজি ও উচ্চতা ৩০–২৭২ সেমি দিন');
    o.row(L('BMI', 'বিএমআই'), f.num(b.bmi, 1), bd(b.bmi), true); o.row(L('WHO category', 'ডব্লিউএইচও শ্রেণি'), c.t(K.BMI_CAT[b.who])); o.row(L('Asian category', 'এশীয় শ্রেণি'), c.t(K.BMI_CAT[b.asian]));
    o.row(L('Healthy weight range', 'সুস্থ ওজনের সীমা'), f.num(b.min, 1) + ' – ' + f.num(b.max, 1) + ' kg');
    o.note('BMI is a screening number, not a diagnosis or medical advice. Talk to a doctor about your health.', 'বিএমআই একটি প্রাথমিক নির্দেশক, রোগনির্ণয় বা চিকিৎসা পরামর্শ নয়। স্বাস্থ্য বিষয়ে চিকিৎসকের পরামর্শ নিন।');
  }, 'bmi weight health', L('Not medical advice.', 'চিকিৎসা পরামর্শ নয়।')),

  tool('fuel_cost', 'other', L('Fuel Cost', 'জ্বালানি খরচ'), L('Fuel needed and trip cost', 'প্রয়োজনীয় জ্বালানি ও যাত্রার খরচ'), '⛽', [
    num('d', 'Distance', 'দূরত্ব', '', { unit: KM }), num('m', 'Mileage', 'মাইলেজ', '12', { unit: L('km/L', 'কিমি/লিটার') }), num('p', 'Fuel price per litre', 'প্রতি লিটারের দাম', '165', { unit: TK }), sw('rt', 'Round trip', 'যাওয়া-আসা'),
  ], (c, i, o) => {
    const f = c.fmt, [l, cost] = wrap(() => K.fuelCost(i.dbl('d'), i.dbl('m'), i.dbl('p'), i.bool('rt')), 'Mileage must be above zero', 'মাইলেজ শূন্যের বেশি দিন');
    o.row(L('Fuel needed', 'প্রয়োজনীয় জ্বালানি'), f.num(l, 2) + ' L', bd(l)); o.row(L('Fuel cost', 'জ্বালানি খরচ'), f.money(bd(cost)), bd(cost), true);
    o.note('Default is the octane price for December 2026 (Tk 165; petrol 160, diesel 135). Prices are set by the government each month; with online rates on, the latest checked price is filled in.', 'ডিফল্ট ডিসেম্বর ২০২৬-এর অকটেনের দাম (১৬৫ টাকা; পেট্রল ১৬০, ডিজেল ১৩৫)। সরকার প্রতি মাসে দাম ঠিক করে; অনলাইন রেট চালু থাকলে সর্বশেষ যাচাই করা দাম বসে।');
  }, 'fuel petrol octane diesel cng'),

  tool('travel_cost', 'other', L('Travel Distance & Cost', 'ভ্রমণের দূরত্ব ও খরচ'), L('Trip cost per person with tolls', 'টোলসহ জনপ্রতি ভ্রমণ খরচ'), '🚗', [
    num('d', 'Total distance', 'মোট দূরত্ব', '', { unit: KM }), num('m', 'Mileage', 'মাইলেজ', '12', { unit: L('km/L', 'কিমি/লিটার') }), num('p', 'Fuel price per litre', 'প্রতি লিটারের দাম', '165', { unit: TK }),
    num('toll', 'Tolls & ferry', 'টোল ও ফেরি', '0', { unit: TK }), num('other', 'Food, driver, other', 'খাবার, চালক, অন্যান্য', '0', { unit: TK }), num('people', 'People', 'জন', '1', { int: true }),
    num('speed', 'Average speed (optional)', 'গড় গতি (ঐচ্ছিক)', '', { optional: true, unit: L('km/h', 'কিমি/ঘণ্টা') }),
  ], (c, i, o) => {
    const f = c.fmt;
    if (i.int('people') < 1) throw new InputError('Mileage and people must be above zero', 'মাইলেজ ও জন শূন্যের বেশি দিন');
    const [, fuel] = wrap(() => K.fuelCost(i.dbl('d'), i.dbl('m'), i.dbl('p')), 'Mileage and people must be above zero', 'মাইলেজ ও জন শূন্যের বেশি দিন');
    const total = fuel + i.dbl('toll') + i.dbl('other'), per = total / i.int('people');
    o.row(L('Total trip cost', 'মোট খরচ'), f.money(bd(total)), bd(total)); o.row(L('Per person', 'জনপ্রতি'), f.money(bd(per)), bd(per), true);
    const s = i.numOrNull('speed');
    if (s && s.gt(0)) { const h = i.dbl('d') / s.toNumber(), hh = Math.floor(h), mm = Math.floor((h % 1) * 60); o.row(L('Travel time', 'যাত্রার সময়'), c.bn ? `${f.int(hh)} ঘণ্টা ${f.int(mm)} মিনিট` : `${hh} h ${mm} min`); }
  }, 'travel trip tour'),

  tool('speed', 'other', L('Speed, Distance & Time', 'গতি, দূরত্ব ও সময়'), L('Find any one from the other two', 'যেকোনো দুটি থেকে তৃতীয়টি'), '🏎️', [
    num('d', 'Distance (km)', 'দূরত্ব (কিমি)', '', { optional: true }), num('s', 'Speed (km/h)', 'গতি (কিমি/ঘণ্টা)', '', { optional: true }), num('t', 'Time (hours)', 'সময় (ঘণ্টা)', '', { optional: true }),
  ], (c, i, o) => {
    const f = c.fmt, n = (k) => i.numOrNull(k)?.toNumber() ?? null;
    const [d, s, t] = wrap(() => K.speedDistanceTime(n('d'), n('s'), n('t')), 'Fill exactly two values (speed/time above zero)', 'ঠিক দুটি মান দিন (গতি/সময় শূন্যের বেশি)');
    o.row(L('Distance', 'দূরত্ব'), f.num(d, 3) + ' km', bd(d)); o.row(L('Speed', 'গতি'), f.num(s, 3) + ' km/h · ' + f.num(s / 3.6, 3) + ' m/s', bd(s)); o.row(L('Time', 'সময়'), f.num(t, 3) + ' h (' + f.num(t * 60, 1) + ' min)', bd(t));
  }, 'speed distance time'),

  tool('data_usage', 'other', L('Internet Data Usage', 'ইন্টারনেট ডেটা ব্যবহার'), L('Estimate monthly GB by activity', 'কাজ অনুযায়ী মাসিক জিবি অনুমান'), '📶', [
    num('browsing', 'Web browsing (h/day)', 'ব্রাউজিং (ঘণ্টা/দিন)', '1'), num('social', 'Facebook / social (h/day)', 'ফেসবুক / সোশ্যাল (ঘণ্টা/দিন)', '1'), num('video_sd', 'Video SD (h/day)', 'ভিডিও এসডি (ঘণ্টা/দিন)', '0'),
    num('video_hd', 'Video HD (h/day)', 'ভিডিও এইচডি (ঘণ্টা/দিন)', '0'), num('video_call', 'Video calls (h/day)', 'ভিডিও কল (ঘণ্টা/দিন)', '0'), num('audio_call', 'Voice calls on apps (h/day)', 'অ্যাপে কল (ঘণ্টা/দিন)', '0'),
    num('music', 'Music streaming (h/day)', 'গান (ঘণ্টা/দিন)', '0'), num('days', 'Days', 'দিন', '30', { int: true }),
  ], (c, i, o) => {
    const f = c.fmt, keys = Object.keys(K.DATA_RATES);
    if (keys.some((k) => i.dbl(k) > 24)) throw new InputError('Hours per day cannot exceed 24', 'দিনে ২৪ ঘণ্টার বেশি হতে পারে না');
    const gb = (keys.reduce((a, k) => a + K.DATA_RATES[k] * i.dbl(k), 0) * i.int('days')) / 1024;
    o.row(L('Estimated data', 'আনুমানিক ডেটা'), f.num(gb, 2) + ' GB', bd(gb), true); o.row(L('Per day', 'প্রতিদিন'), f.num((gb * 1024) / Math.max(i.int('days'), 1), 0) + ' MB');
    o.note('Typical rates: browsing 60 MB/h, social 150 MB/h, SD video 700 MB/h, HD video 1.5 GB/h. Real use varies by app and quality.', 'সাধারণ হার: ব্রাউজিং ৬০ এমবি/ঘণ্টা, সোশ্যাল ১৫০, এসডি ভিডিও ৭০০, এইচডি ভিডিও ১.৫ জিবি/ঘণ্টা। অ্যাপ ও মানভেদে ভিন্ন হয়।');
  }, 'data mb gb internet'),

  tool('package_compare', 'other', L('Mobile Package Comparison', 'মোবাইল প্যাকেজ তুলনা'), L('Cost per GB and per day', 'প্রতি জিবি ও প্রতিদিনের খরচ'), '📱', [
    group('p', 'Packages', 'প্যাকেজসমূহ', 'Package', 'প্যাকেজ', [text('name', 'Name', 'নাম'), num('price', 'Price', 'দাম', '', { unit: TK }), num('gb', 'Data (GB)', 'ডেটা (জিবি)', '0'), num('min', 'Minutes', 'মিনিট', '0'), num('days', 'Validity (days)', 'মেয়াদ (দিন)', '30', { int: true })], 3, 2),
  ], (c, i, o) => {
    const f = c.fmt, list = i.rows('p').map((r, k) => ({ name: r.str('name') || String(k + 1), price: r.dbl('price'), gb: r.dbl('gb'), days: r.int('days') }));
    if (list.some((p) => p.days < 1)) throw new InputError('Validity must be at least 1 day', 'মেয়াদ অন্তত ১ দিন দিন');
    const cmp = list.map((p) => ({ p, perGb: p.gb > 0 ? p.price / p.gb : null, perDay: p.price / p.days })).sort((a, b) => (a.perGb ?? Infinity) - (b.perGb ?? Infinity));
    o.table(L('Comparison (cheapest data first)', 'তুলনা (সবচেয়ে সস্তা ডেটা আগে)'), [L('Package', 'প্যাকেজ'), L('Tk/GB', 'টাকা/জিবি'), L('Tk/day', 'টাকা/দিন'), L('GB/day', 'জিবি/দিন')],
      cmp.map((x) => [x.p.name, x.perGb == null ? '–' : f.num(x.perGb, 2), f.num(x.perDay, 2), f.num(x.p.gb / x.p.days, 2)]));
    const best = cmp.find((x) => x.perGb != null);
    if (best) o.row(L('Best value for data', 'ডেটার জন্য সবচেয়ে সাশ্রয়ী'), best.p.name + ' (' + f.money(bd(best.perGb)) + '/GB)', null, true);
  }, 'mobile package gp robi banglalink teletalk internet'),

  tool('recipe', 'other', L('Recipe Quantity Adjuster', 'রেসিপির পরিমাণ সমন্বয়'), L('Scale ingredients for more or fewer people', 'বেশি বা কম মানুষের জন্য উপকরণ'), '🍲', [
    num('from', 'Recipe serves', 'রেসিপি কতজনের', '4'), num('to', 'You want to serve', 'আপনি রাঁধবেন কতজনের', '10'),
    group('ing', 'Ingredients', 'উপকরণ', 'Ingredient', 'উপকরণ', [text('name', 'Ingredient', 'উপকরণ'), num('q', 'Quantity', 'পরিমাণ'), text('u', 'Unit (g, cup…)', 'একক (গ্রাম, কাপ…)')], 3),
  ], (c, i, o) => {
    const f = c.fmt, from = i.dbl('from'), to = i.dbl('to');
    if (!(from > 0 && to > 0)) throw new InputError('Servings must be above zero', 'জনসংখ্যা শূন্যের বেশি দিন');
    o.row(L('Multiply by', 'গুণ করুন'), '× ' + f.num(to / from, 3), null, true);
    o.table(L('New quantities', 'নতুন পরিমাণ'), [L('Ingredient', 'উপকরণ'), L('Original', 'আগের'), L('New', 'নতুন')],
      i.rows('ing').map((r, k) => [r.str('name') || String(k + 1), f.num(r.dbl('q'), 2) + ' ' + r.str('u'), f.num((r.dbl('q') * to) / from, 2) + ' ' + r.str('u')]));
  }, 'recipe cooking'),

  tool('percent_change', 'other', L('Percentage Change', 'শতাংশ পরিবর্তন'), L('Increase or decrease between two values', 'দুই মানের মধ্যে বৃদ্ধি বা হ্রাস'), '📉', [
    num('old', 'Old value', 'আগের মান', '', { neg: true }), num('new', 'New value', 'নতুন মান', '', { neg: true }),
  ], (c, i, o) => {
    const oldV = i.num('old'), newV = i.num('new');
    if (oldV.isZero()) throw new InputError('Old value cannot be zero', 'আগের মান শূন্য হতে পারে না');
    const ch = newV.minus(oldV).div(oldV.abs()).times(100);
    o.row(ch.gte(0) ? L('Increase', 'বৃদ্ধি') : L('Decrease', 'হ্রাস'), c.fmt.pct(ch.abs()), ch, true);
    o.row(L('Difference', 'পার্থক্য'), c.fmt.num(newV.minus(oldV)));
  }, 'increase decrease change'),

  tool('tip', 'other', L('Tip & Bill Split', 'টিপ ও বিল ভাগ'), L('Tip amount and per person', 'টিপ ও জনপ্রতি'), '🍽️', [
    num('bill', 'Bill', 'বিল', '', { unit: TK }), num('tip', 'Tip', 'টিপ', '10', { unit: PCT }), num('people', 'People', 'জন', '1', { int: true }),
  ], (c, i, o) => {
    const f = c.fmt; if (i.int('people') < 1) throw new InputError('People must be at least 1', 'জন অন্তত ১ হতে হবে');
    const t = i.num('bill').times(i.num('tip')).div(100), total = i.num('bill').plus(t), per = total.div(i.int('people'));
    o.row(L('Tip', 'টিপ'), f.money(t), t); o.row(L('Total', 'মোট'), f.money(total), total); o.row(L('Per person', 'জনপ্রতি'), f.money(per), per, true);
  }, 'tip restaurant'),

  tool('random', 'other', L('Random Number / Lottery', 'র‍্যান্ডম সংখ্যা / লটারি'), L('Fair random picks', 'নিরপেক্ষ র‍্যান্ডম বাছাই'), '🎲', [
    num('min', 'From', 'থেকে', '1', { neg: true, int: true }), num('max', 'To', 'পর্যন্ত', '100', { neg: true, int: true }), num('n', 'How many', 'কয়টি', '1', { int: true }), sw('u', 'No repeats', 'পুনরাবৃত্তি নয়', true),
  ], (c, i, o) => {
    const r = wrap(() => K.randomNumbers(i.int('min'), i.int('max'), i.int('n'), i.bool('u')), null, 'পরিসীমা ও সংখ্যা সঠিক দিন');
    o.row(L('Result', 'ফলাফল'), r.map((x) => c.fmt.int(x)).join(', '), null, true);
    o.note('Generated with a cryptographically secure random source.', 'নিরাপদ র‍্যান্ডম উৎস থেকে তৈরি।');
  }, 'random lottery dice'),
];
