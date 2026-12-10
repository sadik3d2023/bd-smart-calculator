// Core numbers: exact decimals (decimal.js), Bengali digits, lakh/crore formatting, amount in words,
// exact fractions and the calculator expression evaluator. Ported from the Android app's :engine module.
import DecimalBase from '../vendor/decimal.mjs';

export const Decimal = DecimalBase.clone({ precision: 34, rounding: DecimalBase.ROUND_HALF_EVEN, toExpNeg: -40, toExpPos: 60 });
export const D = (x) => (x instanceof Decimal ? x : new Decimal(typeof x === 'number' ? String(x) : x));
export const ZERO = D(0), ONE = D(1), HUNDRED = D(100);

// ── Digits ──
const BN = '০১২৩৪৫৬৭৮৯';
export const toBangla = (t) => String(t).replace(/[0-9]/g, (c) => BN[+c]);
export const toEnglish = (t) => String(t).replace(/[০-৯]/g, (c) => String(BN.indexOf(c)));

// ── Formatting ──
function groupIntl(s) { return s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function groupLakh(s) {
  if (s.length <= 3) return s;
  const last3 = s.slice(-3), rest = s.slice(0, -3);
  return rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3;
}
/** Formats with at most maxDecimals decimals (trailing zeros removed down to minDecimals). */
export function formatNumber(value, { maxDecimals = 2, minDecimals = 0, bangla = false, lakh = true } = {}) {
  let v = D(value).toDecimalPlaces(maxDecimals, Decimal.ROUND_HALF_UP);
  let plain = v.abs().toFixed(maxDecimals);
  if (plain.includes('.')) {
    let [i, f] = plain.split('.');
    f = f.replace(/0+$/, '');
    while (f.length < minDecimals) f += '0';
    plain = f ? `${i}.${f}` : i;
  } else if (minDecimals > 0) plain += '.' + '0'.repeat(minDecimals);
  const [ip, fp] = plain.split('.');
  const neg = v.isNegative() && !v.isZero();
  const s = (neg ? '-' : '') + (lakh ? groupLakh(ip) : groupIntl(ip)) + (fp ? '.' + fp : '');
  return bangla ? toBangla(s) : s;
}
export function formatDouble(x, opts = {}) {
  const { maxDecimals = 6, bangla = false } = opts;
  if (Number.isNaN(x)) return 'NaN';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '-∞';
  const a = Math.abs(x);
  if (a !== 0 && (a >= 1e15 || a < 1e-6)) {
    let s = x.toExponential(maxDecimals).replace(/0+e/, 'e').replace('.e', 'e').toUpperCase();
    return bangla ? toBangla(s) : s;
  }
  return formatNumber(D(x.toPrecision(15)), { ...opts, maxDecimals });
}
/** Parses user input that may contain Bengali digits, commas, spaces or ৳. Returns Decimal or null. */
export function parseNumber(text) {
  if (text == null) return null;
  const c = toEnglish(String(text)).replace(/,/g, '').replace(/৳/g, '').replace(/tk/gi, '').replace(/\s/g, '').replace(/−/g, '-').trim();
  if (!c || c === '-' || c === '.') return null;
  if (!/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(c)) return null;
  try { return D(c); } catch { return null; }
}

// ── Amount in words ──
const BN_0_99 = 'শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয় দশ এগারো বারো তেরো চৌদ্দ পনেরো ষোলো সতেরো আঠারো উনিশ বিশ একুশ বাইশ তেইশ চব্বিশ পঁচিশ ছাব্বিশ সাতাশ আটাশ ঊনত্রিশ ত্রিশ একত্রিশ বত্রিশ তেত্রিশ চৌত্রিশ পঁয়ত্রিশ ছত্রিশ সাঁইত্রিশ আটত্রিশ ঊনচল্লিশ চল্লিশ একচল্লিশ বিয়াল্লিশ তেতাল্লিশ চুয়াল্লিশ পঁয়তাল্লিশ ছেচল্লিশ সাতচল্লিশ আটচল্লিশ ঊনপঞ্চাশ পঞ্চাশ একান্ন বাহান্ন তিপ্পান্ন চুয়ান্ন পঞ্চান্ন ছাপ্পান্ন সাতান্ন আটান্ন ঊনষাট ষাট একষট্টি বাষট্টি তেষট্টি চৌষট্টি পঁয়ষট্টি ছেষট্টি সাতষট্টি আটষট্টি ঊনসত্তর সত্তর একাত্তর বাহাত্তর তিয়াত্তর চুয়াত্তর পঁচাত্তর ছিয়াত্তর সাতাত্তর আটাত্তর ঊনআশি আশি একাশি বিরাশি তিরাশি চুরাশি পঁচাশি ছিয়াশি সাতাশি অষ্টাশি ঊননব্বই নব্বই একানব্বই বিরানব্বই তিরানব্বই চুরানব্বই পঁচানব্বই ছিয়ানব্বই সাতানব্বই আটানব্বই নিরানব্বই'.split(' ');
const EN_ONES = 'Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(' ');
const EN_TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const en99 = (n) => (n < 20 ? EN_ONES[n] : EN_TENS[Math.floor(n / 10)] + (n % 10 ? '-' + EN_ONES[n % 10] : ''));
function wordsPos(n, bn) { // n: BigInt
  if (n === 0n) return '';
  const crore = n / 10000000n, rem = n % 10000000n, parts = [];
  if (crore > 0n) parts.push(wordsPos(crore, bn) + (bn ? ' কোটি' : ' Crore'));
  const lakh = Number(rem / 100000n), th = Number((rem % 100000n) / 1000n), h = Number((rem % 1000n) / 100n), r = Number(rem % 100n);
  if (bn) {
    if (lakh) parts.push(BN_0_99[lakh] + ' লক্ষ'); if (th) parts.push(BN_0_99[th] + ' হাজার');
    if (h) parts.push(BN_0_99[h] + 'শত'); if (r) parts.push(BN_0_99[r]);
  } else {
    if (lakh) parts.push(en99(lakh) + ' Lakh'); if (th) parts.push(en99(th) + ' Thousand');
    if (h) parts.push(EN_ONES[h] + ' Hundred'); if (r) parts.push(en99(r));
  }
  return parts.join(' ');
}
export const wordsBangla = (n) => (BigInt(n) === 0n ? BN_0_99[0] : wordsPos(BigInt(n), true).trim());
export const wordsEnglish = (n) => (BigInt(n) === 0n ? 'Zero' : wordsPos(BigInt(n), false).trim());
function splitTaka(amount) {
  const a = D(amount).abs().toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  if (a.gte('1e15')) throw new Error('Amount too large');
  const taka = BigInt(a.floor().toFixed(0));
  const poisha = Number(a.minus(a.floor()).times(100).toFixed(0));
  return [taka, poisha];
}
export function takaBangla(amount) {
  const [t, p] = splitTaka(amount);
  return (D(amount).isNeg() && !D(amount).isZero() ? 'ঋণাত্মক ' : '') + wordsBangla(t) + ' টাকা' + (p > 0 ? ' ' + wordsBangla(p) + ' পয়সা' : '') + ' মাত্র';
}
export function takaEnglish(amount) {
  const [t, p] = splitTaka(amount);
  return (D(amount).isNeg() && !D(amount).isZero() ? 'Minus ' : '') + wordsEnglish(t) + ' Taka' + (p > 0 ? ' and ' + wordsEnglish(p) + ' Poisha' : '') + ' Only';
}

// ── Exact fractions (BigInt) ──
const babs = (a) => (a < 0n ? -a : a);
const bgcd = (a, b) => { a = babs(a); b = babs(b); while (b) [a, b] = [b, a % b]; return a; };
export const blcm = (a, b) => (a / bgcd(a, b)) * b;
export class Rational {
  constructor(n, d = 1n) {
    n = BigInt(n); d = BigInt(d);
    if (d === 0n) throw new Error('Denominator cannot be zero');
    if (d < 0n) { n = -n; d = -d; }
    const g = bgcd(n, d) || 1n;
    this.n = n / g; this.d = n === 0n ? 1n : d / g;
  }
  static of(n, d = 1) { return new Rational(n, d); }
  static fromDecimal(v) {
    const s = D(v); const str = s.toFixed();
    if (!str.includes('.')) return new Rational(BigInt(str));
    const [i, f] = str.split('.');
    return new Rational(BigInt(i + f), 10n ** BigInt(f.length));
  }
  /** "3/4", "1 1/2", "0.25", "2" */
  static parse(text) {
    const t = toEnglish(String(text)).trim();
    if (!t) throw new Error('Empty fraction');
    const parts = t.split(/\s+/);
    if (parts.length === 2) return Rational.parse(parts[0]).plus(Rational.parse(parts[1]));
    if (t.includes('/')) { const [a, b] = t.split('/').map((x) => x.trim()); if (!/^-?\d+$/.test(a) || !/^-?\d+$/.test(b)) throw new Error('Invalid fraction'); return new Rational(BigInt(a), BigInt(b)); }
    const v = parseNumber(t); if (!v) throw new Error('Invalid fraction');
    return Rational.fromDecimal(v);
  }
  plus(o) { return new Rational(this.n * o.d + o.n * this.d, this.d * o.d); }
  minus(o) { return new Rational(this.n * o.d - o.n * this.d, this.d * o.d); }
  times(o) { return typeof o === 'number' || typeof o === 'bigint' ? new Rational(this.n * BigInt(o), this.d) : new Rational(this.n * o.n, this.d * o.d); }
  div(o) {
    if (typeof o === 'number' || typeof o === 'bigint') return new Rational(this.n, this.d * BigInt(o));
    if (o.n === 0n) throw new Error('Division by zero');
    return new Rational(this.n * o.d, this.d * o.n);
  }
  neg() { return new Rational(-this.n, this.d); }
  isZero() { return this.n === 0n; }
  sign() { return this.n === 0n ? 0 : this.n > 0n ? 1 : -1; }
  cmp(o) { const a = this.n * o.d, b = o.n * this.d; return a < b ? -1 : a > b ? 1 : 0; }
  eq(o) { return this.n === o.n && this.d === o.d; }
  toDecimal() { return D(this.n.toString()).div(D(this.d.toString())); }
  toNumber() { return this.toDecimal().toNumber(); }
  toString() { return this.d === 1n ? this.n.toString() : `${this.n}/${this.d}`; }
}
Rational.ZERO = new Rational(0n); Rational.ONE = new Rational(1n);

// ── Expression evaluator ──
export class EvalError extends Error { constructor(code) { super(code); this.code = code; } }
const MAX = D('1e300');
const FUNCS = ['asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'log2', 'sqrt', 'cbrt', 'sin', 'cos', 'tan', 'log', 'exp', 'abs', 'ln'];
const KNOWN = [...FUNCS, 'pi', 'mod', 'e'].sort((a, b) => b.length - a.length);
const isDigit = (c) => c >= '0' && c <= '9';
const isLetter = (c) => /[a-z]/.test(c);

export function normalizeExpr(input) {
  return toEnglish(input).replace(/×/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/π/g, 'pi')
    .replace(/\s/g, '').replace(/,/g, '').replace(/sin⁻¹/g, 'asin').replace(/cos⁻¹/g, 'acos').replace(/tan⁻¹/g, 'atan').toLowerCase();
}

export function evaluate(input, degrees = true) {
  let s = normalizeExpr(input), pos = 0;
  if (!s) throw new EvalError('EMPTY');
  const opens = [...s].filter((c) => c === '(').length, closes = [...s].filter((c) => c === ')').length;
  if (opens < closes) throw new EvalError('MISMATCHED_PARENTHESES');
  s += ')'.repeat(opens - closes);
  const check = (v) => { if (v.abs().gt(MAX)) throw new EvalError('OVERFLOW'); return v; };
  const peek = () => (pos < s.length ? s[pos] : null);
  const eat = (c) => (peek() === c ? (pos++, true) : false);
  const eatWord = (w) => (s.startsWith(w, pos) ? ((pos += w.length), true) : false);
  const toRad = (x) => (degrees ? (x * Math.PI) / 180 : x);
  const fromRad = (x) => (degrees ? (x * 180) / Math.PI : x);
  const clean = (d) => { const r = Math.round(d * 1e12) / 1e12; return Math.abs(r - d) < 1e-13 ? r : d; };

  function fn(name, arg) {
    const x = arg.toNumber(); let r;
    switch (name) {
      case 'sin': r = clean(Math.sin(toRad(x))); break;
      case 'cos': r = clean(Math.cos(toRad(x))); break;
      case 'tan': {
        if (degrees) { const q = x / 90; if (Math.abs(q - Math.round(q)) < 1e-12 && ((Math.round(q) % 2) + 2) % 2 === 1) throw new EvalError('DOMAIN'); }
        if (Math.abs(Math.cos(toRad(x))) < 1e-15) throw new EvalError('DOMAIN');
        r = clean(Math.tan(toRad(x))); break;
      }
      case 'asin': if (x < -1 || x > 1) throw new EvalError('DOMAIN'); r = fromRad(Math.asin(x)); break;
      case 'acos': if (x < -1 || x > 1) throw new EvalError('DOMAIN'); r = fromRad(Math.acos(x)); break;
      case 'atan': r = fromRad(Math.atan(x)); break;
      case 'sinh': r = Math.sinh(x); break; case 'cosh': r = Math.cosh(x); break; case 'tanh': r = Math.tanh(x); break;
      case 'log': if (x <= 0) throw new EvalError('DOMAIN'); r = Math.log10(x); break;
      case 'ln': if (x <= 0) throw new EvalError('DOMAIN'); r = Math.log(x); break;
      case 'log2': if (x <= 0) throw new EvalError('DOMAIN'); r = Math.log2(x); break;
      case 'sqrt': if (arg.isNeg() && !arg.isZero()) throw new EvalError('DOMAIN'); return arg.sqrt();
      case 'cbrt': r = Math.cbrt(x); break;
      case 'exp': r = Math.exp(x); break;
      case 'abs': return arg.abs();
      default: throw new EvalError('INVALID');
    }
    if (Number.isNaN(r)) throw new EvalError('DOMAIN');
    if (!Number.isFinite(r)) throw new EvalError('OVERFLOW');
    return D(r.toPrecision(15));
  }
  function pow(b, e) {
    if (e.isInteger() && e.abs().lte(9999)) {
      const n = e.toNumber();
      if (b.isZero() && n < 0) throw new EvalError('DIVISION_BY_ZERO');
      if (b.abs().gt(1) && Math.abs(n) * (b.abs().floor().toFixed().length) > 400) throw new EvalError('OVERFLOW');
      return check(b.pow(n));
    }
    const r = Math.pow(b.toNumber(), e.toNumber());
    if (Number.isNaN(r)) throw new EvalError('DOMAIN');
    if (!Number.isFinite(r)) throw new EvalError('OVERFLOW');
    return D(r);
  }
  function factorial(v) {
    if (v.isNeg() || !v.isInteger()) throw new EvalError('DOMAIN');
    const n = v.toNumber(); if (n > 170) throw new EvalError('OVERFLOW');
    let r = 1n; for (let i = 2n; i <= BigInt(n); i++) r *= i; return D(r.toString());
  }
  function number() {
    const start = pos; let dot = false;
    while (pos < s.length && (isDigit(s[pos]) || s[pos] === '.')) { if (s[pos] === '.') { if (dot) throw new EvalError('INVALID'); dot = true; } pos++; }
    if (pos < s.length && s[pos] === 'e') {
      const save = pos; pos++;
      if (pos < s.length && (s[pos] === '-' || s[pos] === '+')) pos++;
      if (pos < s.length && isDigit(s[pos])) { while (pos < s.length && isDigit(s[pos])) pos++; } else pos = save;
    }
    const t = s.slice(start, pos); if (t === '.') throw new EvalError('INVALID');
    try { return D(t); } catch { throw new EvalError('INVALID'); }
  }
  function operand() {
    if (peek() === '(') { pos++; const v = expr(); if (!eat(')')) throw new EvalError('MISMATCHED_PARENTHESES'); return v.v; }
    if (eat('-')) return operand().neg();
    return postfix().v;
  }
  function primary() {
    const c = peek(); if (c == null) throw new EvalError('INVALID');
    if (eat('(')) { const v = expr(); if (!eat(')')) throw new EvalError('MISMATCHED_PARENTHESES'); return { v: v.v }; }
    if (eat('√')) return { v: fn('sqrt', operand()) };
    if (eat('∛')) return { v: fn('cbrt', operand()) };
    if (isDigit(c) || c === '.') return { v: number() };
    if (isLetter(c)) {
      const m = KNOWN.find((k) => s.startsWith(k, pos));
      if (!m) throw new EvalError('INVALID');
      pos += m.length;
      if (m === 'pi') return { v: D(Math.PI) };
      if (m === 'e') return { v: D(Math.E) };
      if (m === 'mod') throw new EvalError('INVALID');
      return { v: fn(m, operand()) };
    }
    throw new EvalError('INVALID');
  }
  function postfix() {
    let v = primary();
    for (;;) {
      if (eat('!')) v = { v: factorial(v.v) };
      else if (eat('%')) v = { v: v.v.div(100), percent: true };
      else if (eat('²')) v = { v: check(v.v.pow(2)) };
      else if (eat('³')) v = { v: check(v.v.pow(3)) };
      else return v;
    }
  }
  function power() { const b = postfix(); if (eat('^')) return { v: pow(b.v, unary().v) }; return b; }
  function unary() {
    if (eat('-')) { const u = unary(); return { v: u.v.neg(), percent: u.percent }; }
    if (eat('+')) return unary();
    return power();
  }
  function startsImplicit() {
    const c = peek(); if (c == null) return false;
    if (c === '(' || c === '√' || c === '∛') return true;
    if (isLetter(c)) return !s.startsWith('mod', pos);
    return false;
  }
  function term() {
    let l = unary();
    for (;;) {
      if (eat('*')) l = { v: check(l.v.times(unary().v)) };
      else if (eat('/')) { const r = unary().v; if (r.isZero()) throw new EvalError('DIVISION_BY_ZERO'); l = { v: check(l.v.div(r)) }; }
      else if (eatWord('mod')) { const r = unary().v; if (r.isZero()) throw new EvalError('DIVISION_BY_ZERO'); l = { v: l.v.mod(r) }; }
      else if (startsImplicit()) l = { v: check(l.v.times(unary().v)) };
      else return l;
    }
  }
  function expr() {
    let l = term();
    for (;;) {
      const op = peek();
      if (op === '+' || op === '-') {
        pos++; const r = term(); const rv = r.percent ? l.v.times(r.v) : r.v;
        l = { v: check(op === '+' ? l.v.plus(rv) : l.v.minus(rv)) };
      } else return l;
    }
  }
  const res = expr();
  if (pos !== s.length) throw new EvalError('INVALID');
  return check(res.v);
}

/** Best rational approximation (continued fractions). */
export function toFraction(x, maxDen = 1000000) {
  if (!Number.isFinite(x)) throw new EvalError('DOMAIN');
  const sign = x < 0 ? -1 : 1; let v = Math.abs(x);
  let h1 = 1, h0 = 0, k1 = 0, k0 = 1;
  for (let it = 0; it < 64; it++) {
    const a = Math.floor(v); const h2 = a * h1 + h0, k2 = a * k1 + k0;
    if (k2 > maxDen) break;
    h0 = h1; h1 = h2; k0 = k1; k1 = k2;
    const f = v - a;
    if (f < 1e-12 || Math.abs(h1 / k1 - Math.abs(x)) < 1e-12) break;
    v = 1 / f;
  }
  return [sign * h1, k1];
}
