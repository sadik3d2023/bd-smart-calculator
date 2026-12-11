// Business and construction calculators (port of BusinessConstructionTools.kt).
import { D, Decimal, InputError, L, num, text, choice, sw, group, opt, TK, FT, INCH, PCT } from './dsl.js';
import { tool } from './mathLand.js';
import * as B from '../engine/money.js';
import * as K from '../engine/life.js';

const SQFT = L('sq ft', 'বর্গফুট');
const CONSTRUCTION_NOTE = L(
  'Estimates use common Bangladesh site practice (standard brick 9.5"×4.5"×2.75", 50 kg cement bag ≈ 1.25 cft, dry volume factor 1.54 for concrete and 1.33 for mortar). Actual quantities vary; confirm with your engineer.',
  'হিসাবগুলো বাংলাদেশে প্রচলিত নিয়মে (প্রমিত ইট ৯.৫"×৪.৫"×২.৭৫", ৫০ কেজি সিমেন্ট ব্যাগ ≈ ১.২৫ ঘনফুট, ঢালাইয়ে শুষ্ক আয়তন গুণক ১.৫৪ ও মশলায় ১.৩৩)। প্রকৃত পরিমাণ ভিন্ন হতে পারে; প্রকৌশলীর সাথে মিলিয়ে নিন।');
const MIX_OPTIONS = [opt('1:1.5:3', '1 : 1.5 : 3', '১ : ১.৫ : ৩'), opt('1:2:4', '1 : 2 : 4', '১ : ২ : ৪'), opt('1:3:6', '1 : 3 : 6', '১ : ৩ : ৬')];
const MORTAR = [opt('4', '1 : 4', '১ : ৪'), opt('5', '1 : 5', '১ : ৫'), opt('6', '1 : 6', '১ : ৬')];
const mix = (s) => s.split(':').map(Number);
const bd = (x) => D(x).toSignificantDigits(15);

function concreteRows(c, o, r, steel = true) {
  const f = c.fmt;
  o.row(L('Wet concrete volume', 'ভেজা ঢালাইয়ের আয়তন'), f.num(r.wet) + ' cft · ' + f.num(r.m3, 3) + ' m³', bd(r.wet));
  o.row(L('Dry volume (×1.54)', 'শুষ্ক আয়তন (×১.৫৪)'), f.num(r.dry) + ' cft', bd(r.dry));
  o.row(L('Cement', 'সিমেন্ট'), f.num(r.cementBags, 1) + ' ' + c.t(L('bags (50 kg)', 'ব্যাগ (৫০ কেজি)')), bd(r.cementBags), true);
  o.row(L('Sand', 'বালু'), f.num(r.sand) + ' cft', bd(r.sand));
  o.row(L('Stone / brick chips', 'পাথর / খোয়া'), f.num(r.aggregate) + ' cft', bd(r.aggregate));
  if (steel && r.steelKg > 0) o.row(L('Steel rod (approx.)', 'রড (আনুমানিক)'), f.num(r.steelKg, 1) + ' kg', bd(r.steelKg));
}
const sumRows = (rows, k) => rows.reduce((a, r) => a.plus(r.num(k)), D(0));

export const businessConstructionTools = () => [
  tool('shop', 'business', L('Shop Management', 'দোকান ব্যবস্থাপনা'), L('Stock, sales memo & print, purchases, suppliers, customers, expenses, profit', 'স্টক, বিক্রি-মেমো ও প্রিন্ট, মাল কেনা, কোম্পানি, কাস্টমার, খরচ, লাভ'), '🏬', null, null, 'shop dokan store pos memo bill invoice print stock inventory product supplier dealer company customer sale purchase becha kena maal'),
  tool('margin_markup', 'business', L('Margin & Markup', 'মার্জিন ও মার্কআপ'), L('Price from cost, margin or markup', 'খরচ থেকে দাম, মার্জিন বা মার্কআপ'), '🏷️', [
    choice('mode', 'Find', 'বের করুন', [opt('both', 'Margin & markup from cost and price', 'খরচ ও দাম থেকে মার্জিন/মার্কআপ'), opt('pmk', 'Price from markup %', 'মার্কআপ % থেকে দাম'), opt('pmg', 'Price from margin %', 'মার্জিন % থেকে দাম')]),
    num('cost', 'Cost', 'খরচ', '', { unit: TK }), num('price', 'Selling price', 'বিক্রয়মূল্য', '', { unit: TK, when: ['mode', ['both']] }),
    num('pct', 'Percentage', 'শতাংশ', '', { unit: PCT, when: ['mode', ['pmk', 'pmg']] }),
  ], (c, i, o) => {
    const f = c.fmt, cost = i.num('cost');
    try {
      const m = i.choice('mode');
      if (m === 'both') {
        const p = i.num('price');
        o.row(L('Profit per unit', 'প্রতি এককে লাভ'), f.money(p.minus(cost)), p.minus(cost));
        o.row(L('Margin (of price)', 'মার্জিন (দামের উপর)'), f.pct(B.marginPercent(cost, p)), null, true);
        o.row(L('Markup (on cost)', 'মার্কআপ (খরচের উপর)'), f.pct(B.markupPercent(cost, p)), null, true);
      } else {
        const p = m === 'pmk' ? B.priceFromMarkup(cost, i.num('pct')) : B.priceFromMargin(cost, i.num('pct'));
        o.row(L('Selling price', 'বিক্রয়মূল্য'), f.money(p), p, true);
      }
    } catch (e) { if (e instanceof InputError) throw e; throw new InputError(e.message, 'মান সঠিক নয় (দাম/খরচ শূন্য বা মার্জিন ১০০% এর বেশি)'); }
    o.note('Margin = profit ÷ price. Markup = profit ÷ cost.', 'মার্জিন = লাভ ÷ বিক্রয়মূল্য। মার্কআপ = লাভ ÷ খরচ।');
  }, 'margin markup'),

  tool('gross_net', 'business', L('Gross & Net Profit', 'মোট ও নিট লাভ'), L('Purchase, sales and expenses', 'ক্রয়, বিক্রয় ও খরচ'), '📊', [
    num('sales', 'Sales revenue', 'বিক্রয় আয়', '', { unit: TK }), num('purchase', 'Cost of goods sold (purchase)', 'বিক্রীত পণ্যের ক্রয়মূল্য', '', { unit: TK }),
    group('exp', 'Operating expenses', 'পরিচালন খরচ', 'Expense', 'খরচ', [text('name', 'Item', 'খাত'), num('amt', 'Amount', 'পরিমাণ', '', { unit: TK })], 2, 0),
  ], (c, i, o) => {
    const f = c.fmt, p = B.profit(i.num('sales'), i.num('purchase'), sumRows(i.rows('exp'), 'amt'));
    o.row(L('Gross profit', 'মোট লাভ'), f.money(p.grossProfit), p.grossProfit);
    if (p.grossMargin) o.row(L('Gross margin', 'মোট মার্জিন'), f.pct(p.grossMargin));
    o.row(L('Total expenses', 'মোট খরচ'), f.money(p.expenses), p.expenses);
    const pos = p.netProfit.gte(0);
    o.row(pos ? L('Net profit', 'নিট লাভ') : L('Net loss', 'নিট ক্ষতি'), f.money(p.netProfit.abs()), p.netProfit, true);
    if (p.netMargin) o.row(L('Net margin', 'নিট মার্জিন'), f.pct(p.netMargin));
  }, 'gross net profit income statement'),

  tool('wholesale_retail', 'business', L('Wholesale & Retail Price', 'পাইকারি ও খুচরা দাম'), L('Price chain with markups and discount', 'মার্কআপ ও ছাড়সহ দামের ধাপ'), '🏪', [
    num('cost', 'Factory / purchase cost', 'কারখানা / ক্রয়মূল্য', '', { unit: TK }), num('wm', 'Wholesale markup', 'পাইকারি মার্কআপ', '10', { unit: PCT }),
    num('rm', 'Retail markup', 'খুচরা মার্কআপ', '20', { unit: PCT }), num('disc', 'Retail discount', 'খুচরা ছাড়', '0', { unit: PCT }),
    num('qty', 'Pieces per carton (optional)', 'কার্টনে পিস (ঐচ্ছিক)', '', { optional: true, int: true }),
  ], (c, i, o) => {
    const f = c.fmt, [w, r] = B.wholesaleRetail(i.num('cost'), i.num('wm'), i.num('rm'));
    const after = r.minus(r.times(i.num('disc')).div(100));
    o.row(L('Wholesale price', 'পাইকারি দাম'), f.money(w), w); o.row(L('Retail price (MRP)', 'খুচরা দাম'), f.money(r), r, true);
    if (i.num('disc').gt(0)) o.row(L('Price after discount', 'ছাড়ের পর দাম'), f.money(after), after);
    const q = i.numOrNull('qty');
    if (q && q.gt(0)) { o.row(L('Wholesale per carton', 'কার্টন প্রতি পাইকারি'), f.money(w.times(q)), w.times(q)); o.row(L('Retail per carton', 'কার্টন প্রতি খুচরা'), f.money(r.times(q)), r.times(q)); }
  }, 'wholesale retail mrp'),

  tool('partnership', 'business', L('Partnership Profit Sharing', 'অংশীদারি লাভ বণ্টন'), L('By capital and time', 'মূলধন ও সময় অনুযায়ী'), '🤝', [
    num('profit', 'Profit (or loss) to share', 'বণ্টনযোগ্য লাভ (বা ক্ষতি)', '', { unit: TK, neg: true }),
    group('partners', 'Partners', 'অংশীদারগণ', 'Partner', 'অংশীদার', [text('name', 'Name', 'নাম'), num('cap', 'Capital', 'মূলধন', '', { unit: TK }), num('months', 'Months invested', 'বিনিয়োগের মাস', '12')], 2),
  ], (c, i, o) => {
    const f = c.fmt, ps = i.rows('partners').map((r, k) => ({ name: r.str('name') || String(k + 1), capital: r.num('cap'), months: r.num('months') }));
    let res; try { res = B.partnership(i.num('profit'), ps); } catch (e) { throw new InputError(e.message, 'মোট মূলধন শূন্যের বেশি হতে হবে'); }
    o.table(L('Share of profit', 'লাভের অংশ'), [L('Partner', 'অংশীদার'), L('Capital × months', 'মূলধন × মাস'), L('Share', 'অংশ')],
      ps.map((p, k) => [p.name, f.num(p.capital.times(p.months), 0), f.money(res[k][1])]), ps.map((p, k) => [null, p.capital.times(p.months).toFixed(), res[k][1].toFixed()]));
    res.forEach(([n, v]) => o.row(L(n, n), f.money(v), v));
  }, 'partner share'),

  tool('inventory', 'business', L('Inventory Valuation', 'মজুদ মূল্যায়ন'), L('FIFO or weighted average', 'FIFO বা ভারিত গড়'), '📦', [
    choice('method', 'Method', 'পদ্ধতি', [opt('fifo', 'FIFO (first in, first out)', 'FIFO (আগে আসা আগে যায়)'), opt('avg', 'Weighted average', 'ভারিত গড়')]),
    group('lots', 'Purchases (oldest first)', 'ক্রয় (পুরনোটি আগে)', 'Purchase', 'ক্রয়', [num('q', 'Quantity', 'পরিমাণ'), num('c', 'Unit cost', 'একক মূল্য', '', { unit: TK })], 2),
    num('sold', 'Quantity sold', 'বিক্রীত পরিমাণ', '0'),
  ], (c, i, o) => {
    const f = c.fmt, lots = i.rows('lots').map((r) => ({ qty: r.num('q'), unitCost: r.num('c') }));
    let q, v; try { [q, v] = B.inventoryValue(lots, i.num('sold'), i.choice('method')); } catch { throw new InputError('Sold quantity is more than stock', 'বিক্রীত পরিমাণ মজুদের চেয়ে বেশি'); }
    const total = lots.reduce((a, l) => a.plus(l.qty.times(l.unitCost)), D(0));
    o.row(L('Closing stock quantity', 'সমাপনী মজুদ'), f.num(q), q); o.row(L('Closing stock value', 'সমাপনী মজুদের মূল্য'), f.money(v), v, true);
    o.row(L('Cost of goods sold', 'বিক্রীত পণ্যের ব্যয়'), f.money(total.minus(v)), total.minus(v));
  }, 'stock inventory fifo'),

  tool('daily_sales', 'business', L('Daily & Monthly Sales', 'দৈনিক ও মাসিক বিক্রয়'), L('Totals, average and monthly projection', 'মোট, গড় ও মাসিক প্রক্ষেপণ'), '🧮', [
    group('days', 'Daily sales', 'দৈনিক বিক্রয়', 'Day', 'দিন', [num('amt', 'Sales', 'বিক্রয়', '', { unit: TK }), num('exp', 'Expense', 'খরচ', '0', { unit: TK })], 3),
  ], (c, i, o) => {
    const f = c.fmt, rows = i.rows('days');
    if (!rows.length) throw new InputError('Enter at least one day', 'অন্তত একদিনের হিসাব দিন');
    const [total, avg, month] = B.salesSummary(rows.map((r) => r.num('amt'))), te = sumRows(rows, 'exp');
    o.row(L('Total sales', 'মোট বিক্রয়'), f.money(total), total, true); o.row(L('Total expenses', 'মোট খরচ'), f.money(te), te);
    o.row(L('Net cash', 'নিট নগদ'), f.money(total.minus(te)), total.minus(te)); o.row(L('Average per day', 'দৈনিক গড়'), f.money(avg), avg);
    o.row(L('Projected 30-day sales', '৩০ দিনের প্রক্ষেপিত বিক্রয়'), f.money(month), month);
  }, 'sales cash daily monthly'),

  tool('receivable_payable', 'business', L('Receivable & Payable', 'পাওনা ও দেনা'), L('Who owes you and whom you owe', 'কে আপনার কাছে পায়, আপনি কাকে দেবেন'), '📒', [
    group('rec', 'Receivables (customers owe you)', 'পাওনা (গ্রাহক দেবেন)', 'Customer', 'গ্রাহক', [text('name', 'Name', 'নাম'), num('amt', 'Amount', 'পরিমাণ', '', { unit: TK })], 1, 0),
    group('pay', 'Payables (you owe)', 'দেনা (আপনি দেবেন)', 'Supplier', 'সরবরাহকারী', [text('name', 'Name', 'নাম'), num('amt', 'Amount', 'পরিমাণ', '', { unit: TK })], 1, 0),
  ], (c, i, o) => {
    const f = c.fmt, rec = B.money(sumRows(i.rows('rec'), 'amt')), pay = B.money(sumRows(i.rows('pay'), 'amt')), net = rec.minus(pay);
    o.row(L('Total receivable', 'মোট পাওনা'), f.money(rec), rec); o.row(L('Total payable', 'মোট দেনা'), f.money(pay), pay);
    o.row(net.gte(0) ? L('Net receivable', 'নিট পাওনা') : L('Net payable', 'নিট দেনা'), f.money(net.abs()), net, true);
  }, 'baki due khata'),

  tool('break_even', 'business', L('Break-even Analysis', 'ব্রেক-ইভেন বিশ্লেষণ'), L('Units and sales needed to cover costs', 'খরচ উঠাতে কত বিক্রি লাগবে'), '⚖️', [
    num('fixed', 'Fixed costs (rent, salary…)', 'স্থির খরচ (ভাড়া, বেতন…)', '', { unit: TK }), num('price', 'Selling price per unit', 'প্রতি এককের বিক্রয়মূল্য', '', { unit: TK }),
    num('var', 'Variable cost per unit', 'প্রতি এককের পরিবর্তনশীল খরচ', '', { unit: TK }), num('target', 'Target profit (optional)', 'লক্ষ্য লাভ (ঐচ্ছিক)', '', { optional: true, unit: TK }),
  ], (c, i, o) => {
    const f = c.fmt;
    let be; try { be = B.breakEven(i.num('fixed'), i.num('price'), i.num('var')); } catch (e) { throw new InputError('Selling price must be higher than variable cost', 'বিক্রয়মূল্য পরিবর্তনশীল খরচের চেয়ে বেশি হতে হবে'); }
    o.row(L('Break-even units', 'ব্রেক-ইভেন একক'), f.num(be.units, 0), be.units, true); o.row(L('Break-even sales', 'ব্রেক-ইভেন বিক্রয়'), f.money(be.revenue), be.revenue);
    o.row(L('Contribution per unit', 'প্রতি এককে অবদান'), f.money(be.contribution), be.contribution);
    const t = i.numOrNull('target');
    if (t) { const u = i.num('fixed').plus(t).div(be.contribution).toDecimalPlaces(0, Decimal.ROUND_CEIL); o.row(L('Units for target profit', 'লক্ষ্য লাভের জন্য একক'), f.num(u, 0), u); }
  }, 'break even'),

  // ── Construction ──
  tool('brick', 'construction', L('Brick Wall Estimate', 'ইটের দেয়াল হিসাব'), L('Bricks, cement and sand', 'ইট, সিমেন্ট ও বালু'), '🧱', [
    num('l', 'Wall length', 'দেয়ালের দৈর্ঘ্য', '', { unit: FT }), num('h', 'Wall height', 'দেয়ালের উচ্চতা', '', { unit: FT }),
    choice('t', 'Wall thickness', 'দেয়ালের পুরুত্ব', [opt('5', '5 inch (half brick)', '৫ ইঞ্চি (হাফ ইট)'), opt('10', '10 inch (one brick)', '১০ ইঞ্চি (এক ইট)'), opt('15', '15 inch', '১৫ ইঞ্চি')]),
    num('open', 'Doors & windows area', 'দরজা-জানালার ক্ষেত্রফল', '0', { unit: SQFT }), choice('mix', 'Mortar ratio (cement : sand)', 'মশলার অনুপাত (সিমেন্ট : বালু)', MORTAR, '6'),
    num('waste', 'Wastage', 'অপচয়', '5', { unit: PCT }), num('rate', 'Brick price per 1000 (optional)', 'প্রতি হাজার ইটের দাম (ঐচ্ছিক)', '', { optional: true, unit: TK }),
  ], (c, i, o) => {
    const f = c.fmt;
    let b; try { b = K.brickWork(i.dbl('l'), i.dbl('h'), Number(i.choice('t')), 1, Number(i.choice('mix')), i.dbl('waste'), i.dbl('open')); } catch { throw new InputError('Length and height must be above zero', 'দৈর্ঘ্য ও উচ্চতা শূন্যের বেশি দিন'); }
    o.row(L('Wall volume', 'দেয়ালের আয়তন'), f.num(b.vol) + ' cft', bd(b.vol));
    o.row(L('Bricks needed', 'প্রয়োজনীয় ইট'), f.int(b.bricks), b.bricks, true);
    o.row(L('Cement', 'সিমেন্ট'), f.num(b.cementBags, 1) + ' ' + c.t(L('bags', 'ব্যাগ')), bd(b.cementBags));
    o.row(L('Sand', 'বালু'), f.num(b.sand) + ' cft', bd(b.sand));
    const r = i.numOrNull('rate'); if (r) { const cost = r.times(b.bricks).div(1000); o.row(L('Brick cost', 'ইটের খরচ'), f.money(cost), cost); }
    o.step('Bricks per cft with mortar = 1728 ÷ (10×5×3) = 11.52', 'মশলাসহ প্রতি ঘনফুটে ইট = ১৭২৮ ÷ (১০×৫×৩) = ১১.৫২');
    o.note(CONSTRUCTION_NOTE);
  }, 'brick eet wall'),

  tool('concrete', 'construction', L('Concrete / Cement-Sand-Stone', 'ঢালাই / সিমেন্ট-বালু-পাথর'), L('Materials for any concrete volume', 'যেকোনো ঢালাইয়ের মালামাল'), '🏗️', [
    num('l', 'Length', 'দৈর্ঘ্য', '', { unit: FT }), num('w', 'Width', 'প্রস্থ', '', { unit: FT }), num('d', 'Depth / thickness', 'গভীরতা / পুরুত্ব', '', { unit: INCH }),
    choice('mix', 'Mix ratio', 'মিশ্রণের অনুপাত', MIX_OPTIONS, '1:2:4'), num('waste', 'Wastage', 'অপচয়', '2', { unit: PCT }),
  ], (c, i, o) => {
    const [a, s, g] = mix(i.choice('mix'));
    concreteRows(c, o, K.concrete(i.dbl('l') * i.dbl('w') * i.dbl('d') / 12, a, s, g, 0, i.dbl('waste')), false);
    o.note(CONSTRUCTION_NOTE);
  }, 'concrete cement sand stone dhalai'),

  tool('slab', 'construction', L('Roof Slab', 'ছাদ ঢালাই'), L('Concrete and rod for a slab', 'ছাদের ঢালাই ও রড'), '🏠', [
    num('l', 'Length', 'দৈর্ঘ্য', '', { unit: FT }), num('w', 'Width', 'প্রস্থ', '', { unit: FT }), num('t', 'Thickness', 'পুরুত্ব', '5', { unit: INCH }),
    choice('mix', 'Mix ratio', 'মিশ্রণের অনুপাত', MIX_OPTIONS, '1:2:4'), num('steel', 'Steel (% of volume)', 'রড (আয়তনের %)', '1', { unit: PCT }),
  ], (c, i, o) => {
    const [a, s, g] = mix(i.choice('mix'));
    o.row(L('Slab area', 'ছাদের ক্ষেত্রফল'), c.fmt.num(i.dbl('l') * i.dbl('w')) + ' sq ft');
    concreteRows(c, o, K.concrete(i.dbl('l') * i.dbl('w') * i.dbl('t') / 12, a, s, g, i.dbl('steel'), 2));
    o.note('Typical steel: slab 0.7–1%, beam 1.5–2%, column 2–3% of concrete volume. Use your structural drawing when available.', 'সাধারণত রড: ছাদ ০.৭–১%, বিম ১.৫–২%, কলাম ২–৩%। নকশা থাকলে নকশা অনুযায়ী হিসাব করুন।');
    o.note(CONSTRUCTION_NOTE);
  }, 'slab roof chad'),

  tool('column', 'construction', L('Column', 'কলাম'), L('Concrete and rod for columns', 'কলামের ঢালাই ও রড'), '🏛️', [
    num('n', 'Number of columns', 'কলামের সংখ্যা', '1', { int: true }), num('w', 'Width', 'প্রস্থ', '10', { unit: INCH }), num('d', 'Depth', 'গভীরতা', '12', { unit: INCH }),
    num('h', 'Height', 'উচ্চতা', '10', { unit: FT }), choice('mix', 'Mix ratio', 'মিশ্রণের অনুপাত', MIX_OPTIONS, '1:1.5:3'), num('steel', 'Steel (% of volume)', 'রড (আয়তনের %)', '2.5', { unit: PCT }),
  ], (c, i, o) => {
    const [a, s, g] = mix(i.choice('mix'));
    concreteRows(c, o, K.concrete(i.int('n') * (i.dbl('w') / 12) * (i.dbl('d') / 12) * i.dbl('h'), a, s, g, i.dbl('steel'), 2));
    o.note(CONSTRUCTION_NOTE);
  }, 'column'),

  tool('beam', 'construction', L('Beam', 'বিম'), L('Concrete and rod for beams', 'বিমের ঢালাই ও রড'), '➖', [
    num('l', 'Total beam length', 'মোট বিমের দৈর্ঘ্য', '', { unit: FT }), num('w', 'Width', 'প্রস্থ', '10', { unit: INCH }), num('d', 'Depth', 'গভীরতা', '15', { unit: INCH }),
    choice('mix', 'Mix ratio', 'মিশ্রণের অনুপাত', MIX_OPTIONS, '1:1.5:3'), num('steel', 'Steel (% of volume)', 'রড (আয়তনের %)', '2', { unit: PCT }),
  ], (c, i, o) => {
    const [a, s, g] = mix(i.choice('mix'));
    concreteRows(c, o, K.concrete(i.dbl('l') * (i.dbl('w') / 12) * (i.dbl('d') / 12), a, s, g, i.dbl('steel'), 2));
    o.note(CONSTRUCTION_NOTE);
  }, 'beam'),

  tool('rod', 'construction', L('Rod (Steel Bar) Weight', 'রডের ওজন'), L('Weight by diameter, length and count', 'ব্যাস, দৈর্ঘ্য ও সংখ্যা অনুযায়ী ওজন'), '📏', [
    choice('dia', 'Bar diameter', 'রডের ব্যাস', [8, 10, 12, 16, 20, 22, 25, 32].map((d) => opt(String(d), `${d} mm`, `${d} মিমি`)), '12'),
    num('len', 'Length of each bar', 'প্রতিটির দৈর্ঘ্য', '40', { unit: FT }), num('n', 'Number of bars', 'রডের সংখ্যা', '1', { int: true }),
    num('price', 'Price per kg (optional)', 'প্রতি কেজির দাম (ঐচ্ছিক)', '', { optional: true, unit: TK }),
  ], (c, i, o) => {
    const f = c.fmt, d = Number(i.choice('dia')), w = K.rodWeight(d, i.dbl('len'), i.int('n'));
    o.row(L('Weight per metre', 'প্রতি মিটারে ওজন'), f.num(K.rodKgPerMeter(d), 3) + ' kg');
    o.row(L('Weight per foot', 'প্রতি ফুটে ওজন'), f.num(K.rodKgPerMeter(d) * 0.3048, 3) + ' kg');
    o.row(L('Total weight', 'মোট ওজন'), f.num(w, 2) + ' kg (' + f.num(w / 1000, 3) + ' ' + c.t(L('ton', 'টন')) + ')', bd(w), true);
    const p = i.numOrNull('price'); if (p) { const cost = p.times(bd(w)); o.row(L('Cost', 'খরচ'), f.money(cost), cost); }
    o.step('Weight (kg/m) = d² ÷ 162, d in mm', 'ওজন (কেজি/মিটার) = d² ÷ ১৬২, d মিমি-তে');
  }, 'rod steel bar weight'),

  tool('wall_paint', 'construction', L('Wall Area & Paint', 'দেয়ালের ক্ষেত্রফল ও রং'), L('Room walls, ceiling and paint litres', 'ঘরের দেয়াল, ছাদ ও রঙের লিটার'), '🎨', [
    num('l', 'Room length', 'ঘরের দৈর্ঘ্য', '', { unit: FT }), num('w', 'Room width', 'ঘরের প্রস্থ', '', { unit: FT }), num('h', 'Wall height', 'দেয়ালের উচ্চতা', '10', { unit: FT }),
    num('open', 'Doors & windows area', 'দরজা-জানালার ক্ষেত্রফল', '0', { unit: SQFT }), sw('ceiling', 'Include ceiling', 'ছাদও রং হবে', true),
    num('coats', 'Coats', 'কোট', '2', { int: true }), num('cov', 'Coverage per litre per coat', 'প্রতি লিটারে প্রতি কোটে', '100', { unit: SQFT }),
    num('price', 'Price per litre (optional)', 'প্রতি লিটারের দাম (ঐচ্ছিক)', '', { optional: true, unit: TK }),
  ], (c, i, o) => {
    const f = c.fmt; let area = K.roomWallArea(i.dbl('l'), i.dbl('w'), i.dbl('h'), i.dbl('open'));
    o.row(L('Wall area', 'দেয়ালের ক্ষেত্রফল'), f.num(area) + ' sq ft', bd(area));
    if (i.bool('ceiling')) { area += i.dbl('l') * i.dbl('w'); o.row(L('Total paint area', 'মোট রঙের ক্ষেত্রফল'), f.num(area) + ' sq ft', bd(area)); }
    let lit; try { lit = K.paintLitres(area, i.int('coats'), i.dbl('cov')); } catch { throw new InputError('Coats and coverage must be above zero', 'কোট ও কভারেজ শূন্যের বেশি দিন'); }
    o.row(L('Paint needed', 'প্রয়োজনীয় রং'), f.num(lit, 1) + ' L', bd(lit), true);
    const p = i.numOrNull('price'); if (p) { const cost = p.times(bd(lit)); o.row(L('Paint cost', 'রঙের খরচ'), f.money(cost), cost); }
    o.note('Coverage differs by brand and surface; check the paint can.', 'ব্র্যান্ড ও দেয়ালভেদে কভারেজ ভিন্ন; রঙের কৌটায় দেখে নিন।');
  }, 'paint rong wall'),

  tool('tiles', 'construction', L('Tiles & Floor', 'টাইলস ও মেঝে'), L('Floor area, tiles count and cost', 'মেঝের ক্ষেত্রফল, টাইলস ও খরচ'), '🔲', [
    num('l', 'Floor length', 'মেঝের দৈর্ঘ্য', '', { unit: FT }), num('w', 'Floor width', 'মেঝের প্রস্থ', '', { unit: FT }),
    choice('size', 'Tile size', 'টাইলসের মাপ', [opt('12x12', '12" × 12"', '১২" × ১২"'), opt('16x16', '16" × 16"', '১৬" × ১৬"'), opt('24x24', '24" × 24"', '২৪" × ২৪"'), opt('12x24', '12" × 24"', '১২" × ২৪"'), opt('8x12', '8" × 12"', '৮" × ১২"')], '24x24'),
    num('waste', 'Wastage', 'অপচয়', '7', { unit: PCT }), num('box', 'Tiles per box (optional)', 'বাক্সে টাইলস (ঐচ্ছিক)', '', { optional: true, int: true }),
    num('price', 'Price per sq ft (optional)', 'প্রতি বর্গফুটের দাম (ঐচ্ছিক)', '', { optional: true, unit: TK }),
  ], (c, i, o) => {
    const f = c.fmt, [tl, tw] = i.choice('size').split('x').map(Number), area = i.dbl('l') * i.dbl('w'), n = K.tiles(area, tl, tw, i.dbl('waste'));
    o.row(L('Floor area', 'মেঝের ক্ষেত্রফল'), f.num(area) + ' sq ft · ' + f.num(area * 0.09290304) + ' m²', bd(area));
    o.row(L('Tiles needed', 'প্রয়োজনীয় টাইলস'), f.int(n), n, true);
    const b = i.numOrNull('box'); if (b && b.gt(0)) { const boxes = D(n).div(b).toDecimalPlaces(0, Decimal.ROUND_CEIL); o.row(L('Boxes', 'বাক্স'), f.num(boxes, 0), boxes); }
    const p = i.numOrNull('price'); if (p) { const cost = p.times(bd(area * (1 + i.dbl('waste') / 100))); o.row(L('Tiles cost', 'টাইলসের খরচ'), f.money(cost), cost); }
  }, 'tiles floor'),

  tool('plaster', 'construction', L('Plaster', 'প্লাস্টার'), L('Cement and sand for plastering', 'প্লাস্টারের সিমেন্ট ও বালু'), '🧰', [
    num('area', 'Plaster area', 'প্লাস্টারের ক্ষেত্রফল', '', { unit: SQFT }), choice('t', 'Thickness', 'পুরুত্ব', [opt('0.5', '½ inch', '½ ইঞ্চি'), opt('0.75', '¾ inch', '¾ ইঞ্চি')], '0.5'),
    choice('mix', 'Ratio (cement : sand)', 'অনুপাত (সিমেন্ট : বালু)', MORTAR, '4'), num('waste', 'Wastage', 'অপচয়', '5', { unit: PCT }),
  ], (c, i, o) => {
    const f = c.fmt, p = K.plaster(i.dbl('area'), Number(i.choice('t')), 1, Number(i.choice('mix')), i.dbl('waste'));
    o.row(L('Wet mortar', 'ভেজা মশলা'), f.num(p.wet) + ' cft', bd(p.wet)); o.row(L('Dry mortar (×1.33)', 'শুষ্ক মশলা (×১.৩৩)'), f.num(p.dry) + ' cft', bd(p.dry));
    o.row(L('Cement', 'সিমেন্ট'), f.num(p.cementBags, 1) + ' ' + c.t(L('bags', 'ব্যাগ')), bd(p.cementBags), true); o.row(L('Sand', 'বালু'), f.num(p.sand) + ' cft', bd(p.sand));
    o.note(CONSTRUCTION_NOTE);
  }, 'plaster'),

  tool('pipe', 'construction', L('Pipe & Water Tank', 'পাইপ ও পানির ট্যাংক'), L('Pipe volume and tank capacity', 'পাইপের আয়তন ও ট্যাংকের ধারণক্ষমতা'), '🚰', [
    choice('mode', 'Calculate', 'হিসাব', [opt('pipe', 'Pipe water volume', 'পাইপের পানির আয়তন'), opt('tank', 'Rectangular tank capacity', 'আয়তাকার ট্যাংকের ধারণক্ষমতা')]),
    num('dia', 'Inner diameter', 'ভেতরের ব্যাস', '1', { unit: INCH, when: ['mode', ['pipe']] }), num('len', 'Pipe length', 'পাইপের দৈর্ঘ্য', '100', { unit: FT, when: ['mode', ['pipe']] }),
    num('tl', 'Tank length', 'ট্যাংকের দৈর্ঘ্য', '', { unit: FT, when: ['mode', ['tank']] }), num('tw', 'Tank width', 'ট্যাংকের প্রস্থ', '', { unit: FT, when: ['mode', ['tank']] }),
    num('th', 'Water depth', 'পানির গভীরতা', '', { unit: FT, when: ['mode', ['tank']] }),
  ], (c, i, o) => {
    const f = c.fmt, lit = i.choice('mode') === 'pipe' ? K.pipeLitres(i.dbl('dia'), i.dbl('len')) : i.dbl('tl') * i.dbl('tw') * i.dbl('th') * 28.3168;
    o.row(L('Capacity', 'ধারণক্ষমতা'), f.num(lit, 1) + ' L', bd(lit), true);
    o.row(L('In gallons (US)', 'গ্যালনে'), f.num(lit / 3.785411784, 1), bd(lit / 3.785411784));
    o.row(L('In cubic feet', 'ঘনফুটে'), f.num(lit / 28.3168, 2), bd(lit / 28.3168));
  }, 'pipe tank water'),

  tool('roofing', 'construction', L('Roofing Sheets (Tin)', 'টিনের চাল'), L('Number of CI sheets for a roof', 'চালের জন্য টিনের সংখ্যা'), '🛖', [
    num('l', 'Roof length (along ridge)', 'চালের দৈর্ঘ্য', '', { unit: FT }), num('w', 'Roof slope width (one side)', 'এক পাশের ঢালের প্রস্থ', '', { unit: FT }),
    sw('both', 'Two sides (do-chala)', 'দুই পাশ (দোচালা)', true),
    choice('sl', 'Sheet length', 'টিনের দৈর্ঘ্য', [6, 7, 8, 9, 10, 12].map((n) => opt(String(n), `${n} ft`, `${n} ফুট`)), '8'),
    num('ew', 'Effective sheet width (after overlap)', 'কার্যকর প্রস্থ (ওভারল্যাপ বাদে)', '2.5', { unit: FT }), num('waste', 'Wastage', 'অপচয়', '5', { unit: PCT }),
    num('price', 'Price per sheet (optional)', 'প্রতি টিনের দাম (ঐচ্ছিক)', '', { optional: true, unit: TK }),
  ], (c, i, o) => {
    const f = c.fmt;
    let per; try { per = K.roofSheets(i.dbl('l'), i.dbl('w'), Number(i.choice('sl')), i.dbl('ew'), i.dbl('waste')); } catch { throw new InputError('Sheet width must be above zero', 'টিনের প্রস্থ শূন্যের বেশি দিন'); }
    const both = i.bool('both'), n = both ? per * 2 : per;
    o.row(L('Sheets needed', 'প্রয়োজনীয় টিন'), f.int(n), n, true);
    o.row(L('Roof area', 'চালের ক্ষেত্রফল'), f.num(i.dbl('l') * i.dbl('w') * (both ? 2 : 1)) + ' sq ft');
    const p = i.numOrNull('price'); if (p) { const cost = p.times(n); o.row(L('Sheet cost', 'টিনের খরচ'), f.money(cost), cost); }
    o.note('Assumes 6 inch end overlap between rows.', 'সারির মাঝে ৬ ইঞ্চি ওভারল্যাপ ধরা হয়েছে।');
  }, 'tin roof sheet'),

  tool('construction_budget', 'construction', L('Construction Budget', 'নির্মাণ বাজেট'), L('Items × rate with contingency', 'খাত × দর, অপ্রত্যাশিত খরচসহ'), '📋', [
    group('items', 'Items', 'খাতসমূহ', 'Item', 'খাত', [text('name', 'Item', 'খাত'), num('q', 'Quantity', 'পরিমাণ'), num('r', 'Rate', 'দর', '', { unit: TK })], 3),
    num('cont', 'Contingency', 'অপ্রত্যাশিত খরচ', '5', { unit: PCT }),
  ], (c, i, o) => {
    const f = c.fmt, items = i.rows('items').map((r, k) => ({ name: r.str('name') || String(k + 1), q: r.num('q'), r: r.num('r') }));
    const sub = items.reduce((a, x) => a.plus(x.q.times(x.r)), D(0)), total = sub.times(i.num('cont').div(100).plus(1));
    o.table(L('Budget', 'বাজেট'), [L('Item', 'খাত'), L('Qty', 'পরিমাণ'), L('Rate', 'দর'), L('Amount', 'টাকা')],
      items.map((x) => [x.name, f.num(x.q), f.num(x.r), f.money(x.q.times(x.r))]), items.map((x) => [null, x.q.toFixed(), x.r.toFixed(), x.q.times(x.r).toFixed()]));
    o.row(L('Subtotal', 'উপমোট'), f.money(sub), sub); o.row(L('Total with contingency', 'অপ্রত্যাশিতসহ মোট'), f.money(total), total, true);
  }, 'budget estimate'),
];
