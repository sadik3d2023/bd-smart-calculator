// Mirrors the Android :engine unit tests so both apps give the same answers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { D, evaluate, toFraction, toBangla, toEnglish, formatNumber, parseNumber, takaBangla, takaEnglish, wordsBangla, Rational } from '../js/engine/core.js';
import * as land from '../js/engine/land.js';
import * as M from '../js/engine/money.js';
import * as Lf from '../js/engine/life.js';
import { smartParse } from '../js/engine/smart.js';

const e = (s) => evaluate(s, true).toFixed().replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
const err = (s) => { try { evaluate(s, true); } catch (x) { return x.code; } return 'none'; };
const r4 = (v, s = 4) => D(v).toDecimalPlaces(s).toFixed().replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

test('evaluator precedence and exact decimals', () => {
  assert.equal(e('2+3×4'), '14'); assert.equal(e('(2+3)*4'), '20'); assert.equal(e('-2^2'), '-4'); assert.equal(e('2^3^2'), '512');
  assert.equal(e('0.1+0.2'), '0.3'); assert.equal(e('1÷3'), '0.3333333333333333333333333333333333');
});
test('evaluator percent, powers, roots', () => {
  assert.equal(e('100+10%'), '110'); assert.equal(e('100-10%'), '90'); assert.equal(e('200×10%'), '20'); assert.equal(e('50%'), '0.5');
  assert.equal(e('5²'), '25'); assert.equal(e('3³'), '27'); assert.equal(e('√9'), '3'); assert.equal(e('∛27'), '3');
  assert.equal(evaluate('√2').toSignificantDigits(32).toFixed(), '1.4142135623730950488016887242097');
});
test('evaluator trig, logs, factorial, implicit, notation, digits', () => {
  assert.equal(e('sin30'), '0.5'); assert.equal(e('cos(60)'), '0.5'); assert.equal(e('tan45'), '1'); assert.equal(e('asin(0.5)'), '30');
  assert.equal(evaluate('sin(0)', false).toFixed(), '0');
  assert.equal(e('log100'), '2'); assert.equal(e('ln(e)'), '1'); assert.equal(e('log2(1024)'), '10');
  assert.equal(e('5!'), '120'); assert.equal(e('10 mod 3'), '1'); assert.equal(e('10!'), '3628800');
  assert.equal(e('2(3)'), '6'); close(evaluate('2π').toNumber(), Math.PI * 2, 1e-12);
  assert.equal(e('1.5e3'), '1500'); assert.equal(e('1.5e-3'), '0.0015'); assert.equal(e('১২৩+৪৫৬'), '579'); assert.equal(e('(4+5'), '9');
});
test('evaluator errors', () => {
  const cases = { '5/0': 'DIVISION_BY_ZERO', '5 mod 0': 'DIVISION_BY_ZERO', '√(-4)': 'DOMAIN', 'log(0)': 'DOMAIN', tan90: 'DOMAIN', '(-3)!': 'DOMAIN', '171!': 'OVERFLOW', '10^500': 'OVERFLOW', '2++': 'INVALID', '': 'EMPTY', '2)': 'MISMATCHED_PARENTHESES', '1.2.3': 'INVALID' };
  for (const [k, v] of Object.entries(cases)) assert.equal(err(k), v, k);
  assert.deepEqual(toFraction(1 / 3), [1, 3]); assert.deepEqual(toFraction(0.75), [3, 4]); assert.deepEqual(toFraction(-3.5), [-7, 2]);
});
test('numbers and words', () => {
  assert.equal(toBangla('123.45'), '১২৩.৪৫'); assert.equal(toEnglish('২০২৬'), '2026');
  assert.equal(formatNumber('10000000'), '1,00,00,000'); assert.equal(formatNumber('1234567.891'), '12,34,567.89');
  assert.equal(formatNumber('10000000', { lakh: false }), '10,000,000'); assert.equal(formatNumber('5000', { bangla: true }), '৫,০০০');
  assert.equal(formatNumber('-1500.50'), '-1,500.5'); assert.equal(formatNumber('999'), '999');
  assert.equal(parseNumber('৳ ১,৫০০.৫').toFixed(), '1500.5'); assert.equal(parseNumber('abc'), null); assert.equal(parseNumber(''), null);
  assert.equal(takaBangla('1250.50'), 'এক হাজার দুইশত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র');
  assert.equal(takaBangla('10500000'), 'এক কোটি পাঁচ লক্ষ টাকা মাত্র'); assert.equal(takaBangla('0'), 'শূন্য টাকা মাত্র'); assert.equal(wordsBangla(99), 'নিরানব্বই');
  assert.equal(takaEnglish('1250.50'), 'One Thousand Two Hundred Fifty Taka and Fifty Poisha Only');
  assert.equal(takaEnglish('1234567'), 'Twelve Lakh Thirty-Four Thousand Five Hundred Sixty-Seven Taka Only');
  assert.equal(takaEnglish('1000000000'), 'One Hundred Crore Taka Only');
  assert.equal(Rational.of(1, 2).plus(Rational.of(1, 3)).toString(), '5/6'); assert.equal(Rational.parse('1 1/2').toString(), '3/2'); assert.equal(Rational.parse('0.25').toString(), '1/4');
});
test('land conversions and shapes', () => {
  const c = (v, f, t, cfg) => r4(land.convertArea(v, f, t, cfg));
  assert.equal(c(1, 'acre', 'decimal'), '100'); assert.equal(c(1, 'bigha', 'sqft'), '14400'); assert.equal(c(1, 'bigha', 'katha'), '20');
  assert.equal(c(5, 'katha', 'decimal'), '8.2645'); assert.equal(r4(land.convertArea(1000, 'sqft', 'sqm'), 3), '92.903');
  assert.equal(c(1, 'hectare', 'acre'), '2.4711'); assert.equal(c(1, 'acre', 'sqchain'), '10'); assert.equal(c(1, 'acre', 'sqlink'), '100000');
  assert.equal(c(1, 'bigha', 'sqft', { ...land.defaultLand(), kathaSqFt: D(1440) }), '28800');
  for (const u of land.AREA_UNITS) assert.equal(r4(land.convertArea(land.convertArea('123.456', u.id, 'katha'), 'katha', u.id), 6), '123.456');
  assert.equal(r4(land.rectangle(50, 40, 'ft')), '2000'); assert.equal(r4(land.triangle(3, 4, 5, 'ft')), '6');
  assert.equal(r4(land.polygon([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 0, y: 3 }], 'ft')), '12');
  assert.equal(r4(land.fourSidesAverage(50, 40, 30, 20, 'ft')), '1125'); assert.equal(r4(land.rectangle(3, 1, 'yd')), '27');
  assert.throws(() => land.triangle(1, 2, 10, 'ft')); assert.throws(() => land.polygon([{ x: 0, y: 0 }, { x: 1, y: 1 }], 'ft'));
  assert.equal(r4(land.landValue('4356', 50000, 'decimal')), '500000');
  assert.deepEqual(land.breakdown(14400 * 2 + 720 * 5 + 300).map((x) => r4(x)), ['2', '5', '300']);
});
test('distribution, settlement, plots', () => {
  let res = land.distribute([{ name: 'A' }, { name: 'B' }, { name: 'C' }], 'equal', 30, 900);
  assert.deepEqual(res.shares.map((s) => r4(s.area)), ['10', '10', '10']); assert.ok(res.remaining.isZero());
  res = land.distribute([{ name: 'A', weight: '50' }, { name: 'B', weight: '30' }], 'percent', 100);
  assert.equal(r4(res.shares[0].area), '50'); assert.equal(r4(res.remainingArea), '20');
  assert.throws(() => land.distribute([{ name: 'A', weight: '70' }, { name: 'B', weight: '40' }], 'percent', 1));
  res = land.distribute([{ name: 'A', weight: '1/2' }, { name: 'B', weight: '1/3' }, { name: 'C', weight: '1/6' }], 'fraction', 60);
  assert.deepEqual(res.shares.map((s) => r4(s.area)), ['30', '20', '10']); assert.equal(res.distributed.toString(), '1');
  const s = land.settle(new Map([['A', D(100)], ['B', D(100)]]), new Map([['A', D(150)], ['B', D(50)]]));
  assert.equal(s.length, 1); assert.equal(s[0].from, 'A'); assert.equal(s[0].to, 'B'); assert.equal(r4(s[0].amount), '50');
  const a = land.allocatePlots([['P1', 10], ['P2', 10]], [['A', 15], ['B', 5]]);
  assert.equal(a[0][1].length, 2); assert.equal(r4(a[0][1][1][1]), '5'); assert.equal(a[1][1][0][0], 'P2');
});
test('finance', () => {
  const l = M.loan(100000, 12, 12);
  assert.equal(l.emi.toFixed(2), '8884.88'); assert.equal(l.schedule.length, 12); assert.equal(l.schedule.at(-1).balance.toFixed(2), '0.00'); assert.equal(l.totalInterest.toFixed(2), '6618.55');
  assert.equal(M.loan(12000, 0, 12).emi.toFixed(2), '1000.00');
  assert.throws(() => M.loan(0, 10, 12)); assert.throws(() => M.loan(100, -1, 12)); assert.throws(() => M.loan(100, 10, 0));
  assert.deepEqual(M.simpleInterest(10000, 10, 3).map((x) => x.toFixed(2)), ['3000.00', '13000.00']);
  assert.deepEqual(M.compoundInterest(10000, 10, 2, 1).map((x) => x.toFixed(2)), ['2100.00', '12100.00']);
  const ex = M.vat(1000, 15, false); assert.equal(ex.vat.toFixed(2), '150.00'); assert.equal(ex.gross.toFixed(2), '1150.00');
  const inc = M.vat(1150, 15, true); assert.equal(inc.net.toFixed(2), '1000.00'); assert.equal(inc.vat.toFixed(2), '150.00');
  assert.deepEqual(M.discount(1000, 20).map((x) => x.toFixed(2)), ['200.00', '800.00']);
  const [p, pct] = M.profitLoss(800, 1000); assert.equal(p.toFixed(2), '200.00'); assert.equal(pct.toFixed(4), '25.0000');
  assert.equal(M.profitLoss(1000, 800)[0].toFixed(2), '-200.00');
  const [tax, parts] = M.slabTax(600000, M.DEFAULT_TAX_SLABS); assert.equal(tax.toFixed(2), '22500.00'); assert.equal(parts.length, 2);
  assert.equal(M.slabTax(1500000, M.DEFAULT_TAX_SLABS)[0].toFixed(2), '175000.00');
  assert.equal(M.slabTax(300000, M.DEFAULT_TAX_SLABS)[0].toFixed(2), '0.00');
  assert.deepEqual(M.breakIntoNotes(2777).map(([d, c]) => [d, Number(c)]), [[1000, 2], [500, 1], [200, 1], [50, 1], [20, 1], [5, 1], [2, 1]]);
  const [dep, fv] = M.recurringDeposit(1000, 0, 12); assert.equal(dep.toFixed(2), '12000.00'); assert.equal(fv.toFixed(2), '12000.00');
  assert.equal(M.savingsTarget(12000, 0, 0, 12).toFixed(2), '1000.00'); assert.ok(M.recurringDeposit(1000, 8, 12)[1].gt(12000));
  const sp = M.splitExpenses([['A', D(300)], ['B', D(0)], ['C', D(0)]]);
  assert.equal(sp.transfers.length, 2); assert.ok(sp.transfers.every((t) => t[1] === 'A' && t[2].toFixed(2) === '100.00'));
});
test('business', () => {
  assert.equal(M.marginPercent(80, 100).toFixed(4), '20.0000'); assert.equal(M.markupPercent(80, 100).toFixed(4), '25.0000');
  assert.equal(M.priceFromMargin(80, 20).toFixed(2), '100.00'); assert.equal(M.priceFromMarkup(80, 25).toFixed(2), '100.00');
  assert.equal(M.breakEven(10000, 50, 30).units.toFixed(), '500'); assert.throws(() => M.breakEven(1, 10, 10));
  const p = M.partnership(9000, [{ name: 'A', capital: 10000, months: 12 }, { name: 'B', capital: 20000, months: 6 }]);
  assert.equal(p[0][1].toFixed(2), '4500.00'); assert.equal(p[1][1].toFixed(2), '4500.00');
  const ps = M.profit(1000, 600, 100); assert.equal(ps.grossProfit.toFixed(2), '400.00'); assert.equal(ps.netProfit.toFixed(2), '300.00'); assert.equal(ps.netMargin.toFixed(4), '30.0000');
  const lots = [{ qty: 10, unitCost: 100 }, { qty: 10, unitCost: 120 }];
  assert.equal(M.inventoryValue(lots, 10, 'fifo')[1].toFixed(2), '1200.00'); assert.equal(M.inventoryValue(lots, 10, 'avg')[1].toFixed(2), '1100.00');
});
test('construction', () => {
  const b = Lf.brickWork(10, 10, 10, 1, 6, 0); close(b.vol, 83.333, 0.001); assert.equal(b.bricks, 960); assert.ok(b.cementBags > 0 && b.sand > b.cementBags);
  assert.throws(() => Lf.brickWork(0, 1, 5));
  const c = Lf.concrete(100, 1, 2, 4, 0, 0); close(c.dry, 154); close(c.cementBags, 17.6); close(c.sand, 44); close(c.aggregate, 88);
  close(Lf.rodKgPerMeter(8), 0.395, 0.001); close(Lf.rodKgPerMeter(12), 0.889, 0.001);
  close(Lf.paintLitres(200, 2, 100), 4); assert.equal(Lf.tiles(100, 12, 12, 7), 107); close(Lf.roomWallArea(10, 10, 10), 400);
});
test('dates and calendars', () => {
  const d = (s) => Lf.parseISO(s);
  assert.deepEqual(Lf.toBangla(d('2026-04-14')), { year: 1433, month: 1, day: 1 });
  assert.deepEqual(Lf.toBangla(d('2025-12-16')), { year: 1432, month: 9, day: 1 });
  assert.deepEqual(Lf.toBangla(d('2026-02-21')), { year: 1432, month: 11, day: 8 });
  assert.deepEqual(Lf.toBangla(d('2026-03-26')), { year: 1432, month: 12, day: 12 });
  assert.deepEqual(Lf.toBangla(d('2026-04-13')), { year: 1432, month: 12, day: 30 });
  assert.deepEqual(Lf.toBangla(d('2024-04-13')), { year: 1430, month: 12, day: 30 });
  for (let i = 0; i <= 800; i++) { const g = d('2024-01-01') + i * 86400000; const b = Lf.toBangla(g); assert.equal(Lf.fromBangla(b.year, b.month, b.day), g); }
  const h = Lf.toHijri(d('2024-03-20')); assert.equal(h.year, 1445); assert.equal(h.month, 9); assert.ok(h.day >= 8 && h.day <= 11);
  const a = Lf.age(d('2000-05-20'), d('2026-12-10')); assert.equal(a.years, 26); assert.equal(a.months, 6); assert.equal(a.days, 20);
  assert.throws(() => Lf.age(d('2030-01-01'), d('2026-01-01')));
  assert.equal(Lf.workingDays(d('2026-12-06'), d('2026-12-12')), 5);
});
test('units', () => {
  close(Lf.convertUnit(100, 'TEMPERATURE', 'c', 'f'), 212); close(Lf.convertUnit(1, 'LENGTH', 'mi', 'km'), 1.609344);
  close(Lf.convertUnit(1, 'WEIGHT', 'maund', 'seer'), 40, 1e-3); close(Lf.convertUnit(10, 'FUEL', 'l100', 'kmpl'), 10);
  close(Lf.convertUnit(1, 'DATA', 'gb', 'mb'), 1024); assert.throws(() => Lf.convertUnit(-300, 'TEMPERATURE', 'c', 'k'));
  for (const [cat, list] of Object.entries(Lf.UNITS)) for (const u of list) close(Lf.convertUnit(Lf.convertUnit(37.5, cat, u.id, list[0].id), cat, list[0].id, u.id), 37.5);
  assert.equal(Lf.UNIT_CATEGORIES.length, 14);
});
test('education', () => {
  const S = (n, m, o = {}) => ({ name: n, marks: m, ...o });
  assert.equal(Lf.boardGpa([1, 2, 3, 4, 5, 6].map((i) => S('S' + i, 85))).gpa, 5);
  const mixed = [S('A', 85), S('B', 65)]; assert.equal(Lf.boardGpa(mixed).gpa, 4.25);
  assert.equal(Lf.boardGpa([...mixed, S('Opt', 85, { optional: true })]).gpa, 5);
  const fail = Lf.boardGpa([S('A', 85), S('B', 20)]); assert.ok(fail.failed); assert.equal(fail.gpa, 0);
  const r = Lf.weightedGpa([S('A', 80, { credit: 3 }), S('B', 60, { credit: 1 })]); assert.equal(r.gpa, 3.75); assert.equal(r.letter, 'A');
  assert.equal(Lf.cgpa([[3, 15], [4, 15]]), 3.5); assert.throws(() => Lf.percent(120, 100));
});
test('electricity and everyday', () => {
  const b = Lf.electricityBill(100, 2); assert.equal(b.energy.toFixed(2), '607.00'); assert.equal(b.total.toFixed(2), '767.55');
  assert.equal(Lf.electricityBill(50, 0).energy.toFixed(2), '231.50');
  const [dd, mm] = Lf.consumption([{ watt: 75, hours: 10, qty: 2 }]); close(dd, 1.5); close(mm, 45);
  const bm = Lf.bmi(70, 175); close(bm.bmi, 22.857, 0.001); assert.equal(bm.who, 'NORMAL'); assert.equal(Lf.bmi(74, 175).asian, 'OVER');
  assert.deepEqual(Lf.fuelCost(100, 10, 125), [10, 1250]); assert.deepEqual(Lf.speedDistanceTime(null, 60, 2), [120, 60, 2]);
  assert.deepEqual(new Set(Lf.randomNumbers(1, 10, 10, true)), new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
  assert.throws(() => Lf.randomNumbers(1, 3, 5, true));
});
test('smart parser (Bangla and English)', () => {
  const today = Lf.todayUTC();
  const v = (q) => { const r = smartParse(q, land.defaultLand(), today); assert.ok(r.ok, `Not understood: ${q}`); return r4(r.value); };
  assert.equal(v('2500 টাকার 15% কত?'), '375'); assert.equal(v('২৫০০ টাকার ১৫% কত?'), '375'); assert.equal(v('৫ কাঠা কত শতাংশ?'), '8.2645');
  assert.equal(v('১০০০ বর্গফুট কত বর্গমিটার?'), '92.903'); assert.equal(v('৫০০০০ টাকার ১২% লাভ কত?'), '6000');
  assert.equal(v('৩ বছর ৫ মাসে কত দিন?'), String(Lf.daysBetween(today, Lf.addYMD(today, 3, 5, 0))));
  assert.equal(v('১০০ টাকা করে ২৫ জনকে দিলে কত টাকা লাগবে?'), '2500');
  assert.equal(v('15% of 2500'), '375'); assert.equal(v('5 katha to decimal'), '8.2645'); assert.equal(v('10 km in miles'), '6.2137');
  assert.equal(v('1000 taka divided among 4'), '250'); assert.equal(v('2 + 3 * 4'), '14'); assert.equal(v('25 plus 30'), '55');
  assert.equal(v('২৫ যোগ ৩০'), '55'); assert.equal(v('১০০ গুণ ৫'), '500'); assert.equal(v('১ বিঘা কত বিঘা'), '1'); assert.equal(v('১ বিঘা কত কাঠা'), '20');
  assert.equal(smartParse('hello world').ok, false); assert.equal(smartParse('').ok, false);
});

test('zakat, MFS charge and savings certificate', () => {
  const z = M.zakat(500000, 100000, M.NISAB_SILVER_GRAMS, 200);
  assert.equal(z.nisab.toFixed(2), '122472.00'); assert.equal(z.zakat.toFixed(2), '10000.00'); assert.equal(z.due, true);
  assert.equal(M.zakat(100000, 0, M.NISAB_SILVER_GRAMS, 200).due, false);
  assert.equal(M.mfsCashOut(5000, '18.5').charge.toFixed(2), '92.50');
  const mx = M.mfsMaxCashOut(10185, '18.5'); assert.equal(mx.amount.toFixed(2), '10000.00'); assert.equal(mx.charge.toFixed(2), '185.00');
  const q = M.savingsCertificate(100000, 12, 3, 4, 10); assert.equal(q.perPaymentNet.toFixed(2), '2700.00'); assert.equal(q.maturity.toFixed(2), '132400.00');
  assert.equal(M.savingsCertificate(200000, '11.83', 5, 0, 10).netProfit.toFixed(2), '106470.00');
});
