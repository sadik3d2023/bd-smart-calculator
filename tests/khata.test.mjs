import { test } from 'node:test';
import assert from 'node:assert/strict';
import { khataBalance, waNumber, reminderText } from '../js/engine/khata.js';

test('due book balance: credit adds, payment subtracts', () => {
  assert.equal(khataBalance([{ type: 'credit', amount: '500' }, { type: 'payment', amount: '200' }, { type: 'credit', amount: '50' }]).toFixed(), '350');
  assert.equal(khataBalance([]).toFixed(), '0');
});
test('WhatsApp numbers match the Android helper', () => {
  assert.equal(waNumber('01712-345678'), '8801712345678');
  assert.equal(waNumber('০১৭১২৩৪৫৬৭৮'), '8801712345678');
  assert.equal(waNumber('+880 1712 345678'), '8801712345678');
  assert.equal(waNumber('12345'), null);
});
test('reminder text names the shop, with a fallback', () => {
  assert.ok(reminderText('Karim', '৳500', 'Rahim Store', true).includes('Rahim Store'));
  assert.ok(reminderText('Karim', '৳500', '', true).includes('আমাদের দোকান'));
});
