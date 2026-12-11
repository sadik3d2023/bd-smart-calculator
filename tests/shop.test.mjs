import test from 'node:test';
import assert from 'node:assert/strict';
import { bill, averageCost, summary, supplierBalance, isLow, walletBalances } from '../js/engine/shop.js';

test('bill with taka discount and part payment', () => {
  const b = bill([{ qty: '2', price: '55.50' }, { qty: '1.5', price: '120' }], '11', false, '200');
  assert.equal(b.subtotal.toFixed(2), '291.00'); assert.equal(b.total.toFixed(2), '280.00');
  assert.equal(b.due.toFixed(2), '80.00'); assert.equal(b.change.toFixed(2), '0.00');
});
test('percent discount and change', () => {
  const b = bill([{ qty: '4', price: '250' }], '10', true, '1000');
  assert.equal(b.total.toFixed(2), '900.00'); assert.equal(b.change.toFixed(2), '100.00'); assert.equal(b.paid.toFixed(2), '900.00');
});
test('average cost', () => {
  assert.equal(averageCost('10', '50', '10', '60').toFixed(), '55');
  assert.equal(averageCost('-2', '50', '5', '70').toFixed(), '70');
});
test('profit summary', () => {
  const s = summary([{ total: '900', discount: '100', paid: '600', items: [{ qty: '4', price: '250', cost: '180' }] }], [{ amount: '50' }, { amount: '30' }], [{ total: '1800', paid: '1000' }]);
  assert.equal(s.cogs.toFixed(2), '720.00'); assert.equal(s.net.toFixed(2), '100.00'); assert.equal(s.dueGiven.toFixed(), '300');
});
test('supplier balance, low stock, wallets', () => {
  assert.equal(supplierBalance([{ type: 'opening', amount: '200' }, { type: 'purchase', amount: '1000' }, { type: 'payment', amount: '500' }]).toFixed(), '700');
  assert.ok(isLow('3', '5')); assert.ok(!isLow('3', ''));
  const m = walletBalances([{ type: 'income', amount: '30000', account: 'bank' }, { type: 'transfer', amount: '5000', account: 'bank', toAccount: 'bkash' }, { type: 'expense', amount: '1200', account: 'bkash' }, { type: 'expense', amount: '300' }]);
  assert.equal(m.get('bank').toFixed(), '25000'); assert.equal(m.get('bkash').toFixed(), '3800'); assert.equal(m.get('cash').toFixed(), '-300');
});
