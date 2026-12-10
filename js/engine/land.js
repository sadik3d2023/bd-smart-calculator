// Land measurement and property distribution (port of LandEngine.kt and DistributionEngine.kt).
import { D, Decimal, Rational } from './core.js';

export const defaultLand = () => ({ decimalSqFt: D('435.6'), kathaSqFt: D(720), kathaPerBigha: D(20) });
export const SQFT_PER_SQM = D(1).div('0.09290304');

export const AREA_UNITS = [
  ['sqft', 'Square Feet', 'বর্গফুট'], ['sqin', 'Square Inch', 'বর্গইঞ্চি'], ['sqyd', 'Square Yard', 'বর্গগজ'],
  ['sqm', 'Square Meter', 'বর্গমিটার'], ['decimal', 'Decimal / Shotok', 'শতাংশ / শতক'], ['katha', 'Katha', 'কাঠা'],
  ['bigha', 'Bigha', 'বিঘা'], ['acre', 'Acre', 'একর'], ['hectare', 'Hectare', 'হেক্টর'],
  ['sqchain', 'Square Chain', 'বর্গচেইন'], ['sqlink', 'Square Link', 'বর্গলিংক'],
].map(([id, en, bn]) => ({ id, en, bn }));

export function sqFt(unit, cfg = defaultLand()) {
  switch (unit) {
    case 'sqft': return D(1);
    case 'sqin': return D(1).div(144);
    case 'sqyd': return D(9);
    case 'sqm': return SQFT_PER_SQM;
    case 'decimal': return cfg.decimalSqFt;
    case 'katha': return cfg.kathaSqFt;
    case 'bigha': return cfg.kathaSqFt.times(cfg.kathaPerBigha);
    case 'acre': return cfg.decimalSqFt.times(100);
    case 'hectare': return SQFT_PER_SQM.times(10000);
    case 'sqchain': return D(4356);
    case 'sqlink': return D('0.4356');
    default: throw new Error('Unknown unit ' + unit);
  }
}

export const LENGTH_UNITS = [
  ['ft', 'Feet', 'ফুট', D(1)], ['in', 'Inch', 'ইঞ্চি', D(1).div(12)], ['yd', 'Yard (Gaj)', 'গজ', D(3)],
  ['hat', 'Hat (Cubit, 18 in)', 'হাত', D('1.5')], ['m', 'Meter', 'মিটার', D(1).div('0.3048')],
  ['chain', 'Chain (66 ft)', 'চেইন', D(66)], ['link', 'Link (0.66 ft)', 'লিংক', D('0.66')],
].map(([id, en, bn, feet]) => ({ id, en, bn, feet }));
export const lengthFeet = (id) => LENGTH_UNITS.find((u) => u.id === id).feet;

export const convertArea = (v, from, to, cfg) => D(v).times(sqFt(from, cfg)).div(sqFt(to, cfg));
export const convertAll = (v, from, cfg) => AREA_UNITS.map((u) => [u, convertArea(v, from, u.id, cfg)]);
export const toFeet = (v, unit) => D(v).times(lengthFeet(unit));

export function rectangle(l, w, unit) {
  if (D(l).isNeg() || D(w).isNeg()) throw new Error('Length and width cannot be negative');
  return toFeet(l, unit).times(toFeet(w, unit));
}
export const fourSidesAverage = (n, s, e, w, unit) => rectangle(D(n).plus(s).div(2), D(e).plus(w).div(2), unit);

export function triangle(a, b, c, unit) {
  const f = lengthFeet(unit).toNumber();
  const x = a * f, y = b * f, z = c * f;
  if (!(x > 0 && y > 0 && z > 0)) throw new Error('Sides must be positive');
  if (!(x + y > z && x + z > y && y + z > x)) throw new Error('These sides cannot form a triangle');
  const s = (x + y + z) / 2;
  return D(Math.sqrt(s * (s - x) * (s - y) * (s - z)).toPrecision(15));
}
export const trapezoid = (a, b, h, unit) => toFeet(a, unit).plus(toFeet(b, unit)).div(2).times(toFeet(h, unit));

export function polygon(points, unit) {
  if (points.length < 3) throw new Error('At least 3 corner points are needed');
  let sum = 0;
  for (let i = 0; i < points.length; i++) { const p = points[i], q = points[(i + 1) % points.length]; sum += p.x * q.y - q.x * p.y; }
  const f = lengthFeet(unit).toNumber();
  return D(((Math.abs(sum) / 2) * f * f).toPrecision(15));
}
export function perimeter(points) {
  let p = 0;
  for (let i = 0; i < points.length; i++) { const a = points[i], b = points[(i + 1) % points.length]; p += Math.hypot(b.x - a.x, b.y - a.y); }
  return p;
}
export const landValue = (areaSqFt, price, priceUnit, cfg) => D(areaSqFt).div(sqFt(priceUnit, cfg)).times(price);

export function breakdown(areaSqFt, cfg = defaultLand()) {
  const bighaSq = cfg.kathaSqFt.times(cfg.kathaPerBigha);
  const a = D(areaSqFt);
  const bigha = a.divToInt(bighaSq);
  let rest = a.minus(bigha.times(bighaSq));
  const katha = rest.divToInt(cfg.kathaSqFt);
  rest = rest.minus(katha.times(cfg.kathaSqFt));
  return [bigha, katha, rest];
}

// ── Distribution ──
export function distribute(owners, mode, totalArea, totalValue = D(0)) {
  if (!owners.length) throw new Error('Add at least one owner');
  if (D(totalArea).isNeg() || D(totalValue).isNeg()) throw new Error('Totals cannot be negative');
  const shares = owners.map((o) => {
    if (mode === 'equal') return new Rational(1n, BigInt(owners.length));
    const r = Rational.parse(o.weight);
    if (r.sign() < 0) throw new Error(mode === 'percent' ? 'Percentage cannot be negative' : 'Fraction cannot be negative');
    return mode === 'percent' ? r.div(100) : r;
  });
  const total = shares.reduce((a, b) => a.plus(b), Rational.ZERO);
  if (total.cmp(Rational.ONE) > 0) throw new Error(mode === 'percent' ? 'Percentages add up to more than 100%' : 'Fractions add up to more than 1');
  const list = owners.map((o, i) => {
    const s = shares[i], sd = s.toDecimal();
    return { name: o.name, share: s, percent: sd.times(100), area: D(totalArea).times(sd), value: D(totalValue).times(sd) };
  });
  const rem = Rational.ONE.minus(total);
  return { shares: list, distributed: total, remaining: rem, remainingArea: D(totalArea).times(rem.toDecimal()), remainingValue: D(totalValue).times(rem.toDecimal()) };
}

/** Minimal payer → receiver transfers. entitled/received: Map name → Decimal */
export function settle(entitled, received) {
  const bal = [...entitled.keys()].map((k) => [k, (received.get(k) || D(0)).minus(entitled.get(k) || D(0))]);
  const p = bal.filter(([, v]) => v.gt(0)).sort((a, b) => b[1].cmp(a[1]));
  const r = bal.filter(([, v]) => v.lt(0)).map(([k, v]) => [k, v.neg()]).sort((a, b) => b[1].cmp(a[1]));
  const out = []; let i = 0, j = 0;
  while (i < p.length && j < r.length) {
    const amt = Decimal.min(p[i][1], r[j][1]);
    if (amt.gt(0)) out.push({ from: p[i][0], to: r[j][0], amount: amt.toDecimalPlaces(2, Decimal.ROUND_HALF_UP) });
    p[i][1] = p[i][1].minus(amt); r[j][1] = r[j][1].minus(amt);
    if (p[i][1].isZero()) i++;
    if (r[j][1].isZero()) j++;
  }
  return out;
}

/** Fills owners in order from plots, splitting plots where needed. Returns [[owner, [[plot, area]...]]...] */
export function allocatePlots(plots, ownerAreas) {
  const queue = plots.map(([n, a]) => [n, D(a)]); let idx = 0; const res = [];
  for (const [owner, need0] of ownerAreas) {
    let need = D(need0); const list = [];
    while (need.gt(0) && idx < queue.length) {
      const [plot, avail] = queue[idx]; const take = Decimal.min(avail, need);
      list.push([plot, take]); need = need.minus(take);
      const left = avail.minus(take);
      if (left.isZero()) idx++; else queue[idx] = [plot, left];
    }
    res.push([owner, list, need]);
  }
  return res;
}
