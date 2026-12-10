// Math and land calculators (port of MathLandTools.kt).
import { D, Decimal, Rational, toEnglish, InputError, L, num, text, choice, group, opt, AREA_OPTIONS, LENGTH_OPTIONS, PRICE_UNIT_OPTIONS, TK, unitName, parseFrac } from './dsl.js';
import * as Land from '../engine/land.js';
import { lengthFeet, LENGTH_UNITS } from '../engine/land.js';

export const tool = (id, cat, title, desc, icon, fields, compute, kw = '', disclaimer = null) => ({ id, cat, title, desc, icon, fields, compute, kw, disclaimer, custom: !fields });

export const LAND_NOTE = L('Katha and bigha differ between districts. Defaults: 1 decimal = 435.6 sq ft, 1 katha = 720 sq ft, 1 bigha = 20 katha. Change them in Settings → Land conversion values.',
  'কাঠা ও বিঘার মাপ জেলাভেদে ভিন্ন। ডিফল্ট: ১ শতাংশ = ৪৩৫.৬ বর্গফুট, ১ কাঠা = ৭২০ বর্গফুট, ১ বিঘা = ২০ কাঠা। সেটিংস → জমির একক মান থেকে পরিবর্তন করুন।');

export function areaRows(c, o, sqft, hl = 'decimal') {
  for (const id of ['sqft', 'sqm', 'decimal', 'katha', 'bigha', 'acre', 'hectare']) {
    const v = Land.convertArea(sqft, 'sqft', id, c.land);
    o.row(unitName(id), c.fmt.num(v, 4), v, id === hl);
  }
  const [b, k, f] = Land.breakdown(sqft, c.land);
  o.row(L('Bigha – Katha – sq ft', 'বিঘা – কাঠা – বর্গফুট'), c.bn ? `${c.fmt.num(b, 0)} বিঘা ${c.fmt.num(k, 0)} কাঠা ${c.fmt.num(f, 2)} বর্গফুট` : `${c.fmt.num(b, 0)} bigha ${c.fmt.num(k, 0)} katha ${c.fmt.num(f, 2)} sq ft`);
}
const lenName = (id) => { const u = LENGTH_UNITS.find((x) => x.id === id); return L(u.en, u.bn); };
const shapeErr = (fn) => { try { return fn(); } catch (e) { if (e instanceof InputError) throw e; throw new InputError(e.message, 'এই মাপ দিয়ে আকৃতি হয় না'); } };

export function distribution(c, i, o, valueOverride = null) {
  const unit = i.choice('unit'), modeKey = i.choice('mode');
  const mode = modeKey === 'pct' ? 'percent' : modeKey === 'frac' ? 'fraction' : 'equal';
  const owners = i.rows('owners').map((r, k) => {
    const w = toEnglish(r.str('w')).replace('%', '');
    if (mode !== 'equal' && !w.trim()) throw new InputError(`Enter a share for owner ${k + 1}`, `মালিক ${k + 1}-এর অংশ দিন`);
    return { name: r.str('name') || String(k + 1), weight: w.trim() || '1' };
  });
  if (!owners.length) throw new InputError('Add at least one owner', 'অন্তত একজন মালিক দিন');
  const area = i.num('area'), value = valueOverride ?? i.numOr('value', 0);
  let res;
  try { res = Land.distribute(owners, mode, area, value); }
  catch (e) { throw new InputError(e.message.includes('Invalid') ? 'Shares must be numbers or fractions like 1/3' : e.message, e.message.includes('Invalid') ? 'অংশ সংখ্যা বা ১/৩ এর মতো ভগ্নাংশ হতে হবে' : mode === 'percent' ? 'শতাংশের যোগফল ১০০ এর বেশি' : 'ভগ্নাংশের যোগফল ১ এর বেশি'); }
  const un = unitName(unit), hasV = value.gt(0);
  const headers = [L('Owner', 'মালিক'), L('Share', 'অংশ'), L('%', '%'), un]; if (hasV) headers.push(L('Value', 'মূল্য'));
  o.table(L('Distribution table', 'বণ্টন তালিকা'), headers,
    res.shares.map((s) => { const r = [s.name, c.fmt.frac(s.share), c.fmt.pct(s.percent), c.fmt.num(s.area, 4)]; if (hasV) r.push(c.fmt.money(s.value)); return r; }),
    res.shares.map((s) => { const r = [null, null, s.percent.toFixed(6), s.area.toFixed(6)]; if (hasV) r.push(s.value.toFixed(2)); return r; }));
  res.shares.forEach((s) => o.row(L(s.name, s.name), c.fmt.num(s.area, 4) + ' ' + c.t(un) + (hasV ? ' · ' + c.fmt.money(s.value) : ''), s.area));
  if (!res.remaining.isZero()) o.row(L('Remaining (not distributed)', 'অবশিষ্ট (বণ্টন হয়নি)'), c.fmt.num(res.remainingArea, 4) + ' ' + c.t(un), res.remainingArea, true);
  else o.row(L('Fully distributed', 'সম্পূর্ণ বণ্টিত'), c.fmt.num(area, 4) + ' ' + c.t(un), area, true);
}

export const mathLandTools = () => [
  tool('basic', 'math', L('Basic Calculator', 'সাধারণ ক্যালকুলেটর'), L('Add, subtract, %, memory, history', 'যোগ, বিয়োগ, শতকরা, মেমরি, ইতিহাস'), '🧮', null, null, 'calculator plus minus'),
  tool('scientific', 'math', L('Scientific Calculator', 'বৈজ্ঞানিক ক্যালকুলেটর'), L('Trig, log, factorial, fractions', 'ত্রিকোণমিতি, লগ, ফ্যাক্টোরিয়াল, ভগ্নাংশ'), '∑', null, null, 'sin cos tan log'),
  tool('smart', 'math', L('Smart Calculation', 'স্মার্ট হিসাব'), L('Ask in Bangla or English, type or speak', 'বাংলা বা ইংরেজিতে লিখে বা বলে প্রশ্ন করুন'), '✨', null, null, 'natural language voice'),
  tool('custom_formula', 'math', L('Custom Formulas', 'নিজস্ব সূত্র'), L('Save and reuse your own formulas', 'নিজের সূত্র সংরক্ষণ ও ব্যবহার'), '𝑓', null, null, 'formula'),

  tool('percentage', 'math', L('Percentage', 'শতকরা হিসাব'), L('x% of y, what %, add or subtract %', 'y-এর x%, কত শতাংশ, শতাংশ যোগ/বিয়োগ'), '％', [
    choice('mode', 'Calculation', 'হিসাবের ধরন', [opt('of', 'X% of Y', 'Y-এর X%'), opt('what', 'X is what % of Y', 'X, Y-এর কত শতাংশ'), opt('add', 'Y plus X%', 'Y + X%'), opt('sub', 'Y minus X%', 'Y − X%')]),
    num('x', 'X', 'X', '', { neg: true }), num('y', 'Y', 'Y', '', { neg: true }),
  ], (c, i, o) => {
    const x = i.num('x'), y = i.num('y'), f = c.fmt;
    switch (i.choice('mode')) {
      case 'of': { const r = y.times(x).div(100); o.row(L('Result', 'ফলাফল'), f.num(r), r, true); o.step(`${f.num(y)} × ${f.num(x)} ÷ 100 = ${f.num(r)}`); break; }
      case 'what': { if (y.isZero()) throw new InputError('Y cannot be zero', 'Y শূন্য হতে পারে না'); const r = x.div(y).times(100); o.row(L('Percentage', 'শতাংশ'), f.pct(r), r, true); o.step(`${f.num(x)} ÷ ${f.num(y)} × 100 = ${f.pct(r)}`); break; }
      case 'add': { const p = y.times(x).div(100), r = y.plus(p); o.row(L('Amount added', 'যোগ হওয়া পরিমাণ'), f.num(p), p); o.row(L('Result', 'ফলাফল'), f.num(r), r, true); break; }
      default: { const p = y.times(x).div(100), r = y.minus(p); o.row(L('Amount reduced', 'কমানো পরিমাণ'), f.num(p), p); o.row(L('Result', 'ফলাফল'), f.num(r), r, true); }
    }
  }, 'percent'),

  tool('fraction', 'math', L('Fraction Calculator', 'ভগ্নাংশ ক্যালকুলেটর'), L('Add, subtract, multiply, divide fractions', 'ভগ্নাংশের যোগ, বিয়োগ, গুণ, ভাগ'), '½', [
    text('a', 'First fraction (e.g. 1/2 or 1 1/2)', 'প্রথম ভগ্নাংশ (যেমন ১/২)', '1/2', { optional: false }),
    choice('op', 'Operation', 'প্রক্রিয়া', [opt('+', '+ Add', '+ যোগ'), opt('-', '− Subtract', '− বিয়োগ'), opt('*', '× Multiply', '× গুণ'), opt('/', '÷ Divide', '÷ ভাগ')]),
    text('b', 'Second fraction', 'দ্বিতীয় ভগ্নাংশ', '1/3', { optional: false }),
  ], (c, i, o) => {
    const a = parseFrac(i.str('a'), L('First fraction', 'প্রথম ভগ্নাংশ')), b = parseFrac(i.str('b'), L('Second fraction', 'দ্বিতীয় ভগ্নাংশ'));
    const op = i.choice('op');
    let r;
    if (op === '+') r = a.plus(b); else if (op === '-') r = a.minus(b); else if (op === '*') r = a.times(b);
    else { if (b.isZero()) throw new InputError('Cannot divide by zero', 'শূন্য দিয়ে ভাগ করা যায় না'); r = a.div(b); }
    o.row(L('Fraction', 'ভগ্নাংশ'), c.fmt.frac(r), null, true);
    const whole = r.n / r.d, rem = ((r.n % r.d) + r.d) % r.d;
    if (r.d !== 1n && whole !== 0n) o.row(L('Mixed number', 'মিশ্র ভগ্নাংশ'), c.fmt.digits(`${whole} ${r.n < 0n ? r.d - rem : rem}/${r.d}`));
    const dec = r.toDecimal(); o.row(L('Decimal', 'দশমিক'), c.fmt.num(dec, 10), dec);
    o.step(`${c.fmt.frac(a)} ${op} ${c.fmt.frac(b)} = ${c.fmt.frac(r)}`);
  }, 'fraction'),

  tool('ratio', 'math', L('Ratio & Proportion', 'অনুপাত ও সমানুপাত'), L('Simplify, solve a:b = c:x, split by ratio', 'সরলীকরণ, a:b = c:x, অনুপাতে ভাগ'), '⚖️', [
    choice('mode', 'Calculation', 'হিসাবের ধরন', [opt('simplify', 'Simplify a : b', 'a : b সরল করুন'), opt('solve', 'Solve a : b = c : x', 'a : b = c : x সমাধান'), opt('split', 'Split a total by ratio', 'মোটকে অনুপাতে ভাগ')]),
    num('a', 'a', 'a', '2', { when: ['mode', ['simplify', 'solve']] }), num('b', 'b', 'b', '3', { when: ['mode', ['simplify', 'solve']] }),
    num('c', 'c', 'c', '10', { when: ['mode', ['solve']] }), num('total', 'Total', 'মোট', '1000', { when: ['mode', ['split']] }),
    text('parts', 'Ratio parts (e.g. 2:3:5)', 'অনুপাত (যেমন ২:৩:৫)', '2:3:5', { when: ['mode', ['split']] }),
  ], (c, i, o) => {
    const f = c.fmt, mode = i.choice('mode');
    if (mode === 'simplify') {
      const ra = Rational.fromDecimal(i.num('a')), rb = Rational.fromDecimal(i.num('b'));
      if (ra.isZero() && rb.isZero()) throw new InputError('Both values cannot be zero', 'দুটিই শূন্য হতে পারে না');
      const l = ra.d * rb.d; let x = (ra.n * l) / ra.d, y = (rb.n * l) / rb.d;
      let g = x < 0n ? -x : x, h = y < 0n ? -y : y; while (h) [g, h] = [h, g % h];
      o.row(L('Simplified ratio', 'সরল অনুপাত'), f.digits(`${x / g} : ${y / g}`), null, true);
    } else if (mode === 'solve') {
      const a = i.num('a'), b = i.num('b'), cc = i.num('c');
      if (a.isZero()) throw new InputError('a cannot be zero', 'a শূন্য হতে পারে না');
      const x = b.times(cc).div(a); o.row(L('x', 'x'), f.num(x, 6), x, true); o.step(`x = b × c ÷ a = ${f.num(b)} × ${f.num(cc)} ÷ ${f.num(a)}`);
    } else {
      const total = i.num('total');
      const parts = toEnglish(i.str('parts')).split(/[:,\s]+/).filter(Boolean).map((p) => { const v = /^\d+(\.\d+)?$/.test(p) ? D(p) : null; if (!v) throw new InputError('Write ratio like 2:3:5', 'অনুপাত ২:৩:৫ এভাবে লিখুন'); return v; });
      const sum = parts.reduce((a, b) => a.plus(b), D(0));
      if (sum.lte(0)) throw new InputError('Ratio parts must be positive', 'অনুপাতের অংশ ধনাত্মক হতে হবে');
      o.table(L('Split', 'ভাগ'), [L('Part', 'অংশ'), L('Ratio', 'অনুপাত'), L('Amount', 'পরিমাণ')],
        parts.map((p, k) => [f.int(k + 1), f.num(p), f.num(total.times(p).div(sum))]), parts.map((p, k) => [String(k + 1), p.toFixed(), total.times(p).div(sum).toFixed(4)]));
      o.row(L('Total', 'মোট'), f.num(total), total, true);
    }
  }, 'ratio proportion'),

  tool('average', 'math', L('Average & Statistics', 'গড় ও পরিসংখ্যান'), L('Sum, average, median, min, max', 'যোগফল, গড়, মধ্যমা, সর্বনিম্ন, সর্বোচ্চ'), '📊', [
    group('vals', 'Values', 'মানসমূহ', 'Value', 'মান', [num('v', 'Value', 'মান', '', { neg: true })], 3, 1),
  ], (c, i, o) => {
    const v = i.rows('vals').map((r) => r.num('v'));
    if (!v.length) throw new InputError('Enter at least one value', 'অন্তত একটি মান দিন');
    const f = c.fmt, sum = v.reduce((a, b) => a.plus(b), D(0)), avg = sum.div(v.length);
    const s = [...v].sort((a, b) => a.cmp(b)), n = s.length;
    const med = n % 2 ? s[(n - 1) / 2] : s[n / 2 - 1].plus(s[n / 2]).div(2);
    const variance = v.reduce((a, x) => a.plus(x.minus(avg).pow(2)), D(0)).div(n), sd = variance.sqrt();
    o.row(L('Average (mean)', 'গড়'), f.num(avg, 4), avg, true); o.row(L('Sum', 'যোগফল'), f.num(sum, 4), sum); o.row(L('Count', 'সংখ্যা'), f.int(n));
    o.row(L('Median', 'মধ্যমা'), f.num(med, 4), med); o.row(L('Minimum', 'সর্বনিম্ন'), f.num(s[0], 4), s[0]); o.row(L('Maximum', 'সর্বোচ্চ'), f.num(s[n - 1], 4), s[n - 1]);
    o.row(L('Standard deviation', 'আদর্শ বিচ্যুতি'), f.num(sd, 4), sd);
  }, 'mean median'),

  // ── Land ──
  tool('land_convert', 'land', L('Land Unit Converter', 'জমির একক রূপান্তর'), L('Shotok, katha, bigha, acre, sq ft…', 'শতাংশ, কাঠা, বিঘা, একর, বর্গফুট…'), '🔁', [
    num('v', 'Area', 'পরিমাণ', '1'), choice('unit', 'Unit', 'একক', AREA_OPTIONS, 'decimal'),
  ], (c, i, o) => {
    const from = i.choice('unit'), v = i.num('v'), all = Land.convertAll(v, from, c.land);
    o.table(L('Conversions', 'রূপান্তর'), [L('Unit', 'একক'), L('Value', 'মান')], all.map(([u, x]) => [c.t(L(u.en, u.bn)), c.fmt.num(x, 6)]), all.map(([, x]) => [null, x.toFixed(8)]));
    areaRows(c, o, Land.convertArea(v, from, 'sqft', c.land)); o.note(LAND_NOTE);
  }, 'shotok decimal katha bigha acre land'),

  tool('land_area', 'land', L('Land Area (Measurement)', 'জমির ক্ষেত্রফল (মাপ)'), L('Rectangle, four sides, triangle, trapezoid', 'আয়তাকার, চার বাহু, ত্রিভুজ, ট্রাপিজিয়াম'), '📐', [
    choice('shape', 'Shape', 'আকৃতি', [opt('rect', 'Rectangle (length × width)', 'আয়তাকার (দৈর্ঘ্য × প্রস্থ)'), opt('four', 'Four sides (average method)', 'চার বাহু (গড় পদ্ধতি)'), opt('tri', 'Triangle (3 sides)', 'ত্রিভুজ (৩ বাহু)'), opt('trap', 'Trapezoid', 'ট্রাপিজিয়াম')]),
    choice('lu', 'Measured in', 'মাপের একক', LENGTH_OPTIONS, 'ft'),
    num('l', 'Length', 'দৈর্ঘ্য', '', { when: ['shape', ['rect']] }), num('w', 'Width', 'প্রস্থ', '', { when: ['shape', ['rect']] }),
    num('n', 'North side', 'উত্তর বাহু', '', { when: ['shape', ['four']] }), num('s', 'South side', 'দক্ষিণ বাহু', '', { when: ['shape', ['four']] }),
    num('e', 'East side', 'পূর্ব বাহু', '', { when: ['shape', ['four']] }), num('wt', 'West side', 'পশ্চিম বাহু', '', { when: ['shape', ['four']] }),
    num('a', 'Side a', 'বাহু a', '', { when: ['shape', ['tri']] }), num('b', 'Side b', 'বাহু b', '', { when: ['shape', ['tri']] }), num('c', 'Side c', 'বাহু c', '', { when: ['shape', ['tri']] }),
    num('p1', 'Parallel side 1', 'সমান্তরাল বাহু ১', '', { when: ['shape', ['trap']] }), num('p2', 'Parallel side 2', 'সমান্তরাল বাহু ২', '', { when: ['shape', ['trap']] }),
    num('h', 'Height (distance between them)', 'উচ্চতা (দুই বাহুর দূরত্ব)', '', { when: ['shape', ['trap']] }),
    num('price', 'Price (optional)', 'দাম (ঐচ্ছিক)', '', { optional: true, unit: TK }), choice('pu', 'Price per', 'প্রতি এককের দাম', PRICE_UNIT_OPTIONS),
  ], (c, i, o) => {
    const lu = i.choice('lu'), shape = i.choice('shape');
    const sqft = shapeErr(() => shape === 'rect' ? Land.rectangle(i.num('l'), i.num('w'), lu) : shape === 'four' ? Land.fourSidesAverage(i.num('n'), i.num('s'), i.num('e'), i.num('wt'), lu)
      : shape === 'tri' ? Land.triangle(i.dbl('a'), i.dbl('b'), i.dbl('c'), lu) : Land.trapezoid(i.num('p1'), i.num('p2'), i.num('h'), lu));
    areaRows(c, o, sqft);
    const price = i.numOrNull('price');
    if (price) { const v = Land.landValue(sqft, price, i.choice('pu'), c.land); o.row(L('Land value', 'জমির মূল্য'), c.fmt.money(v), v, true); }
    if (shape === 'four') o.note('Four-side average assumes a nearly rectangular plot. For irregular plots use the triangulation or coordinates tools.', 'চার বাহুর গড় পদ্ধতি প্রায় আয়তাকার জমির জন্য। অনিয়মিত জমিতে ত্রিভুজ বা স্থানাঙ্ক পদ্ধতি ব্যবহার করুন।');
    o.note(LAND_NOTE);
  }, 'area measure plot'),

  tool('land_irregular', 'land', L('Irregular Plot (Triangulation)', 'অনিয়মিত জমি (ত্রিভুজ পদ্ধতি)'), L('Split the plot into triangles', 'জমিকে ত্রিভুজে ভাগ করে হিসাব'), '🔺', [
    choice('lu', 'Measured in', 'মাপের একক', LENGTH_OPTIONS, 'ft'),
    group('tris', 'Triangles', 'ত্রিভুজসমূহ', 'Triangle', 'ত্রিভুজ', [num('a', 'Side a', 'বাহু a'), num('b', 'Side b', 'বাহু b'), num('c', 'Side c', 'বাহু c')], 2),
  ], (c, i, o) => {
    const lu = i.choice('lu'), tris = i.rows('tris');
    if (!tris.length) throw new InputError('Add at least one triangle', 'অন্তত একটি ত্রিভুজ দিন');
    const areas = tris.map((r, k) => { try { return Land.triangle(r.dbl('a'), r.dbl('b'), r.dbl('c'), lu); } catch (e) { if (e instanceof InputError) throw e; throw new InputError(`Triangle ${k + 1}: these sides cannot form a triangle`, `ত্রিভুজ ${k + 1}: এই বাহুগুলো দিয়ে ত্রিভুজ হয় না`); } });
    o.table(L('Triangles', 'ত্রিভুজ'), [L('No.', 'নং'), L('Area (sq ft)', 'ক্ষেত্রফল (বর্গফুট)')], areas.map((a, k) => [c.fmt.int(k + 1), c.fmt.num(a)]), areas.map((a, k) => [String(k + 1), a.toFixed()]));
    areaRows(c, o, areas.reduce((a, b) => a.plus(b), D(0)));
    o.step("Each triangle: Heron's formula √(s(s−a)(s−b)(s−c)), s = (a+b+c)/2", 'প্রতিটি ত্রিভুজ: হেরনের সূত্র √(s(s−a)(s−b)(s−c)), s = (a+b+c)/2'); o.note(LAND_NOTE);
  }, 'heron triangle'),

  tool('land_polygon', 'land', L('Plot by Coordinates', 'স্থানাঙ্ক দিয়ে জমি'), L('Polygon area & boundary from corner points', 'কোণার বিন্দু থেকে ক্ষেত্রফল ও সীমানা'), '⬠', [
    choice('lu', 'Coordinates in', 'স্থানাঙ্কের একক', LENGTH_OPTIONS, 'ft'),
    group('pts', 'Corner points (in order around the plot)', 'কোণার বিন্দু (জমির চারদিকে ক্রমানুসারে)', 'Point', 'বিন্দু', [num('x', 'X (east)', 'X (পূর্ব)', '', { neg: true }), num('y', 'Y (north)', 'Y (উত্তর)', '', { neg: true })], 4, 3),
  ], (c, i, o) => {
    const lu = i.choice('lu'), pts = i.rows('pts').map((r) => ({ x: r.dbl('x'), y: r.dbl('y') }));
    if (pts.length < 3) throw new InputError('At least 3 points are needed', 'অন্তত ৩টি বিন্দু লাগবে');
    const area = Land.polygon(pts, lu);
    if (area.isZero()) throw new InputError('Points are on a straight line', 'বিন্দুগুলো একই সরলরেখায়');
    areaRows(c, o, area);
    const per = Land.perimeter(pts); o.row(L('Boundary (perimeter)', 'সীমানা (পরিসীমা)'), c.fmt.num(per) + ' ' + c.t(lenName(lu)), D(per.toPrecision(15)));
    o.step('Shoelace formula: Area = ½ |Σ (xᵢ·yᵢ₊₁ − xᵢ₊₁·yᵢ)|', 'শু-লেস সূত্র: ক্ষেত্রফল = ½ |Σ (xᵢ·yᵢ₊₁ − xᵢ₊₁·yᵢ)|'); o.note(LAND_NOTE);
  }, 'polygon coordinate boundary'),

  tool('land_plots', 'land', L('Multiple Plots Total', 'একাধিক জমির মোট'), L('Add plots in any unit, total & value', 'যেকোনো এককে জমি যোগ, মোট ও মূল্য'), '🗺️', [
    group('plots', 'Plots', 'জমিসমূহ', 'Plot', 'জমি', [text('name', 'Plot / dag no.', 'দাগ / নাম'), num('area', 'Area', 'পরিমাণ'), choice('unit', 'Unit', 'একক', AREA_OPTIONS, 'decimal')], 2),
    num('price', 'Price (optional)', 'দাম (ঐচ্ছিক)', '', { optional: true, unit: TK }), choice('pu', 'Price per', 'প্রতি এককের দাম', PRICE_UNIT_OPTIONS),
  ], (c, i, o) => {
    const plots = i.rows('plots'); if (!plots.length) throw new InputError('Add at least one plot', 'অন্তত একটি জমি দিন');
    let total = D(0); const rows = [], nums = [];
    plots.forEach((p, k) => {
      const u = p.choice('unit'), a = p.num('area'), sq = Land.convertArea(a, u, 'sqft', c.land); total = total.plus(sq);
      const dec = Land.convertArea(sq, 'sqft', 'decimal', c.land);
      rows.push([c.fmt.digits(p.str('name') || String(k + 1)), c.fmt.num(a, 4) + ' ' + c.t(unitName(u)), c.fmt.num(dec, 4)]); nums.push([null, a.toFixed(), dec.toFixed(6)]);
    });
    o.table(L('Plots', 'জমি'), [L('Plot', 'জমি'), L('Area', 'পরিমাণ'), L('Decimal', 'শতাংশ')], rows, nums);
    areaRows(c, o, total);
    const price = i.numOrNull('price'); if (price) { const v = Land.landValue(total, price, i.choice('pu'), c.land); o.row(L('Total value', 'মোট মূল্য'), c.fmt.money(v), v, true); }
    o.note(LAND_NOTE);
  }, 'plots dag total'),

  tool('land_value', 'land', L('Land Value & Rate', 'জমির মূল্য ও দর'), L('Total price and price per decimal/katha/bigha', 'মোট দাম এবং প্রতি শতাংশ/কাঠা/বিঘার দাম'), '🏷️', [
    num('area', 'Area', 'পরিমাণ'), choice('unit', 'Unit', 'একক', AREA_OPTIONS, 'decimal'),
    choice('mode', 'I know', 'আমি জানি', [opt('rate', 'Price per unit', 'প্রতি এককের দাম'), opt('total', 'Total price', 'মোট দাম')]),
    num('price', 'Price', 'দাম', '', { unit: TK }), choice('pu', 'Price per', 'প্রতি এককের দাম', PRICE_UNIT_OPTIONS, undefined, { when: ['mode', ['rate']] }),
  ], (c, i, o) => {
    const sqft = Land.convertArea(i.num('area'), i.choice('unit'), 'sqft', c.land);
    if (sqft.isZero()) throw new InputError('Area must be greater than zero', 'পরিমাণ শূন্যের বেশি হতে হবে');
    const total = i.choice('mode') === 'rate' ? Land.landValue(sqft, i.num('price'), i.choice('pu'), c.land) : i.num('price');
    o.row(L('Total value', 'মোট মূল্য'), c.fmt.money(total), total, true);
    for (const u of ['decimal', 'katha', 'bigha', 'acre', 'sqft']) {
      const per = total.div(Land.convertArea(sqft, 'sqft', u, c.land)), n = unitName(u);
      o.row(L(`Price per ${n[0]}`, `প্রতি ${n[1]}`), c.fmt.money(per), per);
    }
    o.note(LAND_NOTE);
  }, 'price rate value'),

  tool('land_share', 'land', L('Land Share', 'জমির অংশ'), L('Your share of a joint plot', 'যৌথ জমিতে আপনার অংশ'), '🥧', [
    num('area', 'Total land', 'মোট জমি'), choice('unit', 'Unit', 'একক', AREA_OPTIONS, 'decimal'),
    choice('mode', 'Share given as', 'অংশের ধরন', [opt('frac', 'Fraction (e.g. 1/3)', 'ভগ্নাংশ (যেমন ১/৩)'), opt('pct', 'Percentage', 'শতাংশ')]),
    text('share', 'Share', 'অংশ', '1/3', { optional: false }),
    num('price', 'Price (optional)', 'দাম (ঐচ্ছিক)', '', { optional: true, unit: TK }), choice('pu', 'Price per', 'প্রতি এককের দাম', PRICE_UNIT_OPTIONS),
  ], (c, i, o) => {
    let s; try { s = Rational.parse(toEnglish(i.str('share')).replace('%', '')); } catch { throw new InputError('Share: write like 1/3 or 25', 'অংশ: ১/৩ বা ২৫ এভাবে লিখুন'); }
    const frac = i.choice('mode') === 'pct' ? s.div(100) : s;
    if (frac.sign() < 0 || frac.cmp(Rational.ONE) > 0) throw new InputError('Share must be between 0 and the whole', 'অংশ ০ থেকে পুরো জমির মধ্যে হতে হবে');
    const total = Land.convertArea(i.num('area'), i.choice('unit'), 'sqft', c.land), mine = total.times(frac.toDecimal());
    o.row(L('Share', 'অংশ'), c.fmt.frac(frac) + ' (' + c.fmt.pct(frac.toDecimal().times(100)) + ')');
    areaRows(c, o, mine);
    const p = i.numOrNull('price'); if (p) { const v = Land.landValue(mine, p, i.choice('pu'), c.land); o.row(L('Share value', 'অংশের মূল্য'), c.fmt.money(v), v, true); }
    o.note(LAND_NOTE);
  }, 'share part'),

  tool('land_distribution', 'land', L('Land & Property Distribution', 'জমি ও সম্পত্তি বণ্টন'), L('Equal, percentage or fraction shares', 'সমান, শতাংশ বা ভগ্নাংশে বণ্টন'), '👥', [
    num('area', 'Total land', 'মোট জমি'), choice('unit', 'Unit', 'একক', AREA_OPTIONS, 'decimal'),
    num('value', 'Total value (optional)', 'মোট মূল্য (ঐচ্ছিক)', '', { optional: true, unit: TK }),
    choice('mode', 'Method', 'পদ্ধতি', [opt('equal', 'Equal', 'সমান'), opt('pct', 'Percentage', 'শতাংশ'), opt('frac', 'Fraction', 'ভগ্নাংশ')]),
    group('owners', 'Owners', 'মালিকগণ', 'Owner', 'মালিক', [text('name', 'Name', 'নাম'), text('w', 'Share (% or fraction, not for equal)', 'অংশ (% বা ভগ্নাংশ; সমানে লাগবে না)', '')], 3),
  ], (c, i, o) => distribution(c, i, o), 'distribution owners share heirs'),

  tool('plot_allocation', 'land', L('Plot Allocation & Settlement', 'দাগভিত্তিক বণ্টন ও টাকা সমন্বয়'), L('Assign plots and settle value differences', 'দাগ ভাগ করে মূল্যের পার্থক্য টাকায় সমন্বয়'), '🤝', [
    choice('unit', 'Area unit', 'একক', AREA_OPTIONS, 'decimal'),
    group('plots', 'Plots (in allocation order)', 'দাগ (বণ্টনের ক্রমে)', 'Plot', 'দাগ', [text('name', 'Plot / dag', 'দাগ'), num('area', 'Area', 'পরিমাণ'), num('value', 'Value', 'মূল্য', '', { unit: TK })], 2),
    group('owners', 'Owners and shares', 'মালিক ও অংশ', 'Owner', 'মালিক', [text('name', 'Name', 'নাম'), text('share', 'Share fraction (e.g. 1/2)', 'অংশ (যেমন ১/২)', '1/2', { optional: false })], 2),
  ], (c, i, o) => {
    const un = unitName(i.choice('unit'));
    const plots = i.rows('plots').map((p, k) => [p.str('name') || String(k + 1), p.num('area'), p.num('value')]);
    if (!plots.length || plots.some((p) => p[1].lte(0))) throw new InputError('Each plot needs an area above zero', 'প্রতিটি দাগের পরিমাণ শূন্যের বেশি দিন');
    const owners = i.rows('owners').map((r, k) => { let s; try { s = Rational.parse(toEnglish(r.str('share'))); } catch { throw new InputError('Share: write like 1/2', 'অংশ: ১/২ এভাবে লিখুন'); } return [r.str('name') || String(k + 1), s]; });
    const sumShare = owners.reduce((a, b) => a.plus(b[1]), Rational.ZERO);
    if (!sumShare.eq(Rational.ONE)) throw new InputError(`Shares must add up to exactly 1 (now ${sumShare})`, `অংশগুলোর যোগফল ঠিক ১ হতে হবে (এখন ${sumShare})`);
    const totalArea = plots.reduce((a, p) => a.plus(p[1]), D(0)), totalValue = plots.reduce((a, p) => a.plus(p[2]), D(0));
    const alloc = Land.allocatePlots(plots.map((p) => [p[0], p[1]]), owners.map(([n, s]) => [n, totalArea.times(s.toDecimal())]));
    const rate = new Map(plots.map((p) => [p[0], p[2].div(p[1])]));
    const rows = [], received = new Map();
    for (const [owner, list] of alloc) {
      let v = D(0);
      for (const [plot, a] of list) { const pv = a.times(rate.get(plot)); v = v.plus(pv); rows.push([owner, plot, c.fmt.num(a, 4) + ' ' + c.t(un), c.fmt.money(pv)]); }
      received.set(owner, v);
    }
    o.table(L('Allocation', 'বণ্টন'), [L('Owner', 'মালিক'), L('Plot', 'দাগ'), L('Area', 'পরিমাণ'), L('Value', 'মূল্য')], rows);
    const entitled = new Map(owners.map(([n, s]) => [n, totalValue.times(s.toDecimal())]));
    const st = Land.settle(entitled, received);
    o.table(L('Value check', 'মূল্য যাচাই'), [L('Owner', 'মালিক'), L('Entitled', 'প্রাপ্য'), L('Received', 'পেয়েছেন')], owners.map(([n]) => [n, c.fmt.money(entitled.get(n)), c.fmt.money(received.get(n) || 0)]));
    if (!st.length) o.row(L('Settlement', 'সমন্বয়'), c.t(L('No payment needed', 'কোনো টাকা দিতে হবে না')), null, true);
    st.forEach((s) => o.row(L(`${s.from} pays ${s.to}`, `${s.from} দেবেন ${s.to}-কে`), c.fmt.money(s.amount), s.amount, true));
    o.note("Plots are filled in the order listed; a plot is split when an owner's share ends inside it.", 'দাগগুলো তালিকার ক্রমে বণ্টন হয়; কারো অংশ দাগের মাঝে শেষ হলে দাগটি ভাগ হয়।');
  }, 'allocation settlement'),
];
