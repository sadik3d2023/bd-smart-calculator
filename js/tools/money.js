// Inheritance and money calculators (port of MoneyTools.kt).
import { D, Decimal, InputError, L, num, text, choice, sw, group, opt, AREA_OPTIONS, TK, PCT, YEARS, unitName, guard } from './dsl.js';
import { tool, distribution } from './mathLand.js';
import * as F from '../engine/faraid.js';
import * as M from '../engine/money.js';
import { takaBangla, takaEnglish } from '../engine/core.js';

export const FARAID_DISCLAIMER = L('This is a calculation aid based on Hanafi rules as applied in Bangladesh (with MFLO 1961 s.4). It is not a legal or religious ruling (fatwa). Confirm with a qualified scholar or lawyer before dividing property.',
  'এটি বাংলাদেশে প্রচলিত হানাফি নিয়ম (মুসলিম পারিবারিক আইন অধ্যাদেশ ১৯৬১ ধারা ৪ সহ) অনুযায়ী একটি হিসাব সহায়িকা। এটি আইনি বা ধর্মীয় চূড়ান্ত সিদ্ধান্ত (ফতোয়া) নয়। সম্পত্তি ভাগের আগে যোগ্য আলেম বা আইনজীবীর সাথে নিশ্চিত হোন।');
const heir = (key, en, bn, max) => num(key, en, bn, '0', { int: true, hint: max ? L(`max ${max}`, `সর্বোচ্চ ${max}`) : undefined });
const split2 = (s) => { const i = s.indexOf(' / '); return i < 0 ? [s, s] : [s.slice(0, i), s.slice(i + 3)]; };
const HEIR_MAP = { husband: 'husband', wives: 'wives', father: 'father', mother: 'mother', gf: 'grandfather', pgm: 'paternalGrandmother', mgm: 'maternalGrandmother', sons: 'sons', daughters: 'daughters', ss: 'sonsSons', sd: 'sonsDaughters', fb: 'fullBrothers', fs: 'fullSisters', pb: 'paternalBrothers', ps: 'paternalSisters', ub: 'uterineBrothers', us: 'uterineSisters', fn: 'fullNephews', pn: 'paternalNephews', fu: 'fullUncles', pu: 'paternalUncles', fc: 'fullCousins', pc: 'paternalCousins' };

export const moneyTools = () => [
  tool('faraid', 'inheritance', L('Islamic Inheritance (Faraiz)', 'ইসলামি উত্তরাধিকার (ফারায়েজ)'), L('Heir-wise shares, money and land', 'ওয়ারিশ অনুযায়ী অংশ, টাকা ও জমি'), '⚖️', [
    num('gross', 'Total estate (money value)', 'মোট সম্পত্তি (টাকার মূল্য)', '0', { unit: TK }), num('funeral', 'Funeral expenses', 'দাফন-কাফনের খরচ', '0', { unit: TK }),
    num('debts', 'Debts (incl. unpaid dower/mohr)', 'ঋণ (অপরিশোধিত মোহরানা সহ)', '0', { unit: TK }), num('bequest', 'Bequest (wasiyyah)', 'অসিয়ত', '0', { unit: TK }),
    num('land', 'Land to divide (optional)', 'ভাগের জমি (ঐচ্ছিক)', '0'), choice('lu', 'Land unit', 'জমির একক', AREA_OPTIONS, 'decimal'),
    heir('husband', 'Husband', 'স্বামী', 1), heir('wives', 'Wives', 'স্ত্রী', 4), heir('father', 'Father', 'পিতা', 1), heir('mother', 'Mother', 'মাতা', 1),
    heir('sons', 'Sons', 'পুত্র'), heir('daughters', 'Daughters', 'কন্যা'),
    heir('gf', 'Paternal grandfather', 'দাদা', 1), heir('pgm', 'Paternal grandmother', 'দাদি', 1), heir('mgm', 'Maternal grandmother', 'নানি', 1),
    heir('ss', "Son's sons", 'পুত্রের পুত্র'), heir('sd', "Son's daughters", 'পুত্রের কন্যা'),
    heir('fb', 'Full brothers', 'আপন ভাই'), heir('fs', 'Full sisters', 'আপন বোন'),
    heir('pb', 'Consanguine brothers (same father)', 'বৈমাত্রেয় ভাই (একই পিতা)'), heir('ps', 'Consanguine sisters', 'বৈমাত্রেয় বোন'),
    heir('ub', 'Uterine brothers (same mother)', 'বৈপিত্রেয় ভাই (একই মাতা)'), heir('us', 'Uterine sisters', 'বৈপিত্রেয় বোন'),
    heir('fn', "Full brother's sons", 'আপন ভাইয়ের পুত্র'), heir('pn', "Consanguine brother's sons", 'বৈমাত্রেয় ভাইয়ের পুত্র'),
    heir('fu', 'Full paternal uncles', 'আপন চাচা'), heir('pu', 'Consanguine paternal uncles', 'বৈমাত্রেয় চাচা'),
    heir('fc', "Full uncle's sons", 'আপন চাচাতো ভাই'), heir('pc', "Consanguine uncle's sons", 'বৈমাত্রেয় চাচাতো ভাই'),
    group('pd', 'Children who died before the deceased (MFLO s.4)', 'মৃত ব্যক্তির আগে মারা যাওয়া সন্তান (ধারা ৪)', 'Predeceased child', 'মৃত সন্তান',
      [choice('g', 'Was a', 'ছিলেন', [opt('son', 'Son', 'পুত্র'), opt('daughter', 'Daughter', 'কন্যা')]), num('s', 'Their sons', 'তার পুত্র', '0', { int: true }), num('d', 'Their daughters', 'তার কন্যা', '0', { int: true })], 0, 0),
  ], (c, i, o) => {
    const f = c.fmt, heirs = {};
    for (const [k, v] of Object.entries(HEIR_MAP)) heirs[v] = i.int(k);
    heirs.predeceasedChildren = i.rows('pd').map((r) => ({ isSon: r.choice('g') === 'son', sons: r.int('s'), daughters: r.int('d') }));
    const errs = F.validate(heirs);
    if (errs.length) throw new InputError(errs.map((e) => split2(e)[0]).join('\n'), errs.map((e) => split2(e)[1]).join('\n'));
    const lu = unitName(i.choice('lu'));
    const est = { gross: i.num('gross'), funeral: i.num('funeral'), debts: i.num('debts'), bequest: i.num('bequest'), land: i.num('land') };
    const r = F.calculate(heirs, est);
    const hasMoney = est.gross.gt(0), hasLand = est.land.gt(0);
    if (hasMoney) {
      o.row(L('Total estate', 'মোট সম্পত্তি'), f.money(est.gross), est.gross);
      o.row(L('Funeral + debts', 'দাফন খরচ + ঋণ'), f.money(est.funeral.plus(est.debts)), est.funeral.plus(est.debts));
      o.row(L('Bequest allowed', 'অনুমোদিত অসিয়ত'), f.money(r.bequestAllowed), r.bequestAllowed);
      o.row(L('Net distributable estate', 'বণ্টনযোগ্য নিট সম্পত্তি'), f.money(r.netEstate), r.netEstate, true);
    }
    const headers = [L('Heir', 'ওয়ারিশ'), L('No.', 'জন'), L('Share (total)', 'মোট অংশ'), L('Each', 'প্রত্যেকে'), L('%', '%')];
    if (hasMoney) headers.push(L('Amount each', 'প্রত্যেকে টাকা'));
    if (hasLand) headers.push(L(`Land each (${lu[0]})`, `প্রত্যেকে জমি (${lu[1]})`));
    const name = (t) => L(...F.HEIR[t]);
    o.table(L('Heir-wise shares', 'ওয়ারিশভিত্তিক অংশ'), headers, r.shares.map((s) => {
      const row = [c.t(name(s.type)), f.int(s.count), f.frac(s.total), f.frac(s.perPerson), f.pct(s.total.toDecimal().times(100), 3)];
      if (hasMoney) row.push(f.money(s.amountPerPerson)); if (hasLand) row.push(f.num(s.landPerPerson, 4)); return row;
    }), r.shares.map((s) => {
      const row = [null, String(s.count), null, null, s.total.toDecimal().times(100).toFixed(8)];
      if (hasMoney) row.push(s.amountPerPerson.toFixed(2)); if (hasLand) row.push(s.landPerPerson.toFixed(4)); return row;
    }));
    r.shares.forEach((s) => {
      let v = f.frac(s.total);
      if (s.count > 1) v += ` (${c.t(L('each', 'প্রত্যেকে'))} ${f.frac(s.perPerson)})`;
      if (hasMoney) v += ' · ' + f.money(s.amountTotal);
      o.row(L(`${F.HEIR[s.type][0]} ×${s.count}`, `${F.HEIR[s.type][1]} ×${f.int(s.count)}`), v, hasMoney ? s.amountTotal : null);
    });
    o.row(L('Common denominator (base)', 'মূল ভাগ সংখ্যা'), f.digits(r.commonDenominator.toString()));
    if (r.awl) o.row(L('Special case', 'বিশেষ অবস্থা'), c.t(L("'Awl (shares reduced proportionally)", 'আউল (অংশ আনুপাতিক হারে কমেছে)')));
    if (r.radd) o.row(L('Special case', 'বিশেষ অবস্থা'), c.t(L('Radd (surplus returned)', 'রদ (উদ্বৃত্ত ফেরত)')));
    if (r.blocked.length) o.table(L('Excluded heirs (mahjub)', 'বঞ্চিত ওয়ারিশ (মাহজুব)'), [L('Heir', 'ওয়ারিশ'), L('No.', 'জন'), L('Reason', 'কারণ')], r.blocked.map((b) => [c.t(name(b.type)), f.int(b.count), c.t(L(b.en, b.bn))]));
    r.shares.forEach((s) => o.step(`${F.HEIR[s.type][0]}: ${s.en}`, `${F.HEIR[s.type][1]}: ${s.bn}`));
    r.stepsEn.forEach((e, k) => o.step(e, r.stepsBn[k]));
    r.unsupported.forEach((u) => o.note(...split2(u)));
    o.note('Not supported: distant kindred (dhawil arham), great-grandchildren, missing persons, unborn child, killer or non-Muslim heirs, simultaneous deaths. Consult a scholar for these.',
      'সমর্থিত নয়: যাবিল আরহাম, প্রপৌত্র, নিখোঁজ ব্যক্তি, গর্ভস্থ সন্তান, হত্যাকারী বা অমুসলিম ওয়ারিশ, একসাথে মৃত্যু। এসব ক্ষেত্রে আলেমের পরামর্শ নিন।');
    o.note(...FARAID_DISCLAIMER);
  }, 'faraiz faraid inheritance heir warish mirash', FARAID_DISCLAIMER),

  tool('custom_inheritance', 'inheritance', L('Custom / General Distribution', 'নিজস্ব / সাধারণ বণ্টন'), L('Divide an estate by your own shares', 'নিজের ঠিক করা অংশে সম্পত্তি ভাগ'), '👪', [
    num('area', 'Land', 'জমি', '0'), choice('unit', 'Unit', 'একক', AREA_OPTIONS, 'decimal'),
    num('gross', 'Money / property value', 'টাকা / সম্পত্তির মূল্য', '0', { unit: TK }), num('deduct', 'Deductions (debts, costs)', 'বাদ (ঋণ, খরচ)', '0', { unit: TK }),
    choice('mode', 'Method', 'পদ্ধতি', [opt('equal', 'Equal', 'সমান'), opt('pct', 'Percentage', 'শতাংশ'), opt('frac', 'Fraction', 'ভগ্নাংশ')]),
    group('owners', 'Recipients', 'প্রাপকগণ', 'Recipient', 'প্রাপক', [text('name', 'Name', 'নাম'), text('w', 'Share (% or fraction)', 'অংশ (% বা ভগ্নাংশ)')], 3),
  ], (c, i, o) => {
    const net = Decimal.max(i.num('gross').minus(i.num('deduct')), 0);
    o.row(L('Net value to distribute', 'বণ্টনযোগ্য নিট মূল্য'), c.fmt.money(net), net);
    distribution(c, i, o, net);
    o.note('Custom distribution follows the shares you enter. It is not an Islamic or legal inheritance ruling.', 'নিজস্ব বণ্টন আপনার দেওয়া অংশ অনুযায়ী। এটি ইসলামি বা আইনি উত্তরাধিকারের সিদ্ধান্ত নয়।');
  }, 'custom will gift hiba'),

  tool('amount_words', 'money', L('Amount in Words', 'টাকা কথায়'), L('For cheques and receipts, Bangla & English', 'চেক ও রসিদের জন্য, বাংলা ও ইংরেজি'), '📝', [num('amt', 'Amount', 'টাকার পরিমাণ', '', { unit: TK })], (c, i, o) => {
    const a = i.num('amt');
    if (a.gte('1000000000000')) throw new InputError('Amount is too large', 'টাকার পরিমাণ অনেক বড়');
    o.row(L('Amount', 'পরিমাণ'), c.fmt.money(a), a);
    o.row(L('In Bangla', 'বাংলায়'), takaBangla(a), null, true); o.row(L('In English', 'ইংরেজিতে'), takaEnglish(a), null, true);
  }, 'words cheque taka in words kothay'),

  tool('denomination', 'money', L('Cash Note Counter', 'নোট গণনা'), L('Count notes or break an amount into notes', 'নোট গুনুন বা টাকাকে নোটে ভাঙুন'), '💵', [
    choice('mode', 'Mode', 'ধরন', [opt('count', 'Count notes', 'নোট গণনা'), opt('break', 'Break amount into notes', 'টাকাকে নোটে ভাঙুন')]),
    num('amount', 'Amount', 'টাকার পরিমাণ', '', { unit: TK, int: true, when: ['mode', ['break']] }),
    ...M.DENOMINATIONS.map((d) => num('n' + d, `৳${d} × count`, `৳${d} × সংখ্যা`, '0', { int: true, when: ['mode', ['count']] })),
  ], (c, i, o) => {
    const f = c.fmt;
    if (i.choice('mode') === 'count') {
      const counts = M.DENOMINATIONS.map((d) => [d, i.int('n' + d)]).filter(([, n]) => n > 0);
      const total = counts.reduce((a, [d, n]) => a.plus(D(d).times(n)), D(0));
      o.table(L('Notes', 'নোট'), [L('Note', 'নোট'), L('Count', 'সংখ্যা'), L('Total', 'মোট')], counts.map(([d, n]) => ['৳' + f.int(d), f.int(n), f.money(d * n)]), counts.map(([d, n]) => [String(d), String(n), String(d * n)]));
      o.row(L('Total cash', 'মোট টাকা'), f.money(total), total, true);
      o.row(L('Notes/coins', 'নোট/কয়েন সংখ্যা'), f.int(counts.reduce((a, [, n]) => a + n, 0)));
      o.row(L('In words', 'কথায়'), c.bn ? takaBangla(total) : takaEnglish(total));
    } else {
      const br = M.breakIntoNotes(i.int('amount'));
      o.table(L('Fewest notes', 'সবচেয়ে কম নোট'), [L('Note', 'নোট'), L('Count', 'সংখ্যা')], br.map(([d, n]) => ['৳' + f.int(d), f.int(n)]));
      o.row(L('Total notes/coins', 'মোট নোট/কয়েন'), f.int(br.reduce((a, [, n]) => a + Number(n), 0)), null, true);
    }
  }, 'note count cash denomination'),

  tool('profit_loss', 'money', L('Profit & Loss', 'লাভ-ক্ষতি'), L('Profit or loss and its percentage', 'লাভ বা ক্ষতি ও তার শতাংশ'), '📈', [
    num('cost', 'Cost price', 'ক্রয়মূল্য', '', { unit: TK }), num('sell', 'Selling price', 'বিক্রয়মূল্য', '', { unit: TK }), num('qty', 'Quantity', 'পরিমাণ', '1'),
  ], (c, i, o) => {
    const q = i.num('qty'), [pl, pct] = M.profitLoss(i.num('cost').times(q), i.num('sell').times(q));
    const label = pl.gte(0) ? L('Profit', 'লাভ') : L('Loss', 'ক্ষতি');
    o.row(label, c.fmt.money(pl.abs()), pl, true);
    if (pct) o.row(L(`${label[0]} % (on cost)`, `${label[1]} % (ক্রয়মূল্যের উপর)`), c.fmt.pct(pct.abs()), pct);
    o.step(`(Selling − Cost) × Qty = (${c.fmt.num(i.num('sell'))} − ${c.fmt.num(i.num('cost'))}) × ${c.fmt.num(q)}`, '(বিক্রয় − ক্রয়) × পরিমাণ');
  }, 'profit loss labh khoti'),

  tool('discount', 'money', L('Discount', 'ছাড়'), L('Price after discount, successive discounts', 'ছাড়ের পর দাম, একাধিক ছাড়'), '🏷️', [
    num('price', 'Original price', 'মূল দাম', '', { unit: TK }), num('d1', 'Discount', 'ছাড়', '', { unit: PCT }), num('d2', 'Extra discount (optional)', 'অতিরিক্ত ছাড় (ঐচ্ছিক)', '', { optional: true, unit: PCT }),
  ], (c, i, o) => {
    const bad = () => new InputError('Discount must be 0–100%', 'ছাড় ০–১০০% হতে হবে');
    let d, after; try { [d, after] = M.discount(i.num('price'), i.num('d1')); } catch (e) { if (e instanceof InputError) throw e; throw bad(); }
    let fin = after, totalD = d; const d2 = i.numOrNull('d2');
    if (d2) { let x, y; try { [x, y] = M.discount(after, d2); } catch { throw bad(); } totalD = totalD.plus(x); fin = y; }
    o.row(L('You save', 'সাশ্রয়'), c.fmt.money(totalD), totalD); o.row(L('Price to pay', 'পরিশোধযোগ্য দাম'), c.fmt.money(fin), fin, true);
    if (i.num('price').gt(0)) o.row(L('Effective discount', 'কার্যকর ছাড়'), c.fmt.pct(totalD.div(i.num('price')).times(100)));
  }, 'discount sale offer'),

  tool('vat', 'money', L('VAT Calculator', 'ভ্যাট হিসাব'), L('Add or extract VAT (default 15%)', 'ভ্যাট যোগ বা বের করুন (ডিফল্ট ১৫%)'), '🧾', [
    num('amt', 'Amount', 'টাকার পরিমাণ', '', { unit: TK }), num('rate', 'VAT rate', 'ভ্যাট হার', '15', { unit: PCT }), sw('inc', 'Amount already includes VAT', 'পরিমাণে ভ্যাট আগেই আছে'),
  ], (c, i, o) => {
    const r = M.vat(i.num('amt'), i.num('rate'), i.bool('inc'));
    o.row(L('Price without VAT', 'ভ্যাট ছাড়া দাম'), c.fmt.money(r.net), r.net); o.row(L('VAT', 'ভ্যাট'), c.fmt.money(r.vat), r.vat, true); o.row(L('Price with VAT', 'ভ্যাটসহ দাম'), c.fmt.money(r.gross), r.gross);
    o.note('Standard VAT in Bangladesh is 15%; many goods and services have reduced rates. Check the current NBR rate.', 'বাংলাদেশে সাধারণ ভ্যাট ১৫%; অনেক পণ্য ও সেবায় হ্রাসকৃত হার আছে। বর্তমান এনবিআর হার যাচাই করুন।');
  }, 'vat tax mushak'),

  tool('income_tax', 'money', L('Income Tax (Slab)', 'আয়কর (স্ল্যাব)'), L('Progressive tax with editable slabs', 'পরিবর্তনযোগ্য স্ল্যাবে আয়কর'), '🏛️', [
    num('income', 'Annual taxable income', 'বার্ষিক করযোগ্য আয়', '', { unit: TK }),
    choice('cat', 'Taxpayer', 'করদাতা', [opt('gen', 'General', 'সাধারণ'), opt('ws', 'Woman or 65+', 'নারী বা ৬৫+ বয়স্ক'), opt('custom', 'Custom threshold', 'নিজস্ব করমুক্ত সীমা')]),
    num('threshold', 'Tax-free threshold', 'করমুক্ত সীমা', '375000', { unit: TK, when: ['cat', ['custom']] }),
    num('r1', 'First 3,00,000 above threshold', 'করমুক্ত সীমার পর প্রথম ৩,০০,০০০', '10', { unit: PCT }), num('r2', 'Next 4,00,000 rate', 'পরবর্তী ৪,০০,০০০ হার', '15', { unit: PCT }),
    num('r3', 'Next 5,00,000 rate', 'পরবর্তী ৫,০০,০০০ হার', '20', { unit: PCT }), num('r4', 'Next 20,00,000 rate', 'পরবর্তী ২০,০০,০০০ হার', '25', { unit: PCT }),
    num('r5', 'Rest rate', 'বাকি অংশের হার', '30', { unit: PCT }), num('rebate', 'Investment rebate / tax credit', 'বিনিয়োগ রেয়াত / কর ক্রেডিট', '0', { unit: TK }),
    num('minimum', 'Minimum tax', 'ন্যূনতম কর', '0', { unit: TK, hint: L('Area based minimum tax if applicable', 'প্রযোজ্য হলে এলাকাভিত্তিক ন্যূনতম কর') }),
  ], (c, i, o) => {
    const cat = i.choice('cat'), threshold = cat === 'ws' ? D(M.TAX_FREE_WOMEN_SENIOR) : cat === 'custom' ? i.num('threshold') : D(375000);
    const slabs = [[threshold, 0], [300000, i.num('r1')], [400000, i.num('r2')], [500000, i.num('r3')], [2000000, i.num('r4')], [null, i.num('r5')]];
    const [tax, parts] = M.slabTax(i.num('income'), slabs);
    o.table(L('Slab breakdown', 'স্ল্যাব অনুযায়ী'), [L('Income in slab', 'স্ল্যাবে আয়'), L('Rate', 'হার'), L('Tax', 'কর')], parts.map((p) => [c.fmt.money(p.taxable), c.fmt.pct(D(p.rate), 0), c.fmt.money(p.tax)]), parts.map((p) => [p.taxable.toFixed(2), D(p.rate).toFixed(), p.tax.toFixed(2)]));
    let pay = Decimal.max(tax.minus(i.num('rebate')), 0);
    o.row(L('Gross tax', 'মোট কর'), c.fmt.money(tax), tax);
    if (tax.gt(0) && pay.lt(i.num('minimum'))) { pay = i.num('minimum'); o.note('Minimum tax applied.', 'ন্যূনতম কর প্রযোজ্য হয়েছে।'); }
    o.row(L('Tax payable', 'পরিশোধযোগ্য কর'), c.fmt.money(pay), pay, true);
    if (i.num('income').gt(0)) o.row(L('Effective rate', 'কার্যকর হার'), c.fmt.pct(pay.div(i.num('income')).times(100)));
    o.note('Default slabs follow the FY 2026-27 Bangladesh budget as reported in June 2026: tax-free Tk 3,75,000 (Tk 4,25,000 for women and 65+), then 10%, 15%, 20%, 25%, 30%. Budget measures can change when passed and with each Finance Act; verify with NBR and edit the rates if needed. Not tax advice.',
      'ডিফল্ট স্ল্যাব জুন ২০২৬-এ প্রকাশিত ২০২৬-২৭ অর্থবছরের বাজেট অনুযায়ী: করমুক্ত ৩,৭৫,০০০ টাকা (নারী ও ৬৫+ বয়স্কদের ৪,২৫,০০০ টাকা), এরপর ১০%, ১৫%, ২০%, ২৫%, ৩০%। পাস হওয়ার সময় ও প্রতি অর্থ আইনে বদলাতে পারে; এনবিআর থেকে যাচাই করে প্রয়োজনে হার বদলান। এটি কর পরামর্শ নয়।');
  }, 'income tax nbr slab'),

  tool('commission', 'money', L('Commission', 'কমিশন'), L('Commission on sales or deals', 'বিক্রয় বা লেনদেনে কমিশন'), '💼', [
    num('sales', 'Sales / deal amount', 'বিক্রয় / লেনদেনের পরিমাণ', '', { unit: TK }), num('rate', 'Commission rate', 'কমিশন হার', '', { unit: PCT }),
  ], (c, i, o) => {
    const cm = M.commission(i.num('sales'), i.num('rate')), rest = i.num('sales').minus(cm);
    o.row(L('Commission', 'কমিশন'), c.fmt.money(cm), cm, true); o.row(L('Amount after commission', 'কমিশনের পর'), c.fmt.money(rest), rest);
  }, 'commission agent'),

  tool('emi', 'money', L('Loan / EMI', 'ঋণ / কিস্তি (ইএমআই)'), L('Monthly installment and full schedule', 'মাসিক কিস্তি ও সম্পূর্ণ তালিকা'), '💳', [
    num('p', 'Loan amount', 'ঋণের পরিমাণ', '', { unit: TK }), num('r', 'Interest rate (yearly)', 'সুদের হার (বার্ষিক)', '', { unit: PCT }),
    num('n', 'Tenure', 'মেয়াদ', '12', { int: true }), choice('nu', 'Tenure in', 'মেয়াদের একক', [opt('m', 'Months', 'মাস'), opt('y', 'Years', 'বছর')]),
  ], (c, i, o) => {
    const f = c.fmt, months = i.choice('nu') === 'y' ? i.int('n') * 12 : i.int('n');
    const p = i.num('p'), r = i.num('r');
    let l; try { l = M.loan(p, r, months); } catch (e) { throw new InputError(e.message, 'ঋণের পরিমাণ ও মেয়াদ (১–১২০০ মাস) সঠিক দিন'); }
    o.row(L('Monthly installment (EMI)', 'মাসিক কিস্তি (ইএমআই)'), f.money(l.emi), l.emi, true);
    o.row(L('Total interest', 'মোট সুদ'), f.money(l.totalInterest), l.totalInterest); o.row(L('Total payment', 'মোট পরিশোধ'), f.money(l.totalPayment), l.totalPayment);
    o.table(L('Repayment schedule', 'পরিশোধ তালিকা'), [L('Month', 'মাস'), L('Installment', 'কিস্তি'), L('Principal', 'আসল'), L('Interest', 'সুদ'), L('Balance', 'বাকি')],
      l.schedule.map((s) => [f.int(s.month), f.num(s.payment), f.num(s.principal), f.num(s.interest), f.num(s.balance)]),
      l.schedule.map((s) => [String(s.month), s.payment.toFixed(2), s.principal.toFixed(2), s.interest.toFixed(2), s.balance.toFixed(2)]));
    o.chart(L('Principal vs interest', 'আসল বনাম সুদ'), 'donut', [[L('Principal', 'আসল'), p], [L('Interest', 'সুদ'), l.totalInterest]]);
    const stepN = Math.max(1, Math.floor(l.schedule.length / 24));
    o.chart(L('Balance left over time', 'সময়ের সাথে বাকি ঋণ'), 'line', [[L('Month 0', 'মাস ' + f.int(0)), p], ...l.schedule.filter((s) => s.month % stepN === 0 || s.month === l.schedule.length).map((s) => [L('Month ' + s.month, 'মাস ' + f.int(s.month)), s.balance])]);
    o.step('EMI = P × r × (1+r)ⁿ ÷ ((1+r)ⁿ − 1), r = yearly rate ÷ 12 ÷ 100', 'ইএমআই = P × r × (1+r)ⁿ ÷ ((1+r)ⁿ − 1), r = বার্ষিক হার ÷ ১২ ÷ ১০০');
    o.note('Banks may use different day-count or processing fees; this is the standard reducing-balance method.', 'ব্যাংক ভিন্ন দিন গণনা বা প্রসেসিং ফি নিতে পারে; এটি প্রচলিত হ্রাসমান স্থিতি পদ্ধতি।');
  }, 'emi loan installment kisti'),

  tool('simple_interest', 'money', L('Simple Interest', 'সরল সুদ'), L('Interest = P × R × T', 'সুদ = আসল × হার × সময়'), '➗', [
    num('p', 'Principal', 'আসল', '', { unit: TK }), num('r', 'Rate (yearly)', 'হার (বার্ষিক)', '', { unit: PCT }), num('t', 'Time', 'সময়', '', { unit: YEARS }),
  ], (c, i, o) => {
    const [int, total] = M.simpleInterest(i.num('p'), i.num('r'), i.num('t'));
    o.row(L('Interest', 'সুদ'), c.fmt.money(int), int, true); o.row(L('Total amount', 'মোট'), c.fmt.money(total), total);
    o.step(`I = P × R × T ÷ 100 = ${c.fmt.num(i.num('p'))} × ${c.fmt.num(i.num('r'))} × ${c.fmt.num(i.num('t'))} ÷ 100`);
  }, 'simple interest'),

  tool('compound_interest', 'money', L('Compound Interest', 'চক্রবৃদ্ধি সুদ'), L('Growth with compounding', 'চক্রবৃদ্ধি হারে বৃদ্ধি'), '📉', [
    num('p', 'Principal', 'আসল', '', { unit: TK }), num('r', 'Rate (yearly)', 'হার (বার্ষিক)', '', { unit: PCT }), num('t', 'Time', 'সময়', '', { unit: YEARS }),
    choice('n', 'Compounded', 'চক্রবৃদ্ধি', [opt('1', 'Yearly', 'বার্ষিক'), opt('2', 'Half-yearly', 'ষাণ্মাসিক'), opt('4', 'Quarterly', 'ত্রৈমাসিক'), opt('12', 'Monthly', 'মাসিক'), opt('365', 'Daily', 'দৈনিক')]),
  ], (c, i, o) => {
    const [int, total] = M.compoundInterest(i.num('p'), i.num('r'), i.num('t'), Number(i.choice('n')));
    o.row(L('Maturity amount', 'মেয়াদান্তে মোট'), c.fmt.money(total), total, true); o.row(L('Interest earned', 'অর্জিত সুদ'), c.fmt.money(int), int);
    o.step('A = P × (1 + r/n)^(n×t)');
  }, 'compound interest fdr'),

  tool('savings', 'money', L('Savings / DPS', 'সঞ্চয় / ডিপিএস'), L('Maturity of monthly deposits', 'মাসিক জমার মেয়াদান্তে মূল্য'), '🐖', [
    num('m', 'Monthly deposit', 'মাসিক জমা', '', { unit: TK }), num('r', 'Profit rate (yearly)', 'মুনাফার হার (বার্ষিক)', '', { unit: PCT }), num('y', 'Period', 'মেয়াদ', '5', { unit: YEARS, int: true }),
  ], (c, i, o) => {
    const [dep, fv] = M.recurringDeposit(i.num('m'), i.num('r'), i.int('y') * 12);
    o.row(L('Maturity value', 'মেয়াদান্তে মূল্য'), c.fmt.money(fv), fv, true); o.row(L('Total deposited', 'মোট জমা'), c.fmt.money(dep), dep); o.row(L('Profit', 'মুনাফা'), c.fmt.money(fv.minus(dep)), fv.minus(dep));
    o.chart(L('Deposits vs profit', 'জমা বনাম মুনাফা'), 'donut', [[L('Deposits', 'জমা'), dep], [L('Profit', 'মুনাফা'), fv.minus(dep)]]);
    o.note("Assumes monthly compounding; banks' actual DPS tables and source tax may differ.", 'মাসিক চক্রবৃদ্ধি ধরে হিসাব; ব্যাংকের প্রকৃত ডিপিএস টেবিল ও উৎসে কর ভিন্ন হতে পারে।');
  }, 'dps savings deposit'),

  tool('savings_target', 'money', L('Savings Target', 'সঞ্চয়ের লক্ষ্য'), L('How much to save each month', 'প্রতি মাসে কত জমাতে হবে'), '🎯', [
    num('target', 'Target amount', 'লক্ষ্য', '', { unit: TK }), num('cur', 'Already saved', 'ইতিমধ্যে জমা', '0', { unit: TK }),
    num('r', 'Expected profit rate (yearly)', 'প্রত্যাশিত মুনাফা (বার্ষিক)', '0', { unit: PCT }), num('m', 'Months', 'মাস', '12', { int: true }),
  ], (c, i, o) => {
    if (i.int('m') <= 0) throw new InputError('Months must be at least 1', 'মাস অন্তত ১ হতে হবে');
    const need = M.savingsTarget(i.num('target'), i.num('cur'), i.num('r'), i.int('m'));
    o.row(L('Save every month', 'প্রতি মাসে জমান'), c.fmt.money(need), need, true); o.row(L('Per day (approx.)', 'প্রতিদিন (আনুমানিক)'), c.fmt.money(need.div(30)), need.div(30));
  }, 'goal target'),

  tool('zakat', 'money', L('Zakat Calculator', 'যাকাত ক্যালকুলেটর'), L('2.5% of net wealth above nisab', 'নিসাব পূর্ণ হলে নিট সম্পদের ২.৫%'), '🤲', [
    num('cash', 'Cash in hand and bank', 'নগদ ও ব্যাংকে জমা', '0', { unit: TK }), num('gold', 'Gold (market value)', 'স্বর্ণ (বাজারমূল্য)', '0', { unit: TK }),
    num('silver', 'Silver (market value)', 'রুপা (বাজারমূল্য)', '0', { unit: TK }), num('stock', 'Business stock (sale value)', 'ব্যবসার মালামাল (বিক্রয়মূল্য)', '0', { unit: TK }),
    num('recv', 'Money owed to you (likely to get back)', 'পাওনা টাকা (ফেরত পাওয়ার আশা আছে)', '0', { unit: TK }), num('inv', 'Savings certificates, shares, DPS, other', 'সঞ্চয়পত্র, শেয়ার, ডিপিএস, অন্যান্য', '0', { unit: TK }),
    num('debt', 'Debts and dues payable now', 'এখন পরিশোধযোগ্য ঋণ ও দেনা', '0', { unit: TK }),
    choice('basis', 'Nisab basis', 'নিসাবের ভিত্তি', [opt('silver', 'Silver (52.5 bhori)', 'রুপা (৫২.৫ ভরি)'), opt('gold', 'Gold (7.5 bhori)', 'স্বর্ণ (৭.৫ ভরি)')]),
    num('sp', 'Silver price per bhori', 'রুপার দাম (প্রতি ভরি)', '', { unit: TK, when: ['basis', ['silver']], hint: L("Today's BAJUS price", 'আজকের বাজুস দাম') }),
    num('gp', 'Gold price per bhori', 'স্বর্ণের দাম (প্রতি ভরি)', '', { unit: TK, when: ['basis', ['gold']], hint: L("Today's BAJUS price (22 carat is common)", 'আজকের বাজুস দাম (সাধারণত ২২ ক্যারেট)') }),
  ], (c, i, o) => {
    const gold = i.choice('basis') === 'gold'; const perBhori = i.num(gold ? 'gp' : 'sp');
    if (!perBhori.gt(0)) throw new InputError("Enter today's metal price per bhori", 'আজকের প্রতি ভরির দাম লিখুন');
    const assets = ['cash', 'gold', 'silver', 'stock', 'recv', 'inv'].reduce((a, k) => a.plus(i.num(k)), D(0));
    const r = guard(() => M.zakat(assets, i.num('debt'), gold ? M.NISAB_GOLD_GRAMS : M.NISAB_SILVER_GRAMS, perBhori.div(M.GRAMS_PER_BHORI)), 'সঠিক পরিমাণ দিন');
    o.row(L('Zakat payable', 'প্রদেয় যাকাত'), c.fmt.money(r.zakat), r.zakat, true);
    o.row(L('Total zakatable assets', 'মোট যাকাতযোগ্য সম্পদ'), c.fmt.money(r.assets), r.assets); o.row(L('Less debts', 'বাদ ঋণ'), c.fmt.money(r.liabilities), r.liabilities);
    o.row(L('Net zakatable wealth', 'নিট যাকাতযোগ্য সম্পদ'), c.fmt.money(r.net), r.net); o.row(L('Nisab', 'নিসাব'), c.fmt.money(r.nisab), r.nisab);
    if (!r.due) o.note('Net wealth is below nisab, so zakat is not obligatory on this calculation.', 'নিট সম্পদ নিসাবের কম, তাই এই হিসাবে যাকাত ফরজ নয়।');
    o.step(`Nisab = ${gold ? '87.48 g gold (7.5 bhori)' : '612.36 g silver (52.5 bhori)'} × price; 1 bhori = 11.664 g`, `নিসাব = ${gold ? '৮৭.৪৮ গ্রাম স্বর্ণ (৭.৫ ভরি)' : '৬১২.৩৬ গ্রাম রুপা (৫২.৫ ভরি)'} × দাম; ১ ভরি = ১১.৬৬৪ গ্রাম`);
    o.step('Zakat = net wealth × 2.5% (if net wealth ≥ nisab)', 'যাকাত = নিট সম্পদ × ২.৫% (নিট সম্পদ ≥ নিসাব হলে)');
    o.note('Zakat is due on wealth held for one lunar year. Personal home, car, furniture and tools of trade are not counted. Scholars differ on gold vs silver nisab, jewellery and some debts. This is a calculation aid, not a fatwa; confirm with a trusted scholar.',
      'চন্দ্র বছরের এক বছর মালিকানায় থাকা সম্পদে যাকাত ফরজ। বসবাসের বাড়ি, গাড়ি, আসবাব ও কাজের যন্ত্রপাতি ধরা হয় না। স্বর্ণ না রুপার নিসাব, ব্যবহৃত গহনা ও কিছু ঋণ নিয়ে আলেমদের মতভেদ আছে। এটি হিসাব সহায়িকা, ফতোয়া নয়; বিশ্বস্ত আলেমের সাথে নিশ্চিত হোন।');
  }, 'zakat jakat nisab gold silver'),

  tool('mfs_charge', 'money', L('bKash / Nagad / Rocket Charge', 'বিকাশ / নগদ / রকেট চার্জ'), L('Cash-out and send-money charges', 'ক্যাশ আউট ও সেন্ড মানি চার্জ'), '📱', [
    choice('mode', 'Calculate', 'কী হিসাব', [opt('out', 'Cash out', 'ক্যাশ আউট'), opt('max', 'Max cash out from balance', 'ব্যালেন্স থেকে সর্বোচ্চ ক্যাশ আউট'), opt('send', 'Send money', 'সেন্ড মানি')]),
    num('amt', 'Amount', 'টাকার পরিমাণ', '', { unit: TK, when: ['mode', ['out', 'send']] }),
    num('bal', 'Account balance', 'অ্যাকাউন্ট ব্যালেন্স', '', { unit: TK, when: ['mode', ['max']] }),
    choice('svc', 'Service', 'সার্ভিস', [opt('bk', 'bKash agent (18.50)', 'বিকাশ এজেন্ট (১৮.৫০)'), opt('bkp', 'bKash Priyo agent / ATM (14.90)', 'বিকাশ প্রিয় এজেন্ট / এটিএম (১৪.৯০)'),
      opt('ng', 'Nagad app (12.50)', 'নগদ অ্যাপ (১২.৫০)'), opt('ngu', 'Nagad USSD (15.00)', 'নগদ ইউএসএসডি (১৫.০০)'),
      opt('rk', 'Rocket agent (18.00)', 'রকেট এজেন্ট (১৮.০০)'), opt('rka', 'Rocket DBBL ATM (9.00)', 'রকেট ডিবিবিএল এটিএম (৯.০০)'), opt('custom', 'Custom rate', 'নিজস্ব হার')], 'bk', { when: ['mode', ['out', 'max']] }),
    num('rate', 'Charge per Tk 1,000', 'প্রতি হাজারে চার্জ', '18.50', { unit: TK, when: ['svc', ['custom']] }),
    num('fee', 'Send money fee', 'সেন্ড মানি ফি', '5', { unit: TK, when: ['mode', ['send']], hint: L('Often free to Priyo numbers up to a limit', 'প্রিয় নম্বরে নির্দিষ্ট সীমা পর্যন্ত প্রায়ই ফ্রি') }),
  ], (c, i, o) => {
    const mode = i.choice('mode');
    if (mode === 'send') {
      const fee = i.num('fee'), total = i.num('amt').plus(fee);
      o.row(L('Total deducted', 'মোট কাটবে'), c.fmt.money(total), total, true); o.row(L('Fee', 'ফি'), c.fmt.money(fee), fee);
    } else {
      const rate = { bk: '18.50', bkp: '14.90', ng: '12.50', ngu: '15.00', rk: '18.00', rka: '9.00' }[i.choice('svc')] ?? i.num('rate');
      const r = guard(() => mode === 'max' ? M.mfsMaxCashOut(i.num('bal'), rate) : M.mfsCashOut(i.num('amt'), rate), 'সঠিক পরিমাণ দিন');
      if (mode === 'max') { o.row(L('You can cash out', 'ক্যাশ আউট করতে পারবেন'), c.fmt.money(r.amount), r.amount, true); o.row(L('Charge', 'চার্জ'), c.fmt.money(r.charge), r.charge); }
      else { o.row(L('Charge', 'চার্জ'), c.fmt.money(r.charge), r.charge, true); o.row(L('Total deducted from balance', 'ব্যালেন্স থেকে মোট কাটবে'), c.fmt.money(r.total), r.total); }
      o.step(`Charge = amount × ${D(rate).toFixed(2)} ÷ 1000`, `চার্জ = টাকা × ${D(rate).toFixed(2)} ÷ ১০০০`);
    }
    o.note('Preset rates are as reported in September 2026. Providers change charges and run offers (Priyo/ATM rates apply within monthly limits). Check the charge shown in your app before confirming, or pick Custom rate.',
      'প্রিসেট হার সেপ্টেম্বর ২০২৬-এ প্রকাশিত তথ্য অনুযায়ী। প্রতিষ্ঠানগুলো চার্জ বদলায় ও অফার দেয় (প্রিয়/এটিএম হার মাসিক সীমার মধ্যে)। নিশ্চিত করার আগে অ্যাপে দেখানো চার্জ যাচাই করুন, অথবা নিজস্ব হার বেছে নিন।');
  }, 'bkash nagad rocket cash out charge mfs send money'),

  tool('sanchayapatra', 'money', L('Savings Certificate (Sanchayapatra)', 'সঞ্চয়পত্রের মুনাফা'), L('Profit after source tax', 'উৎসে কর বাদে মুনাফা'), '📜', [
    num('p', 'Investment', 'বিনিয়োগ', '', { unit: TK }),
    choice('type', 'Certificate', 'সঞ্চয়পত্র', [opt('5y', '5-year Bangladesh (at maturity)', '৫ বছর মেয়াদি বাংলাদেশ (মেয়াদশেষে)'), opt('3m', '3-monthly profit (3 years)', '৩ মাস অন্তর মুনাফা (৩ বছর)'),
      opt('fam', 'Paribar (monthly, 5 years)', 'পরিবার সঞ্চয়পত্র (মাসিক, ৫ বছর)'), opt('pen', 'Pensioner (3-monthly, 5 years)', 'পেনশনার সঞ্চয়পত্র (৩ মাস অন্তর, ৫ বছর)')]),
    num('rate', 'Profit rate (yearly)', 'মুনাফার হার (বার্ষিক)', '11.83', { unit: PCT, hint: L('Edit to the current rate for your scheme and slab', 'আপনার স্কিম ও স্ল্যাবের বর্তমান হার দিন') }),
    num('tax', 'Source tax', 'উৎসে কর', '10', { unit: PCT }),
  ], (c, i, o) => {
    const [years, perYear] = { '3m': [3, 4], fam: [5, 12], pen: [5, 4] }[i.choice('type')] ?? [5, 0];
    const r = guard(() => M.savingsCertificate(i.num('p'), i.num('rate'), years, perYear, i.num('tax')), 'বিনিয়োগ ও হার সঠিক দিন');
    if (perYear > 0) o.row(perYear === 12 ? L('Monthly profit (after tax)', 'মাসিক মুনাফা (কর বাদে)') : L('Quarterly profit (after tax)', 'প্রতি ৩ মাসে মুনাফা (কর বাদে)'), c.fmt.money(r.perPaymentNet), r.perPaymentNet, true);
    o.row(L('Total profit after tax', 'কর বাদে মোট মুনাফা'), c.fmt.money(r.netProfit), r.netProfit, perYear === 0);
    o.row(L('Gross profit', 'মোট মুনাফা (কর আগে)'), c.fmt.money(r.grossProfit), r.grossProfit); o.row(L('Source tax deducted', 'কর্তিত উৎসে কর'), c.fmt.money(r.tax), r.tax);
    o.row(L('Principal + net profit', 'আসল + নিট মুনাফা'), c.fmt.money(r.maturity), r.maturity);
    o.step(`Profit = investment × rate × ${years} years (simple, not compounded)`, `মুনাফা = বিনিয়োগ × হার × ${years} বছর (সরল, চক্রবৃদ্ধি নয়)`);
    o.note('Default 11.83% is the 5-year certificate rate (up to Tk 7.5 lakh) reported for July–December 2026; other schemes and the higher slab differ slightly, and rates are reset every six months. Source tax 10% follows the Finance Bill 2026 as reported in June 2026. Early encashment pays a lower rate. Verify on the National Savings Directorate website.',
      'ডিফল্ট ১১.৮৩% জুলাই–ডিসেম্বর ২০২৬-এর জন্য প্রকাশিত ৫ বছর মেয়াদি সঞ্চয়পত্রের হার (৭.৫ লাখ টাকা পর্যন্ত); অন্য স্কিম ও উচ্চ স্ল্যাবে হার সামান্য ভিন্ন, এবং প্রতি ছয় মাসে হার পুনর্নির্ধারণ হয়। উৎসে কর ১০% জুন ২০২৬-এ প্রকাশিত অর্থ বিল ২০২৬ অনুযায়ী। মেয়াদের আগে ভাঙালে কম হার পাবেন। জাতীয় সঞ্চয় অধিদপ্তরের ওয়েবসাইটে যাচাই করুন।');
  }, 'sanchayapatra savings certificate sonchoypotro paribar pensioner'),

  tool('gold_price', 'money', L('Gold Price', 'স্বর্ণের দাম'), L('Bhori, ana, roti; making charge; selling old gold', 'ভরি, আনা, রতি; মজুরি; পুরনো স্বর্ণ বিক্রি'), '💍', [
    choice('mode', 'Calculate', 'কী হিসাব', [opt('buy', 'Buying jewellery', 'গহনা কেনা'), opt('sell', 'Selling old gold', 'পুরনো স্বর্ণ বিক্রি')]),
    choice('wu', 'Weight in', 'ওজনের একক', [opt('bhori', 'Bhori / ana / roti', 'ভরি / আনা / রতি'), opt('g', 'Grams', 'গ্রাম')]),
    num('bhori', 'Bhori', 'ভরি', '0', { when: ['wu', ['bhori']] }),
    num('ana', 'Ana (16 = 1 bhori)', 'আনা (১৬ আনা = ১ ভরি)', '0', { when: ['wu', ['bhori']] }),
    num('roti', 'Roti (6 = 1 ana)', 'রতি (৬ রতি = ১ আনা)', '0', { when: ['wu', ['bhori']] }),
    num('point', 'Point (10 = 1 roti)', 'পয়েন্ট (১০ পয়েন্ট = ১ রতি)', '0', { when: ['wu', ['bhori']] }),
    num('grams', 'Weight', 'ওজন', '', { unit: L('g', 'গ্রাম'), when: ['wu', ['g']] }),
    num('price', 'Price per bhori', 'প্রতি ভরির দাম', '', { unit: TK, hint: L("Today's BAJUS price for your carat (22K, 21K, 18K or traditional)", 'আপনার ক্যারেটের আজকের বাজুস দাম (২২, ২১, ১৮ ক্যারেট বা সনাতন)') }),
    num('making', 'Making charge', 'মজুরি', '6', { unit: PCT, when: ['mode', ['buy']], hint: L('Differs by design and shop', 'ডিজাইন ও দোকানভেদে ভিন্ন') }),
    num('vat', 'Extra VAT', 'অতিরিক্ত ভ্যাট', '0', { unit: PCT, when: ['mode', ['buy']], hint: L('BAJUS prices already include VAT', 'বাজুসের দামে ভ্যাট ধরা আছে') }),
    num('ded', "Shop's deduction", 'দোকানের কর্তন', '10', { unit: PCT, when: ['mode', ['sell']], hint: L('Ask the shop; it varies', 'দোকানে জেনে নিন; ভিন্ন হয়') }),
  ], (c, i, o) => {
    const sell = i.choice('mode') === 'sell';
    const w = i.choice('wu') === 'g' ? i.num('grams').div(M.GRAMS_PER_BHORI) : guard(() => M.goldBhori(i.num('bhori'), i.num('ana'), i.num('roti'), i.num('point')), 'ওজন সঠিক দিন');
    const r = guard(() => M.gold(w, i.num('price'), sell ? 0 : i.num('making'), sell ? 0 : i.num('vat'), sell, sell ? i.num('ded') : 0), 'ওজন ও দাম শূন্যের বেশি দিন');
    o.row(sell ? L('You will get', 'আপনি পাবেন') : L('Total price', 'মোট দাম'), c.fmt.money(r.total), r.total, true);
    o.row(L('Weight', 'ওজন'), c.fmt.num(r.weightBhori, 4) + ' ' + (c.bn ? 'ভরি' : 'bhori') + ' = ' + c.fmt.num(r.grams, 3) + ' ' + (c.bn ? 'গ্রাম' : 'g'));
    o.row(L('Gold value', 'স্বর্ণের মূল্য'), c.fmt.money(r.metal), r.metal);
    if (sell) o.row(L("Shop's deduction", 'দোকানের কর্তন'), c.fmt.money(r.deduction), r.deduction);
    else { o.row(L('Making charge', 'মজুরি'), c.fmt.money(r.making), r.making); if (r.vat.gt(0)) o.row(L('VAT', 'ভ্যাট'), c.fmt.money(r.vat), r.vat); }
    o.step('1 bhori = 16 ana = 96 roti = 960 point = 11.664 g', '১ ভরি = ১৬ আনা = ৯৬ রতি = ৯৬০ পয়েন্ট = ১১.৬৬৪ গ্রাম');
    o.note('With online rates on, the price is filled with the latest BAJUS 22 carat price and its date is shown above the form; for 21K, 18K or traditional gold, type that price. BAJUS changes prices often, so check the date. Making charge and selling deduction differ by shop.',
      'অনলাইন রেট চালু থাকলে দামের ঘরে বাজুসের সর্বশেষ ২২ ক্যারেটের দাম বসে, আর তারিখ ফর্মের ওপরে দেখায়; ২১, ১৮ ক্যারেট বা সনাতন হলে সেই দাম লিখুন। বাজুস প্রায়ই দাম বদলায়, তাই তারিখ দেখে নিন। মজুরি ও বিক্রির কর্তন দোকানভেদে ভিন্ন।');
  }, 'gold sorno bhori ana roti jewellery gohona bajus'),

  tool('land_registration', 'land', L('Land Registration Cost', 'জমি রেজিস্ট্রেশন খরচ'), L('Fee, stamp, local tax and source tax', 'ফি, স্ট্যাম্প, স্থানীয় কর ও উৎসে কর'), '📝', [
    num('value', 'Deed value', 'দলিলমূল্য', '', { unit: TK }),
    choice('area', 'Land location (source tax)', 'জমির এলাকা (উৎসে কর)', [
      opt('city', 'City corporation or district town (6%)', 'সিটি কর্পোরেশন বা জেলা শহর (৬%)'), opt('pour', 'Other municipality (4%)', 'অন্যান্য পৌরসভা (৪%)'),
      opt('upa', 'Upazila / union (2%)', 'উপজেলা / ইউনিয়ন (২%)'), opt('custom', 'Custom (e.g. Dhaka special mouza)', 'নিজস্ব (যেমন ঢাকার বিশেষ মৌজা)')], 'upa'),
    num('src', 'Source tax', 'উৎসে কর', '8', { unit: PCT, when: ['area', ['custom']] }),
    num('katha', 'Land size (katha)', 'জমির পরিমাণ (কাঠা)', '0', { when: ['area', ['custom']] }),
    num('perKatha', 'Minimum source tax per katha', 'কাঠাপ্রতি ন্যূনতম উৎসে কর', '0', { unit: TK, when: ['area', ['custom']] }),
    num('reg', 'Registration fee', 'রেজিস্ট্রেশন ফি', '1', { unit: PCT }),
    num('stamp', 'Stamp duty', 'স্ট্যাম্প শুল্ক', '1.5', { unit: PCT }),
    num('local', 'Local government tax', 'স্থানীয় সরকার কর', '3', { unit: PCT }),
    num('fixed', 'Other fixed fees (e-fee, N/NN, copies)', 'অন্যান্য নির্দিষ্ট ফি (ই-ফি, এন/এনএন, নকল)', '0', { unit: TK }),
  ], (c, i, o) => {
    const area = i.choice('area');
    const srcPct = { city: 6, pour: 4, upa: 2 }[area] ?? i.num('src');
    const minSrc = area === 'custom' ? i.num('katha').times(i.num('perKatha')) : D(0);
    const r = guard(() => M.landRegistration(i.num('value'), i.num('reg'), i.num('stamp'), i.num('local'), srcPct, minSrc, i.num('fixed')), 'দলিলমূল্য শূন্যের বেশি ও হার ০–১০০% দিন');
    o.row(L('Total registration cost', 'মোট রেজিস্ট্রেশন খরচ'), c.fmt.money(r.total), r.total, true);
    o.row(L('Registration fee', 'রেজিস্ট্রেশন ফি'), c.fmt.money(r.registrationFee), r.registrationFee);
    o.row(L('Stamp duty', 'স্ট্যাম্প শুল্ক'), c.fmt.money(r.stampDuty), r.stampDuty);
    o.row(L('Local government tax', 'স্থানীয় সরকার কর'), c.fmt.money(r.localTax), r.localTax);
    o.row(L("Source tax (seller's advance income tax)", 'উৎসে কর (বিক্রেতার অগ্রিম আয়কর)'), c.fmt.money(r.sourceTax), r.sourceTax);
    if (r.fixed.gt(0)) o.row(L('Other fees', 'অন্যান্য ফি'), c.fmt.money(r.fixed), r.fixed);
    o.row(L('Share of deed value', 'দলিলমূল্যের শতাংশ'), c.fmt.pct(r.total.div(i.num('value')).times(100)));
    o.chart(L('Cost breakdown', 'খরচের ভাগ'), 'donut', [[L('Registration fee', 'রেজিস্ট্রেশন ফি'), r.registrationFee], [L('Stamp duty', 'স্ট্যাম্প'), r.stampDuty], [L('Local tax', 'স্থানীয় কর'), r.localTax], [L('Source tax', 'উৎসে কর'), r.sourceTax], [L('Other fees', 'অন্যান্য ফি'), r.fixed]].filter(([, v]) => v.gt(0)));
    o.note('Defaults: registration fee 1%, stamp duty 1.5%, local government tax 3%, and source tax by area (6% / 4% / 2%, Prothom Alo, October 2023). Some Dhaka mouzas use a fixed amount per katha when higher. Who pays the source tax is agreed between buyer and seller. Flats, gifts (heba) and family transfers have different rates. Check with the sub-registry office before paying.',
      'ডিফল্ট: রেজিস্ট্রেশন ফি ১%, স্ট্যাম্প শুল্ক ১.৫%, স্থানীয় সরকার কর ৩%, আর এলাকাভেদে উৎসে কর (৬% / ৪% / ২%, প্রথম আলো, অক্টোবর ২০২৩)। ঢাকার কিছু মৌজায় কাঠাপ্রতি নির্দিষ্ট অঙ্ক বেশি হলে সেটাই প্রযোজ্য। উৎসে কর কে দেবেন তা ক্রেতা-বিক্রেতা ঠিক করেন। ফ্ল্যাট, হেবা ও পারিবারিক হস্তান্তরে হার ভিন্ন। টাকা দেওয়ার আগে সাব-রেজিস্ট্রি অফিসে যাচাই করুন।');
  }, 'land registration dolil stamp registry cost jomi'),

  tool('baki_khata', 'business', L('Customer Due Book', 'বাকির খাতা'), L('Dues by customer, reminders by WhatsApp/SMS', 'কাস্টমার অনুযায়ী বাকি, WhatsApp/SMS তাগাদা'), '📒', null, null, 'baki khata due customer credit tagada ledger'),

  tool('currency_convert', 'money', L('Currency Converter', 'মুদ্রা রূপান্তর'), L('Online rates with offline fallback', 'অনলাইন হার, অফলাইনে সর্বশেষ হার'), '💱', null, null, 'dollar usd exchange rate'),
];
