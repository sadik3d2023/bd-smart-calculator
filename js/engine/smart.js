// Deterministic natural-language calculator for Bangla and English (port of SmartParser.kt).
import { D, Decimal, toEnglish, evaluate } from './core.js';
import { convertArea, sqFt, AREA_UNITS, defaultLand } from './land.js';
import { convertUnit, findUnit, addYMD, todayUTC, daysBetween, toISO } from './life.js';

const NUM = '(-?\\d+(?:\\.\\d+)?)';
const nfc = (s) => s.normalize('NFC');
const L = (id) => ({ land: id });
const O = (cat, id) => ({ cat, id });
const UNIT_WORDS = [
  ['বর্গফুট', L('sqft')], ['স্কয়ার ফুট', L('sqft')], ['sq ft', L('sqft')], ['sqft', L('sqft')], ['square feet', L('sqft')], ['square foot', L('sqft')],
  ['বর্গমিটার', L('sqm')], ['sq m', L('sqm')], ['sqm', L('sqm')], ['square meters', L('sqm')], ['square meter', L('sqm')],
  ['বর্গগজ', L('sqyd')], ['square yards', L('sqyd')], ['square yard', L('sqyd')],
  ['শতাংশ', L('decimal')], ['শতক', L('decimal')], ['ডেসিমাল', L('decimal')], ['decimals', L('decimal')], ['decimal', L('decimal')], ['shotok', L('decimal')],
  ['কাঠা', L('katha')], ['katha', L('katha')], ['kathas', L('katha')], ['বিঘা', L('bigha')], ['bigha', L('bigha')], ['bighas', L('bigha')],
  ['একর', L('acre')], ['acres', L('acre')], ['acre', L('acre')], ['হেক্টর', L('hectare')], ['hectares', L('hectare')], ['hectare', L('hectare')],
  ['কিলোমিটার', O('LENGTH', 'km')], ['কিমি', O('LENGTH', 'km')], ['km', O('LENGTH', 'km')], ['kilometers', O('LENGTH', 'km')],
  ['সেন্টিমিটার', O('LENGTH', 'cm')], ['cm', O('LENGTH', 'cm')], ['মিটার', O('LENGTH', 'm')], ['meters', O('LENGTH', 'm')], ['meter', O('LENGTH', 'm')],
  ['ফুট', O('LENGTH', 'ft')], ['feet', O('LENGTH', 'ft')], ['foot', O('LENGTH', 'ft')], ['ft', O('LENGTH', 'ft')],
  ['ইঞ্চি', O('LENGTH', 'in')], ['inches', O('LENGTH', 'in')], ['inch', O('LENGTH', 'in')], ['গজ', O('LENGTH', 'yd')], ['yards', O('LENGTH', 'yd')], ['yard', O('LENGTH', 'yd')],
  ['হাত', O('LENGTH', 'hat')], ['মাইল', O('LENGTH', 'mi')], ['miles', O('LENGTH', 'mi')], ['mile', O('LENGTH', 'mi')],
  ['কেজি', O('WEIGHT', 'kg')], ['কিলোগ্রাম', O('WEIGHT', 'kg')], ['kg', O('WEIGHT', 'kg')], ['kilograms', O('WEIGHT', 'kg')],
  ['গ্রাম', O('WEIGHT', 'g')], ['grams', O('WEIGHT', 'g')], ['gram', O('WEIGHT', 'g')], ['মণ', O('WEIGHT', 'maund')], ['maund', O('WEIGHT', 'maund')], ['সের', O('WEIGHT', 'seer')], ['seer', O('WEIGHT', 'seer')],
  ['ভরি', O('WEIGHT', 'tola')], ['তোলা', O('WEIGHT', 'tola')], ['tola', O('WEIGHT', 'tola')], ['vori', O('WEIGHT', 'tola')],
  ['পাউন্ড', O('WEIGHT', 'lb')], ['pounds', O('WEIGHT', 'lb')], ['pound', O('WEIGHT', 'lb')], ['lb', O('WEIGHT', 'lb')],
  ['লিটার', O('VOLUME', 'l')], ['liters', O('VOLUME', 'l')], ['litres', O('VOLUME', 'l')], ['liter', O('VOLUME', 'l')],
  ['গ্যালন', O('VOLUME', 'gal')], ['gallons', O('VOLUME', 'gal')], ['gallon', O('VOLUME', 'gal')],
  ['সেলসিয়াস', O('TEMPERATURE', 'c')], ['celsius', O('TEMPERATURE', 'c')], ['ফারেনহাইট', O('TEMPERATURE', 'f')], ['fahrenheit', O('TEMPERATURE', 'f')],
].map(([w, u]) => [nfc(w), u]).sort((a, b) => b[0].length - a[0].length);

const fmt = (v) => { const s = D(v).toDecimalPlaces(4, Decimal.ROUND_HALF_UP); return s.toFixed(); };
const answer = (value, unitEn, unitBn, en, bn) => ({ ok: true, value: D(value), unitEn, unitBn, en, bn });
const UNCLEAR = { ok: false, en: 'I could not understand this reliably. Try e.g. "15% of 2500", "5 katha in decimal", "1000 sq ft to sq m".', bn: 'প্রশ্নটি নিশ্চিতভাবে বুঝতে পারিনি। যেমন লিখুন: "২৫০০ টাকার ১৫% কত", "৫ কাঠা কত শতাংশ", "১০০০ বর্গফুট কত বর্গমিটার"।' };

export function smartParse(query, land = defaultLand(), today = todayUTC()) {
  const q = nfc(toEnglish(query || '')).toLowerCase().replace(/,/g, '').replace(/[?？।]/g, ' ').replace(/৳/g, ' টাকা ').replace(/\s+/g, ' ').trim();
  if (!q) return UNCLEAR;
  return percentOf(q) || perPerson(q) || splitAmong(q) || duration(q, today) || conversion(q, land) || arithmetic(q) || UNCLEAR;
}

function percentOf(q) {
  const bn = new RegExp(`${NUM}\\s*(?:টাকার|টাকা এর|এর|র)\\s*${NUM}\\s*(?:%|শতাংশ|পার্সেন্ট)\\s*(লাভ|ক্ষতি|ছাড়|ডিসকাউন্ট|ভ্যাট|সুদ)?`).exec(q);
  const en = new RegExp(`${NUM}\\s*%\\s*(profit|loss|discount|vat|interest)?\\s*(?:of|on)\\s*(?:tk\\.?|taka|bdt)?\\s*${NUM}`).exec(q);
  let base, p, kind;
  if (bn) [base, p, kind] = [D(bn[1]), D(bn[2]), bn[3] || ''];
  else if (en) [base, p, kind] = [D(en[3]), D(en[1]), en[2] || ''];
  else return null;
  const part = base.times(p).div(100);
  const isMoney = /টাকা|taka|tk|bdt/.test(q) || !!kind;
  let xe = '', xb = '';
  if (['লাভ', 'profit', 'সুদ', 'interest', 'ভ্যাট', 'vat'].includes(kind)) { xe = ` Total with it = ${fmt(base.plus(part))}.`; xb = ` মোট = ${fmt(base.plus(part))}।`; }
  else if (['ক্ষতি', 'loss', 'ছাড়', 'ডিসকাউন্ট', 'discount'].includes(kind)) { xe = ` Remaining = ${fmt(base.minus(part))}.`; xb = ` বাকি থাকে = ${fmt(base.minus(part))}।`; }
  return answer(part, isMoney ? 'Taka' : '', isMoney ? 'টাকা' : '', `${fmt(base)} × ${fmt(p)} ÷ 100 = ${fmt(part)}.${xe}`, `${fmt(base)} × ${fmt(p)} ÷ ১০০ = ${fmt(part)}।${xb}`);
}
function perPerson(q) {
  const m = new RegExp(`${NUM}\\s*টাকা\\s*করে\\s*${NUM}\\s*(?:জন|জনকে|জনের|টি|টা|পিস)`).exec(q) || new RegExp(`(?:tk\\.?|taka|bdt)?\\s*${NUM}\\s*(?:tk|taka|bdt)?\\s*each\\s*(?:for|to|x)\\s*${NUM}`).exec(q);
  if (!m) return null;
  const a = D(m[1]), n = D(m[2]), t = a.times(n);
  return answer(t, 'Taka', 'টাকা', `${fmt(a)} × ${fmt(n)} = ${fmt(t)}`, `${fmt(a)} × ${fmt(n)} = ${fmt(t)}`);
}
function splitAmong(q) {
  const m = new RegExp(`${NUM}\\s*টাকা\\s*${NUM}\\s*জন(?:ে|কে|ের)?\\s*(?:মধ্যে)?\\s*(?:সমান)?\\s*ভাগ`).exec(q) || new RegExp(`${NUM}\\s*(?:tk|taka|bdt)?\\s*(?:divided|split|shared)\\s*(?:among|between|by)\\s*${NUM}`).exec(q);
  if (!m) return null;
  const a = D(m[1]), n = D(m[2]);
  if (n.isZero()) return { ok: false, en: 'Cannot divide among zero people.', bn: 'শূন্য জনের মধ্যে ভাগ করা যায় না।' };
  const each = a.div(n);
  return answer(each, 'Taka each', 'টাকা (প্রত্যেকে)', `${fmt(a)} ÷ ${fmt(n)} = ${fmt(each)}`, `${fmt(a)} ÷ ${fmt(n)} = ${fmt(each)}`);
}
function duration(q, today) {
  if (!(q.includes('দিন') || q.includes('day'))) return null;
  const y = new RegExp(`${NUM}\\s*(?:বছর|বৎসর|years?)`).exec(q)?.[1];
  const mo = new RegExp(`${NUM}\\s*(?:মাস|months?)`).exec(q)?.[1];
  const w = new RegExp(`${NUM}\\s*(?:সপ্তাহ|weeks?)`).exec(q)?.[1];
  if (y == null && mo == null && w == null) return null;
  const years = Number(y || 0), months = Number(mo || 0), weeks = Number(w || 0);
  if (!Number.isInteger(years) || !Number.isInteger(months) || !Number.isInteger(weeks)) return null;
  const days = daysBetween(today, addYMD(today, years, months, weeks * 7));
  const t = toISO(today);
  return answer(days, 'days', 'দিন', `From ${t}: ${years} years ${months} months ${weeks} weeks = ${days} days (exact calendar count).`, `আজ (${t}) থেকে গণনা: ${years} বছর ${months} মাস ${weeks} সপ্তাহ = ${days} দিন (ক্যালেন্ডার অনুযায়ী)।`);
}
const findWord = (t) => { t = t.trim(); for (const [w, u] of UNIT_WORDS) if (t.startsWith(w)) return [u, w]; return null; };
function conversion(q, land) {
  const m = new RegExp(nfc(`^${NUM}\\s*(.+?)\\s*(?:কত|=|into|to|in|সমান)\\s*(.+?)\\s*(?:হয়|হবে|কত)?$`)).exec(q);
  if (!m) return null;
  const v = D(m[1]); const f = findWord(m[2]); if (!f) return null;
  const tt = findWord(m[3].replace(/^কত/, '').trim()); if (!tt) return null;
  const [from, fw] = f, [to, tw] = tt;
  if (from.land && to.land) {
    const r = convertArea(v, from.land, to.land, land);
    const fu = AREA_UNITS.find((x) => x.id === from.land), tu = AREA_UNITS.find((x) => x.id === to.land);
    return answer(r, tu.en, tu.bn, `${fmt(v)} ${fu.en} = ${fmt(r)} ${tu.en} (1 ${fu.en} = ${fmt(sqFt(from.land, land))} sq ft; katha/bigha vary by area).`,
      `${fmt(v)} ${fu.bn} = ${fmt(r)} ${tu.bn} (১ ${fu.bn} = ${fmt(sqFt(from.land, land))} বর্গফুট; কাঠা/বিঘা এলাকাভেদে ভিন্ন হতে পারে)।`);
  }
  if (from.cat && to.cat && from.cat === to.cat) {
    const r = D(convertUnit(v.toNumber(), from.cat, from.id, to.id).toPrecision(12));
    const tu = findUnit(to.cat, to.id);
    return answer(r, tu.en, tu.bn, `${fmt(v)} ${fw} = ${fmt(r)} ${tw}`, `${fmt(v)} ${fw} = ${fmt(r)} ${tw}`);
  }
  return { ok: false, en: 'These units measure different things.', bn: 'এই দুই একক ভিন্ন জিনিস মাপে।' };
}
function arithmetic(q) {
  let e = ` ${q} `;
  for (const [w0, s] of [['যোগ', '+'], ['বিয়োগ', '-'], ['গুণ', '*'], ['ভাগ', '/'], ['plus', '+'], ['minus', '-'], ['multiplied by', '*'], ['times', '*'], ['divided by', '/'], ['into', '*'], ['x', '*']]) {
    e = e.replace(new RegExp(`(?<=[\\s\\d])${nfc(w0)}(?=[\\s\\d])`, 'g'), ` ${s} `);
  }
  e = e.replace(/টাকা/g, ' ').replace(/কত/g, ' ').replace(new RegExp(nfc('হয়'), 'g'), ' ').replace(new RegExp(nfc('হবে'), 'g'), ' ').replace(/সমান/g, ' ')
    .replace(/what is/g, ' ').replace(/calculate/g, ' ').replace(/=/g, ' ').trim();
  if (!e || !/\d/.test(e)) return null;
  if (!/^[\d\s+\-*/().%^×÷π]+$/.test(e)) return null;
  try { const v = evaluate(e, true); return answer(v, '', '', `${e} = ${fmt(v)}`, `${e} = ${fmt(v)}`); } catch { return null; }
}
