import test from 'node:test';
import assert from 'node:assert/strict';
import { recipients } from '../lib/activity.js';

const record = { trackingNo: 'C-1', citizen: 'cit', assignee: 'emp' };

test('the person making a change is not notified', () => {
  assert.deepEqual(recipients('complaint', record, 'assigned', 'head').map((n) => n.user), ['cit', 'emp']);
  assert.deepEqual(recipients('complaint', record, 'resolved', 'emp').map((n) => n.user), ['cit']);
  assert.deepEqual(recipients('complaint', record, 'reopened', 'cit').map((n) => n.user), ['emp']);
  assert.deepEqual(recipients('application', record, 'submitted', 'cit'), []);
});
