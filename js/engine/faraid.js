// Islamic inheritance (Faraid), Hanafi school + MFLO 1961 s.4. Line-by-line port of FaraidEngine.kt.
// Sources: Qur'an 4:11, 4:12, 4:176; Al-Sirajiyyah; Muslim Family Laws Ordinance 1961 s.4 (Bangladesh).
import { D, Decimal, Rational, blcm } from './core.js';

export const HEIR = {
  HUSBAND: ['Husband', 'স্বামী'], WIFE: ['Wife', 'স্ত্রী'], FATHER: ['Father', 'পিতা'], MOTHER: ['Mother', 'মাতা'],
  GRANDFATHER: ['Paternal grandfather', 'দাদা'], PATERNAL_GRANDMOTHER: ['Paternal grandmother', 'দাদি'], MATERNAL_GRANDMOTHER: ['Maternal grandmother', 'নানি'],
  SON: ['Son', 'পুত্র'], DAUGHTER: ['Daughter', 'কন্যা'], SONS_SON: ["Son's son", 'পুত্রের পুত্র (পৌত্র)'], SONS_DAUGHTER: ["Son's daughter", 'পুত্রের কন্যা (পৌত্রী)'],
  FULL_BROTHER: ['Full brother', 'আপন ভাই'], FULL_SISTER: ['Full sister', 'আপন বোন'],
  PATERNAL_BROTHER: ['Consanguine brother (same father)', 'বৈমাত্রেয় ভাই'], PATERNAL_SISTER: ['Consanguine sister (same father)', 'বৈমাত্রেয় বোন'],
  UTERINE_BROTHER: ['Uterine brother (same mother)', 'বৈপিত্রেয় ভাই'], UTERINE_SISTER: ['Uterine sister (same mother)', 'বৈপিত্রেয় বোন'],
  FULL_NEPHEW: ["Full brother's son", 'আপন ভাইয়ের পুত্র'], PATERNAL_NEPHEW: ["Consanguine brother's son", 'বৈমাত্রেয় ভাইয়ের পুত্র'],
  FULL_UNCLE: ['Full paternal uncle', 'আপন চাচা'], PATERNAL_UNCLE: ['Consanguine paternal uncle', 'বৈমাত্রেয় চাচা'],
  FULL_COUSIN: ["Full paternal uncle's son", 'আপন চাচাতো ভাই'], PATERNAL_COUSIN: ["Consanguine uncle's son", 'বৈমাত্রেয় চাচাতো ভাই'],
  PREDECEASED_CHILD_SON: ['Son of predeceased child', 'মৃত সন্তানের পুত্র'], PREDECEASED_CHILD_DAUGHTER: ['Daughter of predeceased child', 'মৃত সন্তানের কন্যা'],
};
export const HEIR_KEYS = ['husband', 'wives', 'father', 'mother', 'grandfather', 'paternalGrandmother', 'maternalGrandmother', 'sons', 'daughters', 'sonsSons', 'sonsDaughters',
  'fullBrothers', 'fullSisters', 'paternalBrothers', 'paternalSisters', 'uterineBrothers', 'uterineSisters', 'fullNephews', 'paternalNephews', 'fullUncles', 'paternalUncles', 'fullCousins', 'paternalCousins'];

const r = (n, d) => new Rational(BigInt(n), BigInt(d));

export function validate(h) {
  const e = [];
  if (h.husband > 0 && h.wives > 0) e.push('A deceased cannot have both a husband and a wife / স্বামী ও স্ত্রী একসাথে থাকতে পারে না');
  if (h.husband > 1) e.push('Only one husband is possible / স্বামী একজনই হতে পারে');
  if (h.wives > 4) e.push('At most four wives / সর্বোচ্চ চারজন স্ত্রী');
  if (h.father > 1 || h.mother > 1 || h.grandfather > 1 || h.paternalGrandmother > 1 || h.maternalGrandmother > 1)
    e.push('Parents and grandparents can be at most one each / পিতা-মাতা ও দাদা-দাদি-নানি প্রত্যেকে সর্বোচ্চ একজন');
  if (HEIR_KEYS.some((k) => (h[k] || 0) < 0)) e.push('Counts cannot be negative / সংখ্যা ঋণাত্মক হতে পারে না');
  if ((h.predeceasedChildren || []).some((p) => p.sons < 0 || p.daughters < 0 || p.sons + p.daughters === 0))
    e.push('Each predeceased child must have at least one surviving child / প্রত্যেক মৃত সন্তানের অন্তত একজন জীবিত সন্তান থাকতে হবে');
  return e;
}

export function calculate(input0, estate = {}) {
  const input = { predeceasedChildren: [], ...Object.fromEntries(HEIR_KEYS.map((k) => [k, input0[k] || 0])), ...(input0.predeceasedChildren ? { predeceasedChildren: input0.predeceasedChildren } : {}) };
  const errors = validate(input);
  if (errors.length) throw new Error(errors.join('\n'));
  const est = { gross: D(estate.gross || 0), funeral: D(estate.funeral || 0), debts: D(estate.debts || 0), bequest: D(estate.bequest || 0), land: D(estate.land || 0) };
  const stepsEn = [], stepsBn = [], unsupported = [];
  const pd = input.predeceasedChildren;
  const h = { ...input, sons: input.sons + pd.filter((p) => p.isSon).length, daughters: input.daughters + pd.filter((p) => !p.isSon).length };
  if (pd.length) {
    stepsEn.push(`MFLO 1961 s.4: ${pd.length} predeceased child(ren) are counted as living; their share goes to their children.`);
    stepsBn.push(`মুসলিম পারিবারিক আইন অধ্যাদেশ ১৯৬১ ধারা ৪: ${pd.length} জন মৃত সন্তানকে জীবিত ধরে হিসাব করা হয়েছে; তাদের অংশ তাদের সন্তানরা পাবে।`);
  }
  const entries = [], blocked = [];
  const E = (type, count, share, basis, en, bn, o = {}) => ({ type, count, share, basis, en, bn, weight: o.weight || 1, residuary: !!o.residuary, spouse: !!o.spouse, group: o.group || 0 });
  const block = (t, c, en, bn) => { if (c > 0) blocked.push(E(t, c, Rational.ZERO, 'BLOCKED', en, bn)); };

  const sons = h.sons, daughters = h.daughters;
  const sSons = sons > 0 ? 0 : h.sonsSons;
  if (sons > 0) block('SONS_SON', h.sonsSons, 'Excluded by son', 'পুত্র থাকায় বঞ্চিত');
  let sDaughters;
  if (sons > 0) { block('SONS_DAUGHTER', h.sonsDaughters, 'Excluded by son', 'পুত্র থাকায় বঞ্চিত'); sDaughters = 0; }
  else if (daughters >= 2 && sSons === 0) { block('SONS_DAUGHTER', h.sonsDaughters, 'Excluded: two or more daughters took 2/3', 'দুই বা ততোধিক কন্যা ২/৩ পাওয়ায় বঞ্চিত'); sDaughters = 0; }
  else sDaughters = h.sonsDaughters;
  const desc = sons + daughters + sSons + sDaughters + h.sonsSons + h.sonsDaughters > 0;
  const maleDesc = sons + sSons > 0;
  const femaleDesc = daughters + sDaughters > 0;
  const father = h.father;
  let gf = h.grandfather;
  if (father > 0) { block('GRANDFATHER', h.grandfather, 'Excluded by father', 'পিতা থাকায় বঞ্চিত'); gf = 0; }
  const maleAsc = father + gf > 0;
  const siblingsTotal = h.fullBrothers + h.fullSisters + h.paternalBrothers + h.paternalSisters + h.uterineBrothers + h.uterineSisters;

  if (h.husband > 0) entries.push(E('HUSBAND', 1, desc ? r(1, 4) : r(1, 2), 'FIXED',
    desc ? '1/4 because the deceased left children/grandchildren (Qur\'an 4:12)' : '1/2 because there are no children (Qur\'an 4:12)',
    desc ? 'সন্তান থাকায় ১/৪ (সূরা নিসা ৪:১২)' : 'সন্তান না থাকায় ১/২ (সূরা নিসা ৪:১২)', { spouse: true }));
  if (h.wives > 0) entries.push(E('WIFE', h.wives, desc ? r(1, 8) : r(1, 4), 'FIXED',
    desc ? '1/8 shared among wives because there are children (Qur\'an 4:12)' : '1/4 shared among wives, no children (Qur\'an 4:12)',
    desc ? 'সন্তান থাকায় স্ত্রী(গণ) ১/৮ (সূরা নিসা ৪:১২)' : 'সন্তান না থাকায় স্ত্রী(গণ) ১/৪ (সূরা নিসা ৪:১২)', { spouse: true }));

  let motherEntry = null;
  if (h.mother > 0) {
    const reduced = desc || siblingsTotal >= 2;
    motherEntry = E('MOTHER', 1, reduced ? r(1, 6) : r(1, 3), 'FIXED',
      reduced ? '1/6 because of children or two or more siblings (Qur\'an 4:11)' : '1/3: no children and fewer than two siblings (Qur\'an 4:11)',
      reduced ? 'সন্তান বা দুই বা ততোধিক ভাই-বোন থাকায় ১/৬ (সূরা নিসা ৪:১১)' : 'সন্তান নেই ও ভাই-বোন দুইজনের কম, তাই ১/৩ (সূরা নিসা ৪:১১)');
    entries.push(motherEntry);
  }
  const ascendant = (t, label, labelBn) => {
    if (maleDesc) entries.push(E(t, 1, r(1, 6), 'FIXED', `${label}: 1/6 because there is a male descendant`, `${labelBn}: পুত্র/পৌত্র থাকায় ১/৬`));
    else if (femaleDesc) entries.push(E(t, 1, r(1, 6), 'FIXED_PLUS_RESIDUARY', `${label}: 1/6 plus residue (only female descendants)`, `${labelBn}: ১/৬ এবং অবশিষ্টাংশ (শুধু কন্যা সন্তান থাকায়)`, { residuary: true }));
    else entries.push(E(t, 1, Rational.ZERO, 'RESIDUARY', `${label}: residuary (no descendants)`, `${labelBn}: আসাবা (সন্তান না থাকায়)`, { residuary: true }));
  };
  if (father > 0) ascendant('FATHER', 'Father', 'পিতা'); else if (gf > 0) ascendant('GRANDFATHER', 'Grandfather', 'দাদা');

  let pgm = h.paternalGrandmother;
  if (father > 0 || h.mother > 0) { block('PATERNAL_GRANDMOTHER', h.paternalGrandmother, h.mother > 0 ? 'Excluded by mother' : 'Excluded by father', h.mother > 0 ? 'মাতা থাকায় বঞ্চিত' : 'পিতা থাকায় বঞ্চিত'); pgm = 0; }
  let mgm = h.maternalGrandmother;
  if (h.mother > 0) { block('MATERNAL_GRANDMOTHER', h.maternalGrandmother, 'Excluded by mother', 'মাতা থাকায় বঞ্চিত'); mgm = 0; }
  if (pgm + mgm > 0) {
    const each = r(1, 6).div(pgm + mgm);
    if (pgm > 0) entries.push(E('PATERNAL_GRANDMOTHER', 1, each, 'FIXED', 'Grandmothers share 1/6', 'দাদি-নানি মিলে ১/৬'));
    if (mgm > 0) entries.push(E('MATERNAL_GRANDMOTHER', 1, each, 'FIXED', 'Grandmothers share 1/6', 'দাদি-নানি মিলে ১/৬'));
  }

  if (sons > 0) {
    entries.push(E('SON', sons, Rational.ZERO, 'RESIDUARY', 'Residuary; a son takes twice a daughter (Qur\'an 4:11)', 'আসাবা; পুত্র কন্যার দ্বিগুণ পাবে (সূরা নিসা ৪:১১)', { weight: 2, residuary: true, group: 1 }));
    if (daughters > 0) entries.push(E('DAUGHTER', daughters, Rational.ZERO, 'RESIDUARY', 'Residuary with sons, half a son\'s share', 'পুত্রের সাথে আসাবা, পুত্রের অর্ধেক', { weight: 1, residuary: true, group: 1 }));
  } else if (daughters > 0) {
    entries.push(E('DAUGHTER', daughters, daughters === 1 ? r(1, 2) : r(2, 3), 'FIXED',
      daughters === 1 ? 'One daughter: 1/2 (Qur\'an 4:11)' : 'Two or more daughters share 2/3 (Qur\'an 4:11)',
      daughters === 1 ? 'একমাত্র কন্যা: ১/২ (সূরা নিসা ৪:১১)' : 'দুই বা ততোধিক কন্যা মিলে ২/৩ (সূরা নিসা ৪:১১)'));
  }
  if (sSons > 0) {
    entries.push(E('SONS_SON', sSons, Rational.ZERO, 'RESIDUARY', 'Residuary in place of son', 'পুত্রের অবর্তমানে আসাবা', { weight: 2, residuary: true, group: 2 }));
    if (sDaughters > 0) entries.push(E('SONS_DAUGHTER', sDaughters, Rational.ZERO, 'RESIDUARY', 'Residuary with son\'s son', 'পৌত্রের সাথে আসাবা', { weight: 1, residuary: true, group: 2 }));
  } else if (sDaughters > 0) {
    const share = daughters === 0 ? (sDaughters === 1 ? r(1, 2) : r(2, 3)) : r(1, 6);
    entries.push(E('SONS_DAUGHTER', sDaughters, share, 'FIXED',
      daughters === 1 ? "1/6 completing the daughters' 2/3" : "Take the daughter's share in her absence",
      daughters === 1 ? 'কন্যার সাথে ২/৩ পূর্ণ করতে ১/৬' : 'কন্যার অবর্তমানে কন্যার অংশ'));
  }

  const fullBlockedBy = maleDesc ? ['male descendant', 'পুত্র/পৌত্র'] : father > 0 ? ['father', 'পিতা'] : gf > 0 ? ['grandfather (Hanafi view)', 'দাদা (হানাফি মত)'] : null;
  let fullB = h.fullBrothers, fullS = h.fullSisters;
  if (fullBlockedBy) {
    block('FULL_BROTHER', fullB, `Excluded by ${fullBlockedBy[0]}`, `${fullBlockedBy[1]} থাকায় বঞ্চিত`);
    block('FULL_SISTER', fullS, `Excluded by ${fullBlockedBy[0]}`, `${fullBlockedBy[1]} থাকায় বঞ্চিত`);
    fullB = 0; fullS = 0;
  }
  let fullSisterWithDaughters = false, fullSistersFixed = 0;
  if (fullB > 0) {
    entries.push(E('FULL_BROTHER', fullB, Rational.ZERO, 'RESIDUARY', "Residuary; brother takes twice a sister (Qur'an 4:176)", 'আসাবা; ভাই বোনের দ্বিগুণ (সূরা নিসা ৪:১৭৬)', { weight: 2, residuary: true, group: 5 }));
    if (fullS > 0) entries.push(E('FULL_SISTER', fullS, Rational.ZERO, 'RESIDUARY', 'Residuary with full brother', 'আপন ভাইয়ের সাথে আসাবা', { weight: 1, residuary: true, group: 5 }));
  } else if (fullS > 0) {
    if (femaleDesc) {
      fullSisterWithDaughters = true;
      entries.push(E('FULL_SISTER', fullS, Rational.ZERO, 'RESIDUARY', "Residuary together with daughter(s) ('asaba ma'a al-ghayr)", "কন্যার সাথে আসাবা (আসাবা মা'আল গায়র)", { residuary: true, group: 5 }));
    } else {
      fullSistersFixed = fullS;
      entries.push(E('FULL_SISTER', fullS, fullS === 1 ? r(1, 2) : r(2, 3), 'FIXED',
        fullS === 1 ? "One full sister: 1/2 (Qur'an 4:176)" : "Two or more full sisters share 2/3 (Qur'an 4:176)",
        fullS === 1 ? 'একজন আপন বোন: ১/২ (সূরা নিসা ৪:১৭৬)' : 'দুই বা ততোধিক আপন বোন মিলে ২/৩ (সূরা নিসা ৪:১৭৬)'));
    }
  }
  const patBlock = fullBlockedBy ? [`Excluded by ${fullBlockedBy[0]}`, `${fullBlockedBy[1]} থাকায় বঞ্চিত`]
    : fullB > 0 ? ['Excluded by full brother', 'আপন ভাই থাকায় বঞ্চিত']
      : fullSisterWithDaughters ? ['Excluded by full sister who is residuary with daughters', 'কন্যার সাথে আসাবা আপন বোন থাকায় বঞ্চিত'] : null;
  let patB = h.paternalBrothers, patS = h.paternalSisters;
  if (patBlock) { block('PATERNAL_BROTHER', patB, ...patBlock); block('PATERNAL_SISTER', patS, ...patBlock); patB = 0; patS = 0; }
  let patSisterWithDaughters = false;
  if (patB > 0) {
    entries.push(E('PATERNAL_BROTHER', patB, Rational.ZERO, 'RESIDUARY', 'Residuary; brother takes twice a sister', 'আসাবা; ভাই বোনের দ্বিগুণ', { weight: 2, residuary: true, group: 6 }));
    if (patS > 0) entries.push(E('PATERNAL_SISTER', patS, Rational.ZERO, 'RESIDUARY', 'Residuary with consanguine brother', 'বৈমাত্রেয় ভাইয়ের সাথে আসাবা', { weight: 1, residuary: true, group: 6 }));
  } else if (patS > 0) {
    if (fullSistersFixed >= 2) block('PATERNAL_SISTER', patS, 'Excluded: full sisters took 2/3', 'আপন বোনেরা ২/৩ পাওয়ায় বঞ্চিত');
    else if (fullSistersFixed === 1) entries.push(E('PATERNAL_SISTER', patS, r(1, 6), 'FIXED', '1/6 completing 2/3 with the full sister', 'আপন বোনের সাথে ২/৩ পূর্ণ করতে ১/৬'));
    else if (femaleDesc) { patSisterWithDaughters = true; entries.push(E('PATERNAL_SISTER', patS, Rational.ZERO, 'RESIDUARY', 'Residuary together with daughter(s)', 'কন্যার সাথে আসাবা', { residuary: true, group: 6 })); }
    else entries.push(E('PATERNAL_SISTER', patS, patS === 1 ? r(1, 2) : r(2, 3), 'FIXED', patS === 1 ? 'One consanguine sister: 1/2' : 'Consanguine sisters share 2/3', patS === 1 ? 'একজন বৈমাত্রেয় বোন: ১/২' : 'বৈমাত্রেয় বোনেরা মিলে ২/৩'));
  }
  const ut = h.uterineBrothers + h.uterineSisters;
  if (ut > 0) {
    const reason = desc ? ['children', 'সন্তান'] : father > 0 ? ['father', 'পিতা'] : gf > 0 ? ['grandfather', 'দাদা'] : null;
    if (reason) {
      block('UTERINE_BROTHER', h.uterineBrothers, `Excluded by ${reason[0]}`, `${reason[1]} থাকায় বঞ্চিত`);
      block('UTERINE_SISTER', h.uterineSisters, `Excluded by ${reason[0]}`, `${reason[1]} থাকায় বঞ্চিত`);
    } else {
      const total = ut === 1 ? r(1, 6) : r(1, 3), per = total.div(ut);
      const en = ut === 1 ? "One uterine sibling: 1/6 (Qur'an 4:12)" : "Uterine siblings share 1/3 equally, male = female (Qur'an 4:12)";
      const bn = ut === 1 ? 'একজন বৈপিত্রেয় ভাই/বোন: ১/৬ (সূরা নিসা ৪:১২)' : 'বৈপিত্রেয় ভাই-বোনেরা সমানভাবে ১/৩ (সূরা নিসা ৪:১২)';
      if (h.uterineBrothers > 0) entries.push(E('UTERINE_BROTHER', h.uterineBrothers, per.times(h.uterineBrothers), 'FIXED', en, bn));
      if (h.uterineSisters > 0) entries.push(E('UTERINE_SISTER', h.uterineSisters, per.times(h.uterineSisters), 'FIXED', en, bn));
    }
  }
  let taken = maleDesc || maleAsc || fullB > 0 || patB > 0 || fullSisterWithDaughters || patSisterWithDaughters;
  for (const [t, c] of [['FULL_NEPHEW', h.fullNephews], ['PATERNAL_NEPHEW', h.paternalNephews], ['FULL_UNCLE', h.fullUncles], ['PATERNAL_UNCLE', h.paternalUncles], ['FULL_COUSIN', h.fullCousins], ['PATERNAL_COUSIN', h.paternalCousins]]) {
    if (c <= 0) continue;
    if (taken) block(t, c, 'Excluded by a nearer residuary', 'নিকটতর আসাবা থাকায় বঞ্চিত');
    else { entries.push(E(t, c, Rational.ZERO, 'RESIDUARY', 'Nearest male residuary', 'নিকটতম পুরুষ আসাবা', { residuary: true, group: 10 })); taken = true; }
  }

  let umariyyatain = false;
  const spouseEntry = entries.find((e) => e.spouse);
  if (motherEntry && father > 0 && spouseEntry && !desc && siblingsTotal < 2) {
    umariyyatain = true;
    motherEntry.share = Rational.ONE.minus(spouseEntry.share).div(3);
    stepsEn.push("Umariyyatain case: mother gets 1/3 of what remains after the spouse's share.");
    stepsBn.push('উমারিয়্যাতাইন মাসআলা: স্বামী/স্ত্রীর অংশের পর অবশিষ্টের ১/৩ মাতা পাবেন।');
  }
  const fixedSum = entries.reduce((a, e) => a.plus(e.share), Rational.ZERO);
  stepsEn.push(`Sum of fixed shares = ${fixedSum}`); stepsBn.push(`নির্ধারিত অংশের যোগফল = ${fixedSum}`);
  const residuaries = entries.filter((e) => e.residuary);
  let group = [];
  if (residuaries.length) {
    const isAsc = (e) => e.type === 'FATHER' || e.type === 'GRANDFATHER';
    const nonAsc = residuaries.filter((e) => !isAsc(e)), asc = residuaries.filter(isAsc);
    const minG = nonAsc.length ? Math.min(...nonAsc.map((x) => x.group)) : 0;
    if (nonAsc.some((e) => e.group >= 1 && e.group <= 2)) group = nonAsc.filter((e) => e.group === minG);
    else if (asc.length) group = asc;
    else group = nonAsc.filter((e) => e.group === minG);
  }
  let awl = false, radd = false;
  if (fixedSum.cmp(Rational.ONE) > 0) {
    awl = true;
    stepsEn.push(`'Awl: fixed shares exceed the estate, so every share is reduced proportionally (divided by ${fixedSum}).`);
    stepsBn.push(`আউল: নির্ধারিত অংশ সম্পত্তির চেয়ে বেশি, তাই সব অংশ আনুপাতিক হারে কমানো হয়েছে (${fixedSum} দিয়ে ভাগ)।`);
    entries.forEach((e) => { e.share = e.share.div(fixedSum); });
  } else if (group.length) {
    const residue = Rational.ONE.minus(fixedSum);
    stepsEn.push(`Residue ${residue} goes to the residuary heirs (${group.map((g) => HEIR[g.type][0]).join(', ')}).`);
    stepsBn.push(`অবশিষ্ট ${residue} আসাবা ওয়ারিশ পাবেন (${group.map((g) => HEIR[g.type][1]).join(', ')})।`);
    const units = group.reduce((a, e) => a + e.count * e.weight, 0);
    group.forEach((e) => { e.share = e.share.plus(residue.times(e.count * e.weight).div(units)); });
    if (residue.isZero()) group.filter((e) => e.basis === 'RESIDUARY').forEach((e) => {
      stepsEn.push(`${HEIR[e.type][0]}: nothing remains for the residuary.`); stepsBn.push(`${HEIR[e.type][1]}: আসাবার জন্য কিছু অবশিষ্ট নেই।`);
    });
  } else if (fixedSum.cmp(Rational.ONE) < 0) {
    const nonSpouse = entries.filter((e) => !e.spouse && e.share.sign() > 0);
    const remainder = Rational.ONE.minus(fixedSum);
    if (nonSpouse.length) {
      radd = true;
      const spouseTotal = entries.filter((e) => e.spouse).reduce((a, e) => a.plus(e.share), Rational.ZERO);
      const nsSum = nonSpouse.reduce((a, e) => a.plus(e.share), Rational.ZERO);
      const available = Rational.ONE.minus(spouseTotal);
      nonSpouse.forEach((e) => { e.share = e.share.div(nsSum).times(available); });
      stepsEn.push(`Radd: remainder ${remainder} is returned to the blood heirs in proportion to their shares (never to a spouse, Hanafi).`);
      stepsBn.push(`রদ: অবশিষ্ট ${remainder} রক্তসম্পর্কীয় ওয়ারিশদের মধ্যে তাদের অংশের অনুপাতে ফেরত দেওয়া হয়েছে (হানাফি মতে স্বামী/স্ত্রী রদ পান না)।`);
    } else if (entries.length) {
      radd = true;
      entries.filter((e) => e.spouse).forEach((e) => { e.share = e.share.plus(remainder); });
      unsupported.push('Only a spouse inherits. Classical Hanafi law gives the remainder to distant kindred (dhawil arham) before the spouse; this app gives it to the spouse as in later Hanafi practice. Consult a scholar or lawyer. / শুধু স্বামী/স্ত্রী ওয়ারিশ। ধ্রুপদী হানাফি মতে অবশিষ্টাংশ যাবিল আরহামের, পরবর্তী ফতোয়া অনুযায়ী এখানে স্বামী/স্ত্রীকে দেওয়া হয়েছে। আলেম বা আইনজীবীর পরামর্শ নিন।');
    }
  }
  if (!entries.length) unsupported.push('No supported heir. Distant kindred (dhawil arham) or the state may inherit; not supported. / সমর্থিত কোনো ওয়ারিশ নেই। যাবিল আরহাম বা রাষ্ট্র পেতে পারে; এটি সমর্থিত নয়।');

  const afterCharges = Decimal.max(est.gross.minus(est.funeral).minus(est.debts), 0);
  const maxBequest = afterCharges.div(3);
  const bequest = Decimal.max(Decimal.min(est.bequest, maxBequest), 0);
  if (est.bequest.gt(maxBequest)) unsupported.push("Bequest limited to one-third of the estate after funeral costs and debts; more needs heirs' consent. / অসিয়ত দাফন খরচ ও ঋণ বাদে সম্পত্তির ১/৩ পর্যন্ত সীমিত; বেশি হলে ওয়ারিশদের সম্মতি লাগবে।");
  const net = afterCharges.minus(bequest);
  const amount = (s) => net.times(s.toDecimal()).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const land = (s) => est.land.times(s.toDecimal()).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const S = (type, count, total, per, basis, en, bn, group = 0) => ({ type, count, total, perPerson: per, basis, en, bn, amountTotal: amount(total), amountPerPerson: amount(per), landTotal: land(total), landPerPerson: land(per), group });
  const out = [];
  for (const e of entries) {
    const per = e.share.div(e.count);
    if ((e.type === 'SON' || e.type === 'DAUGHTER') && pd.length) {
      const pdOfType = pd.filter((p) => p.isSon === (e.type === 'SON'));
      const living = e.count - pdOfType.length;
      if (living > 0) out.push(S(e.type, living, per.times(living), per, e.basis, e.en, e.bn, e.group));
      pdOfType.forEach((p, i) => {
        const units = p.sons * 2 + p.daughters;
        const label = p.isSon ? `predeceased son #${i + 1}` : `predeceased daughter #${i + 1}`;
        const labelBn = p.isSon ? `মৃত পুত্র #${i + 1}` : `মৃত কন্যা #${i + 1}`;
        if (p.sons > 0) { const each = per.times(2).div(units); out.push(S('PREDECEASED_CHILD_SON', p.sons, each.times(p.sons), each, 'PREDECEASED', `Sons of ${label} take their parent's share (MFLO s.4), 2:1`, `${labelBn}-এর পুত্র: পিতা/মাতার অংশ পাবে (ধারা ৪), ২:১`)); }
        if (p.daughters > 0) { const each = per.div(units); out.push(S('PREDECEASED_CHILD_DAUGHTER', p.daughters, each.times(p.daughters), each, 'PREDECEASED', `Daughters of ${label} take their parent's share (MFLO s.4), 2:1`, `${labelBn}-এর কন্যা: পিতা/মাতার অংশ পাবে (ধারা ৪), ২:১`)); }
      });
    } else out.push(S(e.type, e.count, e.share, per, e.basis, e.en, e.bn, e.group));
  }
  const common = out.filter((s) => s.perPerson.sign() > 0).map((s) => s.perPerson.d).reduce((a, b) => blcm(a, b), 1n);
  return {
    shares: out, blocked: blocked.map((b) => ({ type: b.type, count: b.count, en: b.en, bn: b.bn })),
    awl, radd, umariyyatain, commonDenominator: common, netEstate: net, bequestAllowed: bequest, stepsEn, stepsBn, unsupported,
  };
}
