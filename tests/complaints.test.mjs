import test from 'node:test';
import assert from 'node:assert/strict';
import { complaintActions, complaintScope } from '../lib/complaints.js';

test('only the citizen closes, and only after resolution', () => {
  assert.ok(complaintActions('resolved', 'citizen').includes('closed'));
  assert.deepEqual(complaintActions('resolved', 'employee'), []);
  assert.deepEqual(complaintActions('in_progress', 'citizen'), []);
});
test('employees see only their assigned complaints', () => {
  assert.deepEqual(complaintScope({ role: 'employee', department: 'A', _id: 2 }), { department: 'A', assignee: 2 });
});
