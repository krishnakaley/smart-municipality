import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDue } from '../lib/dues.js';
import { Due } from '../lib/models.js';

const due = { title: 'House  tax ', type: 'property_tax', period: '2083/84', amount: '1500', dueDate: '2027-03-15' };

test('a due is tidied and only allowed fields are kept', () => {
  const data = parseDue({ ...due, status: 'paid', citizen: 'someone' });
  assert.deepEqual(Object.keys(data).sort(), ['amount', 'dueDate', 'period', 'title', 'type']);
  assert.equal(data.title, 'House tax');
  assert.equal(data.amount, 1500);
});

test('a bad due is rejected', () => {
  for (const bad of [
    { amount: '0' }, { amount: '-5' }, { amount: '1.5' }, { amount: ['5'] }, { type: 'fine' },
    { title: '  ' }, { title: 'x'.repeat(121) }, { period: 'x'.repeat(31) },
    { dueDate: '2027-02-30' }, { dueDate: 'soon' }, { dueDate: undefined },
  ]) assert.equal(parseDue({ ...due, ...bad }), null, JSON.stringify(bad));
});

test('duplicates are blocked by an index that ignores cancelled dues', () => {
  const [, options] = Due.schema.indexes().find(([, o]) => o.unique);
  assert.deepEqual(options.partialFilterExpression.status.$in, ['unpaid', 'paid']);
});
