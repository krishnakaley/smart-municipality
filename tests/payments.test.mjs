import test from 'node:test';
import assert from 'node:assert/strict';
import { newReference, payable } from '../lib/payments.js';
import { Payment } from '../lib/models.js';

test('the amount comes from the stored record', () => {
  assert.deepEqual(payable('due', { status: 'unpaid', amount: 900 }), { amount: 900 });
  assert.deepEqual(payable('application', { status: 'submitted', fee: 150 }), { amount: 150 });
});

test('things that cannot be paid are refused', () => {
  for (const [type, item] of [
    ['due', { status: 'paid', amount: 5 }],
    ['due', { status: 'cancelled', amount: 5 }],
    ['application', { status: 'submitted', fee: 0 }],
    ['application', { status: 'withdrawn', fee: 5 }],
    ['application', { status: 'rejected', fee: 5 }],
    ['application', { status: 'approved', fee: 5, feePaidAt: new Date() }],
    ['application', null],
    ['other', { fee: 5 }],
  ]) assert.ok(payable(type, item).error, `${type} ${JSON.stringify(item)}`);
});

test('references are labelled and unique, and each record has one payment', () => {
  assert.match(newReference(new Date('2027-05-01')), /^MOCK-2027-[0-9A-F]{10}$/);
  assert.notEqual(newReference(), newReference());
  assert.ok(Payment.schema.indexes().some(([keys, o]) => keys.itemType && keys.item && o.unique));
});
