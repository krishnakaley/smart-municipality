import test from 'node:test';
import assert from 'node:assert/strict';
import { nextStatuses, scope } from '../lib/workflow.js';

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
