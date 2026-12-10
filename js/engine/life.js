// Construction, date, units, education, electricity and everyday tools
// (ports of ConstructionEngine, DateEngine, UnitEngine, EducationEngine, UtilityEngine, MiscEngine).
import { D, Decimal } from './core.js';

// ── Construction ── (inputs in feet / inches as named; volumes in cft)
export const C = { CFT_PER_M3: 35.3147, BAG_CFT: 1.25, CONCRETE_DRY: 1.54, MORTAR_DRY: 1.33, STEEL_KG_M3: 7850 };
export function brickWork(L, H, tIn, cement = 1, sand = 6, wastage = 5, openings = 0) {
  if (!(L > 0 && H > 0 && tIn > 0)) throw new Error('Dimensions must be positive');
  if (!(cement > 0 && sand > 0)) throw new Error('Mix ratio must be positive');
  const area = Math.max(L * H - openings, 0), vol = (area * tIn) / 12;
  const net = (vol * 1728) / (10 * 5 * 3);
  const bricks = Math.ceil(net * (1 + wastage / 100));
  const solid = (net * (9.5 * 4.5 * 2.75)) / 1728;
  const wet = Math.max(vol - solid, 0), dry = wet * C.MORTAR_DRY;
  return { vol, bricks, wet, dry, cementBags: (dry * cement) / (cement + sand) / C.BAG_CFT, sand: (dry * sand) / (cement + sand) };
}
export function concrete(volCft, cement = 1, sand = 2, agg = 4, steelPct = 0, wastage = 2) {
  if (volCft < 0) throw new Error('Volume cannot be negative');
  if (!(cement > 0 && sand >= 0 && agg >= 0)) throw new Error('Mix ratio must be positive');
  const wet = volCft * (1 + wastage / 100), dry = wet * C.CONCRETE_DRY, t = cement + sand + agg, m3 = wet / C.CFT_PER_M3;
  return { wet, m3, dry, cementBags: (dry * cement) / t / C.BAG_CFT, sand: (dry * sand) / t, aggregate: (dry * agg) / t, steelKg: ((m3 * steelPct) / 100) * C.STEEL_KG_M3 };
}
export const rodKgPerMeter = (d) => (d * d) / 162;
export function rodWeight(d, lenFt, count) { if (!(d > 0 && lenFt >= 0 && count >= 0)) throw new Error('Invalid rod values'); return rodKgPerMeter(d) * lenFt * 0.3048 * count; }
export function plaster(area, tIn = 0.5, cement = 1, sand = 4, wastage = 5) {
  if (!(area >= 0 && tIn > 0)) throw new Error('Invalid plaster values');
  const wet = ((area * tIn) / 12) * (1 + wastage / 100), dry = wet * C.MORTAR_DRY;
  return { area, wet, dry, cementBags: (dry * cement) / (cement + sand) / C.BAG_CFT, sand: (dry * sand) / (cement + sand) };
}
export const roomWallArea = (l, w, h, open = 0) => Math.max(2 * (l + w) * h - open, 0);
export function paintLitres(area, coats = 2, cover = 100) { if (!(cover > 0 && coats > 0)) throw new Error('Coverage and coats must be positive'); return (area * coats) / cover; }
export function tiles(area, tl, tw, wastage = 7) { if (!(tl > 0 && tw > 0)) throw new Error('Tile size must be positive'); return Math.ceil((area / ((tl * tw) / 144)) * (1 + wastage / 100)); }
export const pipeLitres = (dIn, lenFt) => Math.PI * (dIn / 24) ** 2 * lenFt * 28.3168;
export function roofSheets(L, W, sheetL, effW = 2.5, wastage = 5) {
  if (!(sheetL > 0 && effW > 0)) throw new Error('Sheet size must be positive');
  const rows = Math.ceil(W / Math.max(sheetL - 0.5, 0.1)), cols = Math.ceil(L / effW);
  return Math.ceil(rows * cols * (1 + wastage / 100));
}

// ── Dates (all dates are {y,m,d} handled through UTC to avoid time-zone shifts) ──
export const BANGLA_MONTHS_BN = ['বৈশাখ', 'জ্যৈষ্ঠ', 'আষাঢ়', 'শ্রাবণ', 'ভাদ্র', 'আশ্বিন', 'কার্তিক', 'অগ্রহায়ণ', 'পৌষ', 'মাঘ', 'ফাল্গুন', 'চৈত্র'];
export const BANGLA_MONTHS_EN = ['Boishakh', 'Joishtho', 'Asharh', 'Srabon', 'Bhadro', 'Ashwin', 'Kartik', 'Agrohayon', 'Poush', 'Magh', 'Falgun', 'Choitro'];
export const HIJRI_MONTHS_EN = ['Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani', 'Jumada al-Ula', 'Jumada al-Akhirah', 'Rajab', "Sha'ban", 'Ramadan', 'Shawwal', "Dhu al-Qadah", 'Dhu al-Hijjah'];
export const HIJRI_MONTHS_BN = ['মহররম', 'সফর', 'রবিউল আউয়াল', 'রবিউস সানি', 'জমাদিউল আউয়াল', 'জমাদিউস সানি', 'রজব', 'শাবান', 'রমজান', 'শাওয়াল', 'জিলকদ', 'জিলহজ'];
export const WEEKDAYS_BN = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
export const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY = 86400000;
export const parseISO = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (!m) throw new Error('Invalid date'); const t = Date.UTC(+m[1], +m[2] - 1, +m[3]); const d = new Date(t); if (d.getUTCDate() !== +m[3]) throw new Error('Invalid date'); return t; };
export const todayUTC = () => { const n = new Date(); return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()); };
export const toISO = (t) => new Date(t).toISOString().slice(0, 10);
export const ymd = (t) => { const d = new Date(t); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; };
export const daysBetween = (a, b) => Math.round((b - a) / DAY);
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m 1-12
/** java.time-like plusMonths: clamps the day to month length. */
export function addYMD(t, years, months, days) {
  let [y, m, d] = ymd(t);
  let total = y * 12 + (m - 1) + years * 12 + months;
  y = Math.floor(total / 12); m = (total % 12) + 1;
  d = Math.min(d, dim(y, m));
  return Date.UTC(y, m - 1, d) + days * DAY;
}
/** Period between two dates (years, months, days) like java.time.Period.between. */
export function period(a, b) {
  let [y1, m1, d1] = ymd(a); const [y2, m2, d2] = ymd(b);
  let months = (y2 * 12 + m2) - (y1 * 12 + m1), days = d2 - d1;
  if (months > 0 && days < 0) { months--; days = daysBetween(addYMD(a, 0, months, 0), b); }
  else if (months < 0 && days > 0) { months++; days -= dim(y2, m2); }
  return { years: Math.trunc(months / 12), months: months % 12, days };
}
export function age(birth, on = todayUTC()) {
  if (birth > on) throw new Error('Birth date is in the future');
  const p = period(birth, on);
  const [by, bm, bd] = ymd(birth), [oy] = ymd(on);
  let next = bm === 2 && bd === 29 && !isLeap(oy) ? Date.UTC(oy, 2, 1) : Date.UTC(oy, bm - 1, bd);
  if (next < on) next = addYMD(birth, oy - by + 1, 0, 0);
  const totalDays = daysBetween(birth, on);
  const tm = p.years * 12 + p.months;
  return { ...p, totalDays, totalWeeks: Math.floor(totalDays / 7), totalMonths: tm, nextBirthdayInDays: daysBetween(on, next) };
}
export function workingDays(a, b, weekend = [5, 6], holidays = []) {
  let [s, e] = a > b ? [b, a] : [a, b]; let n = 0;
  for (let t = s; t <= e; t += DAY) if (!weekend.includes(new Date(t).getUTCDay()) && !holidays.includes(t)) n++;
  return n;
}
function banglaLengths(startYear) { return [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, isLeap(startYear + 1) ? 30 : 29, 30]; }
/** Revised Bangladesh calendar (Bangla Academy, from 1426/2019): 1 Boishakh = 14 April. */
export function toBangla(t) {
  const [y] = ymd(t);
  const startYear = t < Date.UTC(y, 3, 14) ? y - 1 : y;
  let idx = daysBetween(Date.UTC(startYear, 3, 14), t); const L = banglaLengths(startYear); let m = 0;
  while (idx >= L[m]) { idx -= L[m]; m++; }
  return { year: startYear - 593, month: m + 1, day: idx + 1 };
}
export function fromBangla(year, month, day) {
  const startYear = year + 593, L = banglaLengths(startYear);
  if (!(month >= 1 && month <= 12 && day >= 1 && day <= L[month - 1])) throw new Error('Invalid Bangla date');
  let days = 0; for (let i = 0; i < month - 1; i++) days += L[i];
  return Date.UTC(startYear, 3, 14) + (days + day - 1) * DAY;
}
/** Tabular Islamic calendar (approximate; actual dates depend on moon sighting). */
export function toHijri(t, adjust = 0) {
  const jd = Math.floor((t + adjust * DAY) / DAY) + 2440588;
  const l0 = jd - 1948440 + 10632, n = Math.floor((l0 - 1) / 10631);
  let l = l0 - 10631 * n + 354;
  const j = Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) + Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l = l - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const month = Math.floor((24 * l) / 709), day = l - Math.floor((709 * month) / 24), year = 30 * n + j - 30;
  return { year, month, day };
}

// ── Units ──
const u = (id, en, bn, f) => ({ id, en, bn, f });
export const UNIT_CATEGORIES = [
  ['LENGTH', 'Length', 'দৈর্ঘ্য'], ['AREA', 'Area', 'ক্ষেত্রফল'], ['WEIGHT', 'Weight', 'ওজন'], ['VOLUME', 'Volume', 'আয়তন'],
  ['TEMPERATURE', 'Temperature', 'তাপমাত্রা'], ['SPEED', 'Speed', 'গতি'], ['TIME', 'Time', 'সময়'], ['PRESSURE', 'Pressure', 'চাপ'],
  ['ENERGY', 'Energy', 'শক্তি'], ['POWER', 'Power', 'ক্ষমতা'], ['DATA', 'Data storage', 'ডেটা'], ['FUEL', 'Fuel consumption', 'জ্বালানি খরচ'],
  ['ELECTRICITY', 'Electric current', 'বিদ্যুৎ'], ['FREQUENCY', 'Frequency', 'কম্পাঙ্ক'],
].map(([id, en, bn]) => ({ id, en, bn }));
const T = 0.0116638125;
export const UNITS = {
  LENGTH: [u('m', 'Meter', 'মিটার', 1), u('km', 'Kilometer', 'কিলোমিটার', 1000), u('cm', 'Centimeter', 'সেন্টিমিটার', 0.01), u('mm', 'Millimeter', 'মিলিমিটার', 0.001), u('in', 'Inch', 'ইঞ্চি', 0.0254), u('ft', 'Foot', 'ফুট', 0.3048), u('yd', 'Yard (Gaj)', 'গজ', 0.9144), u('hat', 'Hat (Cubit)', 'হাত', 0.4572), u('mi', 'Mile', 'মাইল', 1609.344), u('nmi', 'Nautical mile', 'নটিক্যাল মাইল', 1852), u('chain', 'Chain', 'চেইন', 20.1168)],
  AREA: [u('sqm', 'Square meter', 'বর্গমিটার', 1), u('sqft', 'Square foot', 'বর্গফুট', 0.09290304), u('sqin', 'Square inch', 'বর্গইঞ্চি', 0.00064516), u('sqyd', 'Square yard', 'বর্গগজ', 0.83612736), u('sqkm', 'Square kilometer', 'বর্গকিলোমিটার', 1e6), u('ha', 'Hectare', 'হেক্টর', 1e4), u('acre', 'Acre', 'একর', 4046.8564224), u('decimal', 'Decimal (Shotok)', 'শতাংশ', 40.468564224), u('katha', 'Katha (720 sq ft)', 'কাঠা (৭২০ বর্গফুট)', 720 * 0.09290304), u('bigha', 'Bigha (14,400 sq ft)', 'বিঘা (১৪,৪০০ বর্গফুট)', 14400 * 0.09290304)],
  WEIGHT: [u('kg', 'Kilogram', 'কিলোগ্রাম', 1), u('g', 'Gram', 'গ্রাম', 0.001), u('mg', 'Milligram', 'মিলিগ্রাম', 1e-6), u('t', 'Metric ton', 'মেট্রিক টন', 1000), u('lb', 'Pound', 'পাউন্ড', 0.45359237), u('oz', 'Ounce', 'আউন্স', 0.028349523125), u('maund', 'Maund (40 seer)', 'মণ', 37.3242), u('seer', 'Seer', 'সের', 0.933105), u('chhatak', 'Chhatak', 'ছটাক', 0.0583190625), u('tola', 'Tola (Bhori)', 'তোলা / ভরি', T), u('ana', 'Ana (1/16 bhori)', 'আনা', T / 16), u('ratti', 'Ratti', 'রতি', T / 96)],
  VOLUME: [u('l', 'Liter', 'লিটার', 1), u('ml', 'Milliliter', 'মিলিলিটার', 0.001), u('m3', 'Cubic meter', 'ঘনমিটার', 1000), u('cft', 'Cubic foot', 'ঘনফুট', 28.316846592), u('cin', 'Cubic inch', 'ঘনইঞ্চি', 0.016387064), u('gal', 'US gallon', 'ইউএস গ্যালন', 3.785411784), u('ukgal', 'Imperial gallon', 'ইম্পেরিয়াল গ্যালন', 4.54609), u('cup', 'Cup (US)', 'কাপ', 0.2365882365), u('tbsp', 'Tablespoon', 'টেবিল চামচ', 0.01478676478125), u('tsp', 'Teaspoon', 'চা চামচ', 0.00492892159375)],
  TEMPERATURE: [u('c', 'Celsius', 'সেলসিয়াস', 1), u('f', 'Fahrenheit', 'ফারেনহাইট', 1), u('k', 'Kelvin', 'কেলভিন', 1)],
  SPEED: [u('mps', 'Meter/second', 'মিটার/সেকেন্ড', 1), u('kmph', 'Kilometer/hour', 'কিমি/ঘণ্টা', 1000 / 3600), u('mph', 'Mile/hour', 'মাইল/ঘণ্টা', 0.44704), u('knot', 'Knot', 'নট', 1852 / 3600), u('fps', 'Foot/second', 'ফুট/সেকেন্ড', 0.3048)],
  TIME: [u('s', 'Second', 'সেকেন্ড', 1), u('min', 'Minute', 'মিনিট', 60), u('h', 'Hour', 'ঘণ্টা', 3600), u('d', 'Day', 'দিন', 86400), u('wk', 'Week', 'সপ্তাহ', 604800), u('mo', 'Month (30.44 d)', 'মাস (৩০.৪৪ দিন)', 2629746), u('yr', 'Year (365.25 d)', 'বছর (৩৬৫.২৫ দিন)', 31557600), u('ms', 'Millisecond', 'মিলিসেকেন্ড', 0.001)],
  PRESSURE: [u('pa', 'Pascal', 'প্যাসকেল', 1), u('kpa', 'Kilopascal', 'কিলোপ্যাসকেল', 1000), u('bar', 'Bar', 'বার', 1e5), u('atm', 'Atmosphere', 'অ্যাটমোস্ফিয়ার', 101325), u('psi', 'PSI', 'পিএসআই', 6894.757293168), u('mmhg', 'mmHg', 'মিমি পারদ', 133.322387415)],
  ENERGY: [u('j', 'Joule', 'জুল', 1), u('kj', 'Kilojoule', 'কিলোজুল', 1000), u('cal', 'Calorie', 'ক্যালরি', 4.184), u('kcal', 'Kilocalorie', 'কিলোক্যালরি', 4184), u('wh', 'Watt-hour', 'ওয়াট-ঘণ্টা', 3600), u('kwh', 'Kilowatt-hour (Unit)', 'কিলোওয়াট-ঘণ্টা (ইউনিট)', 3.6e6), u('btu', 'BTU', 'বিটিইউ', 1055.05585262)],
  POWER: [u('w', 'Watt', 'ওয়াট', 1), u('kw', 'Kilowatt', 'কিলোওয়াট', 1000), u('mw', 'Megawatt', 'মেগাওয়াট', 1e6), u('hp', 'Horsepower', 'অশ্বশক্তি', 745.69987158227), u('btuh', 'BTU/hour', 'বিটিইউ/ঘণ্টা', 0.29307107), u('ton', 'Ton (AC)', 'টন (এসি)', 3516.8528)],
  DATA: [u('b', 'Byte', 'বাইট', 1), u('kb', 'Kilobyte (1024)', 'কিলোবাইট', 1024), u('mb', 'Megabyte', 'মেগাবাইট', 1024 ** 2), u('gb', 'Gigabyte', 'গিগাবাইট', 1024 ** 3), u('tb', 'Terabyte', 'টেরাবাইট', 1024 ** 4), u('bit', 'Bit', 'বিট', 0.125)],
  FUEL: [u('kmpl', 'Kilometer/liter', 'কিমি/লিটার', 1), u('l100', 'Liter/100 km', 'লিটার/১০০ কিমি', 1), u('mpg', 'Miles/US gallon', 'মাইল/গ্যালন', 0.425143707)],
  ELECTRICITY: [u('a', 'Ampere', 'অ্যাম্পিয়ার', 1), u('ma', 'Milliampere', 'মিলিঅ্যাম্পিয়ার', 0.001), u('ka', 'Kiloampere', 'কিলোঅ্যাম্পিয়ার', 1000)],
  FREQUENCY: [u('hz', 'Hertz', 'হার্জ', 1), u('khz', 'Kilohertz', 'কিলোহার্জ', 1e3), u('mhz', 'Megahertz', 'মেগাহার্জ', 1e6), u('ghz', 'Gigahertz', 'গিগাহার্জ', 1e9), u('rpm', 'RPM', 'আরপিএম', 1 / 60)],
};
export const findUnit = (cat, id) => UNITS[cat].find((x) => x.id === id);
export function convertUnit(v, cat, from, to) {
  if (from === to) return v;
  if (cat === 'TEMPERATURE') {
    const c = from === 'c' ? v : from === 'f' ? ((v - 32) * 5) / 9 : v - 273.15;
    if (c < -273.15 - 1e-9) throw new Error('Below absolute zero');
    return to === 'c' ? c : to === 'f' ? (c * 9) / 5 + 32 : c + 273.15;
  }
  if (cat === 'FUEL') {
    let k = from === 'kmpl' ? v : from === 'mpg' ? v * 0.425143707 : (() => { if (v === 0) throw new Error('Cannot be zero'); return 100 / v; })();
    if (to === 'kmpl') return k; if (to === 'mpg') return k / 0.425143707;
    if (k === 0) throw new Error('Cannot be zero'); return 100 / k;
  }
  return (v * findUnit(cat, from).f) / findUnit(cat, to).f;
}

// ── Education ──
const band = (min, letter, point) => ({ min, letter, point });
export const GRADING = {
  board: { id: 'board', en: 'SSC/HSC (Board)', bn: 'এসএসসি/এইচএসসি (বোর্ড)', max: 5, bands: [band(80, 'A+', 5), band(70, 'A', 4), band(60, 'A-', 3.5), band(50, 'B', 3), band(40, 'C', 2), band(33, 'D', 1), band(0, 'F', 0)] },
  ugc: { id: 'ugc', en: 'University (UGC)', bn: 'বিশ্ববিদ্যালয় (ইউজিসি)', max: 4, bands: [band(80, 'A+', 4), band(75, 'A', 3.75), band(70, 'A-', 3.5), band(65, 'B+', 3.25), band(60, 'B', 3), band(55, 'B-', 2.75), band(50, 'C+', 2.5), band(45, 'C', 2.25), band(40, 'D', 2), band(0, 'F', 0)] },
};
const round2 = (x) => D(x).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
export function grade(sys, pct) { if (!(pct >= 0 && pct <= 100)) throw new Error('Marks must be between 0 and 100%'); return sys.bands.find((b) => pct >= b.min); }
export function percent(obt, full) {
  if (!(full > 0)) throw new Error('Full marks must be greater than zero');
  if (!(obt >= 0 && obt <= full)) throw new Error('Obtained marks must be between 0 and full marks');
  return (obt / full) * 100;
}
export const letterFromPoint = (sys, p) => [...sys.bands].sort((a, b) => b.point - a.point).find((b) => p >= b.point).letter;
export function boardGpa(subjects) {
  if (!subjects.some((s) => !s.optional)) throw new Error('Add at least one compulsory subject');
  const graded = subjects.map((s) => [s, grade(GRADING.board, percent(s.marks, s.full ?? 100))]);
  const comp = graded.filter(([s]) => !s.optional);
  if (comp.some(([, g]) => g.point === 0)) return { gpa: 0, letter: 'F', failed: true, graded };
  let total = comp.reduce((a, [, g]) => a + g.point, 0);
  graded.filter(([s]) => s.optional).forEach(([, g]) => { total += Math.max(g.point - 2, 0); });
  const g = round2(Math.min(total / comp.length, 5));
  return { gpa: g, letter: letterFromPoint(GRADING.board, g), failed: false, graded };
}
export function weightedGpa(subjects, sys = GRADING.ugc) {
  if (!subjects.length) throw new Error('Add at least one course');
  if (!subjects.every((s) => s.credit > 0)) throw new Error('Credits must be positive');
  const graded = subjects.map((s) => [s, grade(sys, percent(s.marks, s.full ?? 100))]);
  const cr = graded.reduce((a, [s]) => a + s.credit, 0);
  const gpa = round2(graded.reduce((a, [s, g]) => a + g.point * s.credit, 0) / cr);
  return { gpa, letter: letterFromPoint(sys, gpa), failed: graded.some(([, g]) => g.point === 0), graded };
}
export function cgpa(sems) {
  if (!sems.length) throw new Error('Add at least one semester');
  const cr = sems.reduce((a, s) => a + s[1], 0); if (!(cr > 0)) throw new Error('Credits must be positive');
  return round2(sems.reduce((a, s) => a + s[0] * s[1], 0) / cr);
}

// ── Electricity (editable tariff; defaults = BERC residential LT-A, March 2024 reference) ──
export const DEFAULT_TARIFF = { slabs: [[75, '5.26'], [125, '8.50'], [100, '9.10'], [100, '9.62'], [200, '15.01'], [null, '17.35']], lifelineLimit: 50, lifelineRate: '4.63', demandPerKw: 42, meterRent: 40, vat: 5 };
export function electricityBill(units, loadKw, t = DEFAULT_TARIFF) {
  units = D(units); loadKw = D(loadKw);
  if (units.isNeg()) throw new Error('Units cannot be negative');
  if (loadKw.isNeg()) throw new Error('Load cannot be negative');
  const br = []; let energy = D(0);
  if (units.lte(t.lifelineLimit)) { energy = units.times(t.lifelineRate); br.push([units, D(t.lifelineRate), energy]); }
  else {
    let rem = units;
    for (const [w, rate] of t.slabs) { if (rem.lte(0)) break; const p = w == null ? rem : Decimal.min(rem, w); const c = p.times(rate); br.push([p, D(rate), c]); energy = energy.plus(c); rem = rem.minus(p); }
  }
  const m2 = (x) => x.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const demand = loadKw.times(t.demandPerKw), sub = energy.plus(demand).plus(t.meterRent), v = sub.times(t.vat).div(100);
  return { units, energy: m2(energy), demand: m2(demand), meterRent: m2(D(t.meterRent)), vat: m2(v), total: m2(sub.plus(v)), breakdown: br.map(([a, b, c]) => [a, b, m2(c)]) };
}
export function consumption(apps, days = 30) {
  if (!apps.every((a) => a.watt >= 0 && a.hours >= 0 && a.hours <= 24 && a.qty >= 0)) throw new Error('Check appliance values (hours 0–24)');
  const daily = apps.reduce((s, a) => s + a.watt * a.hours * a.qty, 0) / 1000;
  return [daily, daily * days];
}
export function solar(dailyWh, peakW, sun = 4.5, panelW = 300, battV = 12, autonomy = 1) {
  if (!(dailyWh >= 0 && sun > 0 && panelW > 0 && battV > 0)) throw new Error('Invalid solar inputs');
  const needW = dailyWh / sun / 0.75;
  return { needW, panels: Math.ceil(needW / panelW), batteryAh: (dailyWh * autonomy) / battV / 0.5, inverterVa: (peakW * 1.25) / 0.8 };
}

// ── Everyday ──
export const BMI_CAT = { UNDER: ['Underweight', 'কম ওজন'], NORMAL: ['Normal', 'স্বাভাবিক'], OVER: ['Overweight', 'অতিরিক্ত ওজন'], OBESE: ['Obese', 'স্থূলতা'] };
export function bmi(kg, cm) {
  if (!(kg >= 1 && kg <= 500)) throw new Error('Enter a weight between 1 and 500 kg');
  if (!(cm >= 30 && cm <= 272)) throw new Error('Enter a height between 30 and 272 cm');
  const m = cm / 100, b = kg / (m * m);
  return { bmi: b, who: b < 18.5 ? 'UNDER' : b < 25 ? 'NORMAL' : b < 30 ? 'OVER' : 'OBESE', asian: b < 18.5 ? 'UNDER' : b < 23 ? 'NORMAL' : b < 27.5 ? 'OVER' : 'OBESE', min: 18.5 * m * m, max: 24.9 * m * m };
}
export function fuelCost(km, kmpl, price, round = false) {
  if (!(km >= 0 && kmpl > 0 && price >= 0)) throw new Error('Mileage must be positive');
  const l = (round ? km * 2 : km) / kmpl; return [l, l * price];
}
export function speedDistanceTime(d, s, h) {
  if (d == null && s != null && h != null) return [s * h, s, h];
  if (s == null && d != null && h != null) { if (!(h > 0)) throw new Error('Time must be positive'); return [d, d / h, h]; }
  if (h == null && d != null && s != null) { if (!(s > 0)) throw new Error('Speed must be positive'); return [d, s, d / s]; }
  throw new Error('Enter exactly two of distance, speed and time');
}
export const DATA_RATES = { browsing: 60, social: 150, music: 70, video_sd: 700, video_hd: 1500, video_call: 800, audio_call: 40 };
export function randomNumbers(min, max, count, unique) {
  if (min > max) throw new Error('Minimum must not exceed maximum');
  if (!(count >= 1 && count <= 1000)) throw new Error('Count must be 1–1000');
  const range = max - min + 1;
  if (unique && range < count) throw new Error('Range is too small for unique numbers');
  const out = []; const seen = new Set(); const buf = new Uint32Array(1);
  while (out.length < count) {
    crypto.getRandomValues(buf); const v = min + Math.min(Math.floor((buf[0] / 4294967296) * range), range - 1);
    if (unique) { if (seen.has(v)) continue; seen.add(v); }
    out.push(v);
  }
  return out;
}
export function gcdInt(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; }
