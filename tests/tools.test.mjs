import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS, CATEGORIES, TOOL_MAP } from '../js/tools/registry.js';
import { Inputs, Output, InputError, makeCtx } from '../js/tools/dsl.js';

const settings = { lang: 'en', digits: 'auto', grouping: 'lakh', precision: 2 };
const ctx = makeCtx(settings), ctxBn = makeCtx({ ...settings, lang: 'bn' });
const groupsFor = (fields, fill) => Object.fromEntries(fields.filter((f) => f.type === 'group').map((g) => [g.key,
  Array.from({ length: Math.max(g.rows, g.minRows) }, () => Object.fromEntries(g.sub.map((s) => [s.key, fill && s.type === 'number' ? fill : s.def])))]));
function run(t, values = {}, fill = null, c = ctx) {
  const vals = {};
  for (const f of t.fields) if (f.type !== 'group') vals[f.key] = fill && f.type === 'number' ? fill : f.def;
  Object.assign(vals, values);
  const o = new Output(); t.compute(c, new Inputs(t.fields, vals, groupsFor(t.fields, fill)), o); return o;
}

test('ids are unique and count matches the Android app', () => {
  assert.equal(TOOL_MAP.size, TOOLS.length);
  assert.ok(TOOLS.length >= 84, `only ${TOOLS.length} tools`);
});
test('every category has tools and every tool a known category', () => {
  for (const c of CATEGORIES) assert.ok(TOOLS.some((t) => t.cat === c.id), c.id);
  for (const t of TOOLS) assert.ok(CATEGORIES.some((c) => c.id === t.cat), t.id);
});
test('every form tool computes or raises a friendly InputError', () => {
  let computed = 0;
  for (const t of TOOLS.filter((x) => !x.custom)) for (const fill of [null, '10', '3']) for (const c of [ctx, ctxBn]) {
    try { const o = run(t, {}, fill, c); if (o.rows.length || o.tables.length) computed++; }
    catch (e) { assert.ok(e instanceof InputError, `${t.id} (fill ${fill}) threw ${e?.constructor?.name}: ${e?.message}`); assert.ok(e.bn); }
  }
  assert.ok(computed > 300, `computed ${computed}`);
});
test('EMI matches the Android result', () => {
  const o = run(TOOL_MAP.get('emi'), { p: '100000', r: '12', n: '12', nu: 'm' });
  assert.equal(o.rows[0].num, '8884.88');
});
test('land convert: 5 katha in decimal', () => {
  const o = run(TOOL_MAP.get('land_convert'), { v: '5', unit: 'katha' });
  assert.ok(o.rows.some((r) => r.num && r.num.startsWith('8.2644')), JSON.stringify(o.rows));
});
test('Bengali digits accepted and negative rejected in Bengali', () => {
  const o = run(TOOL_MAP.get('vat'), { amt: '১০০০', rate: '15', inc: 'false' });
  assert.equal(o.rows[1].num, '150');
  assert.throws(() => run(TOOL_MAP.get('vat'), { amt: '-5' }), (e) => e instanceof InputError && /ঋণাত্মক/.test(e.bn));
});
test('Faraid tool: husband + 1 son + 1 daughter', () => {
  const o = run(TOOL_MAP.get('faraid'), { gross: '120000', husband: '1', sons: '1', daughters: '1' });
  const tbl = o.tables[0];
  assert.ok(tbl.rows.some((r) => r[2] === '1/4'), JSON.stringify(tbl.rows));
  assert.ok(o.notes.length >= 2);
});
test('gold price: buying and selling', () => {
  const buy = run(TOOL_MAP.get('gold_price'), { mode: 'buy', wu: 'bhori', bhori: '1', price: '100000', making: '6' });
  assert.equal(buy.rows[0].num, '106000');
  const sell = run(TOOL_MAP.get('gold_price'), { mode: 'sell', wu: 'bhori', ana: '8', price: '100000', ded: '10' });
  assert.equal(sell.rows[0].num, '45000');
});
test('land registration: defaults and per-katha minimum', () => {
  assert.equal(run(TOOL_MAP.get('land_registration'), { value: '1000000', area: 'upa' }).rows[0].num, '75000');
  const m = run(TOOL_MAP.get('land_registration'), { value: '1000000', area: 'custom', src: '1', katha: '2', perKatha: '50000' });
  assert.equal(m.rows.find((r) => r.en.startsWith('Source tax')).num, '100000');
});
