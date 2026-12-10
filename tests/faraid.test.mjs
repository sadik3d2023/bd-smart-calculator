import test from 'node:test';
import assert from 'node:assert/strict';
import { Rational } from '../js/engine/core.js';
import { calculate } from '../js/engine/faraid.js';
const r = (n, d) => new Rational(BigInt(n), BigInt(d));
const calc = (h, e) => calculate(h, e);
const total = (x, t) => x.shares.filter((s) => s.type === t).reduce((a, s) => a.plus(s.total), Rational.ZERO);
const per = (x, t) => x.shares.find((s) => s.type === t).perPerson;
const whole = (x) => assert.equal(x.shares.reduce((a, s) => a.plus(s.total), Rational.ZERO).toString(), '1');
const blocked = (x, t) => x.blocked.some((b) => b.type === t);
const eqR = (a, b) => assert.equal(b.toString(), a.toString());

test('faraid husbandSonDaughter', () => {
        const x = calc({husband: 1, sons: 1, daughters: 1})
        eqR(r(1, 4), total(x, 'HUSBAND')); eqR(r(1, 2), total(x, 'SON')); eqR(r(1, 4), total(x, 'DAUGHTER')); whole(x)
});
test('faraid wifeParentsSon', () => {
        const x = calc({wives: 1, father: 1, mother: 1, sons: 1})
        eqR(r(1, 8), total(x, 'WIFE')); eqR(r(1, 6), total(x, 'FATHER')); eqR(r(1, 6), total(x, 'MOTHER')); eqR(r(13, 24), total(x, 'SON')); whole(x)
});
test('faraid awlHusbandTwoSisters', () => {
        const x = calc({husband: 1, fullSisters: 2})
        assert.ok(x.awl); eqR(r(3, 7), total(x, 'HUSBAND')); eqR(r(4, 7), total(x, 'FULL_SISTER')); eqR(r(2, 7), per(x, 'FULL_SISTER')); whole(x)
});
test('faraid awlToTen', () => {
        const x = calc({husband: 1, mother: 1, fullSisters: 2, uterineBrothers: 1, uterineSisters: 1})
        eqR(r(3, 10), total(x, 'HUSBAND')); eqR(r(1, 10), total(x, 'MOTHER')); eqR(r(4, 10), total(x, 'FULL_SISTER'))
        eqR(r(1, 10), total(x, 'UTERINE_BROTHER')); eqR(r(1, 10), total(x, 'UTERINE_SISTER')); whole(x)
});
test('faraid minbariyya', () => {
        const x = calc({wives: 1, daughters: 2, father: 1, mother: 1})
        assert.ok(x.awl); eqR(r(1, 9), total(x, 'WIFE')); eqR(r(16, 27), total(x, 'DAUGHTER')); eqR(r(4, 27), total(x, 'FATHER')); whole(x)
});
test('faraid umariyyatainHusband', () => {
        const x = calc({husband: 1, father: 1, mother: 1})
        assert.ok(x.umariyyatain); eqR(r(1, 2), total(x, 'HUSBAND')); eqR(r(1, 6), total(x, 'MOTHER')); eqR(r(1, 3), total(x, 'FATHER')); whole(x)
});
test('faraid umariyyatainWife', () => {
        const x = calc({wives: 1, father: 1, mother: 1})
        eqR(r(1, 4), total(x, 'WIFE')); eqR(r(1, 4), total(x, 'MOTHER')); eqR(r(1, 2), total(x, 'FATHER')); whole(x)
});
test('faraid raddMotherDaughter', () => {
        const x = calc({mother: 1, daughters: 1})
        assert.ok(x.radd); eqR(r(1, 4), total(x, 'MOTHER')); eqR(r(3, 4), total(x, 'DAUGHTER')); whole(x)
});
test('faraid raddNotToSpouse', () => {
        const x = calc({wives: 1, daughters: 1})
        eqR(r(1, 8), total(x, 'WIFE')); eqR(r(7, 8), total(x, 'DAUGHTER')); whole(x)
});
test('faraid sisterResiduaryWithDaughters', () => {
        const x = calc({daughters: 1, sonsDaughters: 1, fullSisters: 1})
        eqR(r(1, 2), total(x, 'DAUGHTER')); eqR(r(1, 6), total(x, 'SONS_DAUGHTER')); eqR(r(1, 3), total(x, 'FULL_SISTER')); whole(x)
});
test('faraid fatherBlocksSiblings', () => {
        const x = calc({father: 1, mother: 1, fullBrothers: 2})
        eqR(r(1, 6), total(x, 'MOTHER')); eqR(r(5, 6), total(x, 'FATHER')); assert.ok(blocked(x, 'FULL_BROTHER')); whole(x)
});
test('faraid fatherFixedPlusResidue', () => {
        const x = calc({daughters: 2, father: 1})
        eqR(r(2, 3), total(x, 'DAUGHTER')); eqR(r(1, 3), total(x, 'FATHER')); whole(x)
});
test('faraid wifeThreeSons', () => {
        const x = calc({wives: 1, sons: 3})
        eqR(r(7, 24), per(x, 'SON')); whole(x)
});
test('faraid twoWivesShare', () => {
        const x = calc({wives: 2, sons: 1})
        eqR(r(1, 16), per(x, 'WIFE')); whole(x)
});
test('faraid grandmotherWithSon', () => {
        const x = calc({maternalGrandmother: 1, sons: 1})
        eqR(r(1, 6), total(x, 'MATERNAL_GRANDMOTHER')); eqR(r(5, 6), total(x, 'SON')); whole(x)
        assert.ok(blocked(calc({mother: 1, maternalGrandmother: 1, sons: 1}), 'MATERNAL_GRANDMOTHER'))
});
test('faraid husbandBrotherSister', () => {
        const x = calc({husband: 1, fullBrothers: 1, fullSisters: 1})
        eqR(r(1, 2), total(x, 'HUSBAND')); eqR(r(1, 3), total(x, 'FULL_BROTHER')); eqR(r(1, 6), total(x, 'FULL_SISTER')); whole(x)
});
test('faraid fullAndConsanguineSisterRadd', () => {
        const x = calc({fullSisters: 1, paternalSisters: 1})
        eqR(r(3, 4), total(x, 'FULL_SISTER')); eqR(r(1, 4), total(x, 'PATERNAL_SISTER')); whole(x)
});
test('faraid twoFullSistersBlockConsanguineSister', () => {
        const x = calc({fullSisters: 2, paternalSisters: 1, fullUncles: 1})
        assert.ok(blocked(x, 'PATERNAL_SISTER')); eqR(r(2, 3), total(x, 'FULL_SISTER')); eqR(r(1, 3), total(x, 'FULL_UNCLE')); whole(x)
});
test('faraid motherAndUterineRadd', () => {
        const x = calc({mother: 1, uterineBrothers: 1, uterineSisters: 1})
        eqR(r(1, 3), total(x, 'MOTHER')); eqR(r(1, 3), total(x, 'UTERINE_BROTHER')); eqR(r(1, 3), total(x, 'UTERINE_SISTER')); whole(x)
});
test('faraid himariyyaHanafiNoSharing', () => {
        
        const x = calc({husband: 1, mother: 1, uterineBrothers: 2, fullBrothers: 1})
        eqR(Rational.ZERO, total(x, 'FULL_BROTHER')); eqR(r(1, 3), total(x, 'UTERINE_BROTHER')); whole(x)
});
test('faraid sonsDaughtersBlockedByTwoDaughters', () => {
        const x = calc({daughters: 2, sonsDaughters: 2, fullBrothers: 1})
        assert.ok(blocked(x, 'SONS_DAUGHTER')); eqR(r(1, 3), total(x, 'FULL_BROTHER')); whole(x)
});
test('faraid sonsSonRescuesSonsDaughter', () => {
        const x = calc({daughters: 2, sonsSons: 1, sonsDaughters: 1})
        eqR(r(2, 3), total(x, 'DAUGHTER')); eqR(r(2, 9), total(x, 'SONS_SON')); eqR(r(1, 9), total(x, 'SONS_DAUGHTER')); whole(x)
});
test('faraid grandfatherInPlaceOfFather', () => {
        const x = calc({grandfather: 1, mother: 1, sons: 1})
        eqR(r(1, 6), total(x, 'GRANDFATHER')); whole(x)
        assert.ok(blocked(calc({father: 1, grandfather: 1}), 'GRANDFATHER'))
});
test('faraid nearestResiduaryOnly', () => {
        const x = calc({wives: 1, fullNephews: 1, fullUncles: 2})
        eqR(r(3, 4), total(x, 'FULL_NEPHEW')); assert.ok(blocked(x, 'FULL_UNCLE')); whole(x)
});
test('faraid spouseOnlyFlagged', () => {
        const x = calc({wives: 1})
        eqR(Rational.ONE, total(x, 'WIFE')); assert.ok(x.unsupported.length > 0)
});
test('faraid predeceasedSonMflo', () => {
  const x = calc({ sons: 1, predeceasedChildren: [{ isSon: true, sons: 1, daughters: 1 }] });
  eqR(r(1, 2), total(x, 'SON')); eqR(r(1, 3), total(x, 'PREDECEASED_CHILD_SON')); eqR(r(1, 6), total(x, 'PREDECEASED_CHILD_DAUGHTER')); whole(x);
});
test('faraid estateDeductionsAndBequestCap', () => {
  const x = calc({ sons: 1 }, { gross: 1200000, debts: 200000, bequest: 500000 });
  assert.equal(x.netEstate.toFixed(2), '666666.67'); assert.ok(x.unsupported.length > 0);
  assert.equal(x.shares[0].amountTotal.toFixed(2), '666666.67');
});
test('faraid invalidInputs', () => {
  assert.throws(() => calc({ husband: 1, wives: 1 })); assert.throws(() => calc({ wives: 5 })); assert.throws(() => calc({ sons: -1 }));
});
