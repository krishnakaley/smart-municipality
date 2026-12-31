import test from 'node:test';
import assert from 'node:assert/strict';
import { APPLICATION_STATUSES as S, PAGE_SIZE, parseQueue } from '../lib/queue.js';

test('staff see open work oldest first', () => {
  const queue = parseQueue({}, S, true);
  assert.deepEqual(queue.filter, { status: { $in: S.open } });
  assert.equal(queue.sort.createdAt, 1);
  assert.equal(parseQueue({ status: 'done' }, S, true).sort.createdAt, -1);
});
test('address bar values cannot inject a query', () => {
  const queue = parseQueue({ status: { $ne: null }, q: '.*(', page: '-4' }, S, true);
  assert.equal(queue.view, 'open');
  assert.equal(queue.filter.trackingNo.$regex, '\\.\\*\\(');
  assert.equal(queue.page, 1);
  assert.equal(parseQueue({ page: '3' }, S).skip, 2 * PAGE_SIZE);
});
