import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize, summarizeApplications, summarizeCollections } from '../lib/reports.js';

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

test('applications are counted by department and status, with the average rating', () => {
  const data = summarizeApplications([
    { department: 'Registration', status: 'approved', rating: 5 },
    { department: 'Registration', status: 'rejected', rating: 2 },
    { department: 'Revenue', status: 'submitted' },
  ]);
  assert.deepEqual([data.total, data.rating, data.rated], [3, 3.5, 2]);
  assert.deepEqual(data.departments[0], { name: 'Registration', total: 2, statuses: { approved: 1, rejected: 1 } });
});

test('collections add up paid payments by type', () => {
  const data = summarizeCollections([
    { itemType: 'application', amount: 100, status: 'paid' },
    { itemType: 'due', item: 'd1', amount: 900, status: 'paid' },
    { itemType: 'due', item: 'd2', amount: 500, status: 'pending' },
  ], new Map([['d1', 'property_tax']]));
  assert.equal(data.total, 1000);
  assert.deepEqual(data.types, [{ type: 'property_tax', amount: 900 }, { type: 'application_fee', amount: 100 }]);
});
