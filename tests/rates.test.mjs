import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseGold } from '../scripts/update-rates.mjs';

const sample = '<p>শুক্রবার, ১১ ডিসেম্বর ২০২৬ তারিখে বাজুস নির্ধারিত ১ ভরি সোনার দাম: ২২ ক্যারেট ২০৪,১৭৮ টাকা, ২১ ক্যারেট ১৯৫,০২২ টাকা, ১৮ ক্যারেট ১৬৭,৪৯৫ টাকা এবং সনাতন পদ্ধতির ১৩৯,৪৫৬ টাকা।</p>';
test('gold page parser reads date and four prices', () => {
  const g = parseGold(sample);
  assert.deepEqual({ ...g, silver22: undefined }, { date: '2026-12-11', k22: 204178, k21: 195022, k18: 167495, trad: 139456, silver22: undefined });
});
test('gold page parser rejects unknown formats and impossible orders', () => {
  assert.equal(parseGold('<p>nothing here</p>'), null);
  assert.equal(parseGold(sample.replace('১৯৫,০২২', '২৯৫,০২২')), null);
});
