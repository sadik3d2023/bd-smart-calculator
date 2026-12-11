// Declarative calculator framework (mirrors ToolModel.kt / Dsl.kt of the Android app).
import { D, Decimal, parseNumber, toEnglish, toBangla, formatNumber, formatDouble, Rational } from '../engine/core.js';
import { AREA_UNITS, LENGTH_UNITS } from '../engine/land.js';
import { parseISO, todayUTC, ymd, BANGLA_MONTHS_BN } from '../engine/life.js';

export class InputError extends Error { constructor(en, bn) { super(en); this.en = en; this.bn = bn ?? en; } }
export const L = (en, bn) => [en, bn ?? en];

// ── Field helpers ──
export const num = (key, en, bn, def = '', o = {}) => ({ key, label: L(en, bn), type: 'number', def, unit: o.unit, optional: !!o.optional, neg: !!o.neg, int: !!o.int, hint: o.hint, when: o.when });
export const text = (key, en, bn, def = '', o = {}) => ({ key, label: L(en, bn), type: 'text', def, optional: o.optional ?? true, hint: o.hint, when: o.when });
export const choice = (key, en, bn, options, def, o = {}) => ({ key, label: L(en, bn), type: 'choice', options, def: def ?? options[0][0], when: o.when });
export const sw = (key, en, bn, def = false) => ({ key, label: L(en, bn), type: 'switch', def: String(def) });
export const date = (key, en, bn, def = 'today') => ({ key, label: L(en, bn), type: 'date', def });
export const time = (key, en, bn, def = '09:00') => ({ key, label: L(en, bn), type: 'time', def });
export const group = (key, en, bn, rowEn, rowBn, sub, rows = 2, minRows = 1) => ({ key, label: L(en, bn), type: 'group', sub, rows, minRows, rowLabel: L(rowEn, rowBn) });
export const opt = (id, en, bn) => [id, L(en, bn)];
export const AREA_OPTIONS = AREA_UNITS.map((u) => [u.id, L(u.en, u.bn)]);
export const LENGTH_OPTIONS = LENGTH_UNITS.map((u) => [u.id, L(u.en, u.bn)]);
export const PRICE_UNIT_OPTIONS = ['decimal', 'katha', 'bigha', 'acre', 'sqft', 'sqm'].map((id) => { const u = AREA_UNITS.find((x) => x.id === id); return [u.id, L(u.en, u.bn)]; });
export const TK = L('Tk', 'টাকা'), FT = L('ft', 'ফুট'), INCH = L('inch', 'ইঞ্চি'), PCT = L('%', '%'), MONTHS = L('months', 'মাস'), YEARS = L('years', 'বছর');
export const unitName = (id) => { const u = AREA_UNITS.find((x) => x.id === id); return L(u.en, u.bn); };

// ── Inputs ──
export class Inputs {
  constructor(fields, values = {}, groups = {}) { this.fields = fields; this.values = values; this.groups = groups; }
  field(k) { return this.fields.find((f) => f.key === k); }
  label(k) { return this.field(k)?.label ?? L(k, k); }
  raw(k) { const v = this.values[k]; return v ?? this.field(k)?.def ?? ''; }
  str(k) { return String(this.raw(k)).trim(); }
  bool(k) { return this.raw(k) === 'true' || this.raw(k) === true; }
  choice(k) { return this.raw(k) || this.field(k)?.options?.[0]?.[0] || ''; }
  num(k) { return Inputs.parseNum(this.raw(k), this.label(k), this.field(k)?.neg); }
  numOr(k, d) { return String(this.raw(k)).trim() === '' ? D(d) : this.num(k); }
  numOrNull(k) { return String(this.raw(k)).trim() === '' ? null : this.num(k); }
  dbl(k) { return this.num(k).toNumber(); }
  dblOr(k, d) { return this.numOr(k, d).toNumber(); }
  int(k) {
    const v = this.num(k), l = this.label(k);
    if (!v.isInteger()) throw new InputError(`${l[0]}: enter a whole number`, `${l[1]}: পূর্ণ সংখ্যা লিখুন`);
    if (v.gt(1000000)) throw new InputError(`${l[0]} is too large`, `${l[1]} অনেক বড়`);
    return v.toNumber();
  }
  intOr(k, d) { return String(this.raw(k)).trim() === '' ? d : this.int(k); }
  date(k) {
    const s = this.raw(k); if (s === 'today' || !s) return todayUTC();
    try { return parseISO(s); } catch { const l = this.label(k); throw new InputError(`${l[0]}: choose a date`, `${l[1]}: তারিখ বেছে নিন`); }
  }
  time(k) {
    const s = toEnglish(this.raw(k)).trim(); const m = /^(\d{1,2}):(\d{2})$/.exec(s);
    if (!m || +m[1] > 23 || +m[2] > 59) { const l = this.label(k); throw new InputError(`${l[0]}: use HH:MM (24-hour)`, `${l[1]}: ঘণ্টা:মিনিট (২৪ ঘণ্টা) লিখুন`); }
    return +m[1] * 60 + +m[2];
  }
  rows(k) { const f = this.field(k); if (!f) return []; return (this.groups[k] || []).map((r) => new Inputs(f.sub, r)); }
  static parseNum(s, label, neg) {
    if (String(s ?? '').trim() === '') throw new InputError(`${label[0]} is required`, `${label[1]} দিন`);
    const v = parseNumber(s);
    if (!v) throw new InputError(`${label[0]}: enter a valid number`, `${label[1]}: সঠিক সংখ্যা লিখুন`);
    if (!neg && v.isNeg() && !v.isZero()) throw new InputError(`${label[0]} cannot be negative`, `${label[1]} ঋণাত্মক হতে পারে না`);
    if (v.abs().gt('1e15')) throw new InputError(`${label[0]} is too large`, `${label[1]} অনেক বড়`);
    return v;
  }
}

// ── Output / report ──
export class Output {
  constructor() { this.rows = []; this.tables = []; this.steps = []; this.notes = []; this.charts = []; }
  chart(title, kind, items) { if (!items.length || items.every(([, v]) => D(v).isZero())) return; this.charts.push({ titleEn: title[0], titleBn: title[1], kind, labelsEn: items.map(([l]) => l[0]), labelsBn: items.map(([l]) => l[1]), values: items.map(([, v]) => D(v).toFixed()) }); }
  row(label, value, num = null, highlight = false) { this.rows.push({ en: label[0], bn: label[1], value: String(value), num: num == null ? null : D(num).toFixed(), hl: !!highlight }); }
  step(en, bn) { this.steps.push({ en, bn: bn ?? en }); }
  note(en, bn) { if (Array.isArray(en)) [en, bn] = en; this.notes.push({ en, bn: bn ?? en }); }
  table(title, headers, rows, numeric = []) { this.tables.push({ titleEn: title[0], titleBn: title[1], headersEn: headers.map((h) => h[0]), headersBn: headers.map((h) => h[1]), rows, numeric }); }
}

// ── Formatting context ──
export function makeFmt(s) {
  const bangla = s.digits === 'bn' || (s.digits === 'auto' && s.lang === 'bn');
  const lakh = s.grouping !== 'intl';
  const precision = s.precision ?? 2;
  const f = {
    bangla, lakh, precision,
    digits: (t) => (bangla ? toBangla(String(t)) : String(t)),
    num: (v, dec = precision) => (typeof v === 'number' ? formatDouble(v, { maxDecimals: dec, bangla, lakh }) : formatNumber(v, { maxDecimals: dec, bangla, lakh })),
    int: (v) => formatNumber(D(v), { maxDecimals: 0, bangla, lakh }),
    money: (v) => '৳ ' + formatNumber(D(v), { maxDecimals: 2, minDecimals: 2, bangla, lakh }),
    pct: (v, dec = 2) => f.num(v, dec) + '%',
    frac: (r) => f.digits(r.toString()),
    calc: (v) => {
      v = D(v); const a = v.abs();
      if (!a.isZero() && (a.gte('1e15') || a.lt('1e-9'))) return f.digits(v.toExponential(10).replace(/0+e/, 'e').replace('.e', 'e').toUpperCase());
      return formatNumber(v, { maxDecimals: 10, bangla, lakh });
    },
    date: (t) => {
      const [y, m, d] = ymd(t);
      if (s.lang === 'bn') return toBangla(`${d} `) + BANGLA_EN_MONTHS_BN[m - 1] + toBangla(` ${y}`);
      return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    },
    dateTime: (ms) => {
      const d = new Date(ms); const p = (n) => String(n).padStart(2, '0');
      return f.digits(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`);
    },
  };
  return f;
}
const BANGLA_EN_MONTHS_BN = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
export { BANGLA_MONTHS_BN };

export function makeCtx(settings) {
  const fmt = makeFmt(settings);
  return {
    settings, lang: settings.lang, bn: settings.lang === 'bn', fmt,
    land: { decimalSqFt: D(settings.decimalSqFt || '435.6'), kathaSqFt: D(settings.kathaSqFt || '720'), kathaPerBigha: D(settings.kathaPerBigha || '20') },
    t: (l) => (settings.lang === 'bn' ? l[1] : l[0]),
  };
}

/** Wraps engine errors (plain Error) as friendly bilingual input errors. */
export function guard(fn, bn) {
  try { return fn(); } catch (e) { if (e instanceof InputError) throw e; throw new InputError(e.message, bn || e.message); }
}
export const parseFrac = (s, label) => {
  try { return Rational.parse(toEnglish(s).replace('%', '')); } catch { throw new InputError(`${label[0]}: write like 3/4`, `${label[1]}: ৩/৪ এভাবে লিখুন`); }
};
export { D, Decimal, Rational, toEnglish };
