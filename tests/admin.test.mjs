import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../lib/admin.js';

test('an admin form cannot create another administrator', () => {
  const staff = { name: 'A', email: 'a@demo.test', password: 'longenough', department: 'Sanitation' };
  assert.ok(parse.users({ ...staff, role: 'employee' }, ['Sanitation']));
  assert.equal(parse.users({ ...staff, role: 'municipal_admin' }, ['Sanitation']), null);
});

test('staff and services can only use an active department', () => {
  const staff = { name: 'A', email: 'a@demo.test', password: 'longenough', role: 'employee', department: 'Health' };
  assert.equal(parse.users(staff, ['Sanitation']), null);
  assert.ok(parse.users(staff, ['Health']));
  const service = { name: 'n', description: 'd', requirements: 'r', department: 'Health' };
  assert.equal(parse.services(service, []), null);
});

test('department names are tidied and limited', () => {
  assert.deepEqual(parse.departments({ name: '  Public   Health ' }), { name: 'Public Health' });
  for (const name of ['', '   ', 'x'.repeat(61), undefined]) assert.equal(parse.departments({ name }), null);
});
