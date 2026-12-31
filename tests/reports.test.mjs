import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../lib/reports.js';

const at = (day) => new Date(Date.UTC(2026, 0, day));
const c = (status, filed, resolved, extra) => ({
  status, createdAt: at(filed), category: 'Garbage', ward: 2,
  history: resolved ? [{ to: 'resolved', at: at(resolved) }] : [], ...extra,
});

test('report counts open, overdue, resolution time and ratings', () => {
  const data = summarize([
    c('closed', 1, 3, { rating: 4 }),
    c('resolved', 1, 5),
    c('reopened', 1, 2), // reopened work is open again and not counted as resolved
    c('submitted', 19),
  ], at(20));
  assert.deepEqual([data.total, data.open, data.overdue, data.days, data.rating], [4, 2, 1, 3, 4]);
  assert.equal(data.wards[0].total, 4);
});
test('an empty report has no averages', () => {
  const data = summarize([]);
  assert.deepEqual([data.total, data.days, data.rating], [0, null, null]);
});
