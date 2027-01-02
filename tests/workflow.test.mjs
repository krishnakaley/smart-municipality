import test from 'node:test';
import assert from 'node:assert/strict';
import { canRate, nextStatuses, parseRating, scope } from '../lib/workflow.js';

test('only the department head can approve', () => {
  assert.ok(nextStatuses('recommended', 'department_head').includes('approved'));
  assert.deepEqual(nextStatuses('recommended', 'employee'), []);
});
test('review cannot be skipped and final states stay final', () => {
  assert.ok(!nextStatuses('submitted', 'department_head').includes('approved'));
  for (const role of ['citizen', 'employee', 'department_head']) assert.deepEqual(nextStatuses('approved', role), []);
});
test('records are limited to the owner or department', () => {
  assert.deepEqual(scope({ role: 'citizen', _id: 1 }), { citizen: 1 });
  assert.deepEqual(scope({ role: 'employee', department: 'A' }), { department: 'A' });
});

test('only the owner rates a decided application, once', () => {
  const owner = { _id: 'a', role: 'citizen' };
  const decided = { citizen: 'a', status: 'approved' };
  assert.equal(canRate(decided, owner), true);
  assert.equal(canRate({ ...decided, status: 'rejected' }, owner), true);
  assert.equal(canRate({ ...decided, citizen: { _id: 'a' } }, owner), true); // populated
  for (const status of ['submitted', 'under_review', 'recommended', 'withdrawn'])
    assert.equal(canRate({ ...decided, status }, owner), false);
  assert.equal(canRate({ ...decided, rating: 4 }, owner), false);
  assert.equal(canRate(decided, { _id: 'b', role: 'citizen' }), false);
  assert.equal(canRate(decided, { _id: 'a', role: 'department_head' }), false);
});

test('a rating is a whole number from 1 to 5', () => {
  assert.deepEqual([parseRating('1'), parseRating(5)], [1, 5]);
  for (const bad of [0, 6, 2.5, '', ' 3', true, null, ['3']]) assert.equal(parseRating(bad), null);
});
