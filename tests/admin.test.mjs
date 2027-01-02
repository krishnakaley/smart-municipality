import test from 'node:test';
import assert from 'node:assert/strict';
import { serviceChange, parse } from '../lib/admin.js';
import { Application, Service } from '../lib/models.js';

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

test('a service fee and processing time must be whole numbers, 0 or more', () => {
  const service = { name: 'n', description: 'd', requirements: 'r', department: 'Health' };
  const check = (extra) => parse.services({ ...service, ...extra }, ['Health']);
  assert.equal(check({}).fee, 0);
  assert.equal(check({ fee: '' }).fee, 0);
  assert.equal(check({ fee: '250' }).fee, 250);
  assert.equal(check({ processingDays: '' }).processingDays, null);
  assert.equal(check({ processingDays: '7' }).processingDays, 7);
  for (const bad of ['-1', '1.5', '1e3', 'abc', -1, 1.5, ['5'], {}]) {
    assert.equal(check({ fee: bad }), null, `fee ${bad}`);
    assert.equal(check({ processingDays: bad }), null, `days ${bad}`);
  }
  assert.equal(check({ eligibility: 'x'.repeat(501) }), null);
});

test('the database models also reject a bad fee', () => {
  for (const fee of [-1, 1.5]) {
    assert.ok(new Service({ name: 'n', department: 'd', fee }).validateSync()?.errors.fee);
    assert.ok(new Application({ fee }).validateSync()?.errors.fee);
  }
  assert.equal(new Service({ name: 'n', department: 'd', processingDays: null }).validateSync(), undefined);
});

test('the audit log shows a changed fee, and only a changed one', () => {
  assert.equal(serviceChange('Residence', 100, 150), 'Residence, fee Rs. 100 to Rs. 150');
  assert.equal(serviceChange('Residence', undefined, 50), 'Residence, fee Rs. 0 to Rs. 50');
  assert.equal(serviceChange('Residence', 100, 100), 'Residence');
  assert.equal(serviceChange('Residence', 100, undefined), 'Residence'); // retired or restored
});
