// Needs a running server on a THROWAWAY database. See README.
import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Application, AuditEntry, Complaint, Department, Due, LoginAttempt, Notification, Payment, Service, Suggestion, User } from '../lib/models.js';

const { TEST_BASE_URL: base, TEST_MONGODB_URI: uri } = process.env;

function browser() {
  const jar = {};
  return async (path, options = {}) => {
    const response = await fetch(base + path, {
      redirect: 'manual', ...options,
      headers: { origin: base, cookie: Object.entries(jar).map((c) => c.join('=')).join('; '), ...options.headers },
    });
    for (const line of response.headers.getSetCookie()) {
      const [name, ...value] = line.split(';')[0].split('=');
      jar[name] = value.join('=');
    }
    return response;
  };
}

async function login(email, password) {
  const get = browser();
  const { csrfToken } = await (await get('/api/auth/csrf')).json();
  const response = await get('/api/auth/callback/credentials', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ csrfToken, email, password, json: 'true' }),
  });
  const session = await (await get('/api/auth/session')).json();
  return { get, ok: Boolean(session.user?.id), url: (await response.json()).url };
}

test('running application', { skip: !base || !uri }, async (t) => {
  await mongoose.connect(uri, { dbName: 'municipality_test' });
  t.after(() => mongoose.disconnect());
  await Promise.all([Application, Complaint, Department, LoginAttempt, Service, User].map((m) => m.deleteMany({})));
  await Promise.all([Application, LoginAttempt].map((m) => m.init()));
  const password = 'password123';
  const hashed = await bcrypt.hash(password, 4);
  const person = (email, role) => User.create({ name: email, email, role, department: 'Registration', password: hashed });
  const citizen = await person('citizen@test.local', 'citizen');
  await person('staff@test.local', 'employee');
  const service = await Service.create({ name: 'Test service', department: 'Registration', fee: 150 });

  await t.test('parallel submissions create one application', async () => {
    const { get } = await login('citizen@test.local', password);
    const send = () => get('/api/applications', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serviceId: String(service._id), details: 'x', fee: 1 }),
    });
    const statuses = (await Promise.all(Array.from({ length: 10 }, send))).map((r) => r.status);
    assert.equal(statuses.filter((s) => s === 201).length, 1);
    assert.equal(statuses.filter((s) => s === 409).length, 9);
    assert.equal(await Application.countDocuments(), 1);
    assert.equal((await Application.findOne()).fee, 150); // the client's amount is ignored
  });

  await t.test('the oldest of 45 waiting applications is on page 1', async () => {
    await Application.deleteMany({});
    await Application.collection.insertMany(Array.from({ length: 45 }, (_, i) => ({
      trackingNo: `T-${String(i).padStart(3, '0')}-Q`, citizen: citizen._id, service: new mongoose.Types.ObjectId(),
      department: 'Registration', details: 'd', status: 'submitted', history: [], documents: [],
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
    })));
    const { get } = await login('staff@test.local', password);
    const page = async (query) => new Set((await (await get('/dashboard' + query)).text()).match(/T-\d{3}-Q/g));
    const first = await page('');
    assert.equal(first.size, 20);
    assert.ok(first.has('T-000-Q'));
    assert.ok((await page('?page=3')).has('T-044-Q'));
    assert.deepEqual([...(await page('?q=t-033'))], ['T-033-Q']);
  });

  await t.test('guessing is blocked, even for the right password', async () => {
    await LoginAttempt.deleteMany({});
    await Promise.all(Array.from({ length: 12 }, () => login('staff@test.local', 'wrong-password')));
    const after = await login('staff@test.local', password);
    assert.equal(after.ok, false);
    assert.match(after.url, /TOO_MANY_ATTEMPTS/);
    assert.equal((await login('citizen@test.local', password)).ok, true);
  });

  await t.test('only heads and the administrator see the report', async () => {
    await person('head@test.local', 'department_head');
    await LoginAttempt.deleteMany({});
    for (const [email, status] of [['citizen', 307], ['staff', 307], ['head', 200]]) {
      const { get } = await login(`${email}@test.local`, password);
      assert.equal((await get('/reports')).status, status, email);
    }
  });

  await t.test('a status change notifies the citizen and is logged', async () => {
    await Promise.all([Notification, AuditEntry, LoginAttempt].map((m) => m.deleteMany({})));
    const { _id } = await Application.findOne({ trackingNo: 'T-000-Q' });
    const staff = await login('staff@test.local', password);
    const change = await staff.get(`/api/applications/${_id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to: 'under_review' }),
    });
    assert.equal(change.status, 200);
    assert.equal(await AuditEntry.countDocuments({ target: 'T-000-Q' }), 1);
    assert.equal(await Notification.countDocuments({ user: citizen._id, read: false }), 1);
    const mine = await login('citizen@test.local', password);
    assert.match(await (await mine.get('/notifications')).text(), /T-000-Q is now under review/);
    await mine.get('/api/notifications', { method: 'PATCH' });
    assert.equal(await Notification.countDocuments({ read: false }), 0);
    assert.equal((await staff.get('/audit')).status, 307);
  });

  await t.test('a new complaint is logged and reaches the department head', async () => {
    await Promise.all([Notification, AuditEntry, LoginAttempt].map((m) => m.deleteMany({})));
    const head = await person('infra@test.local', 'department_head');
    await User.updateOne({ _id: head._id }, { department: 'Infrastructure' });
    const { get } = await login('citizen@test.local', password);
    const filed = await get('/api/complaints', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: 'Drainage', ward: 2, location: 'x', description: 'x' }),
    });
    assert.equal(filed.status, 201);
    assert.equal(await Notification.countDocuments({ user: head._id }), 1);
    assert.equal(await AuditEntry.countDocuments({ action: 'complaint filed' }), 1);
  });

  await t.test('support counts once and a reply reaches supporters', async () => {
    await Promise.all([Suggestion, Notification, LoginAttempt].map((m) => m.deleteMany({})));
    await person('admin@test.local', 'municipal_admin');
    const mine = await login('citizen@test.local', password);
    const json = (who, path, method, body) =>
      who.get(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal((await json(mine, '/api/suggestions', 'POST', { title: 'T', body: 'B' })).status, 201);
    const path = `/api/suggestions/${(await Suggestion.findOne())._id}`;
    await json(mine, path, 'PATCH', { support: 'true' });
    assert.equal((await Suggestion.findOne()).supporters.length, 1);
    const reply = { status: 'accepted', response: 'ok' };
    assert.equal((await json(mine, path, 'PATCH', reply)).status, 400);
    const admin = await login('admin@test.local', password);
    assert.equal((await json(admin, path, 'PATCH', reply)).status, 200);
    assert.equal(await Notification.countDocuments({ user: citizen._id }), 1);
    assert.equal((await json(mine, path, 'PATCH', { support: 'false' })).status, 409);
  });

  await t.test('a ward alert reaches only that ward, and a profile cannot change the role', async () => {
    await Promise.all([Notification, LoginAttempt].map((m) => m.deleteMany({})));
    const other = await person('other@test.local', 'citizen');
    await User.updateOne({ _id: other._id }, { ward: 9 });
    const json = (who, path, method, body) =>
      who.get(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const mine = await login('citizen@test.local', password);
    assert.equal((await json(mine, '/api/profile', 'PATCH', { name: 'C', ward: 3, role: 'municipal_admin' })).status, 200);
    assert.equal((await User.findById(citizen._id)).role, 'citizen');
    const admin = await login('admin@test.local', password);
    const alert = { title: 'Water cut', body: 'b', category: 'Emergency', ward: '3' };
    assert.equal((await json(admin, '/api/admin/notices', 'POST', alert)).status, 201);
    assert.equal(await Notification.countDocuments({ user: citizen._id }), 1);
    assert.equal(await Notification.countDocuments({ user: other._id }), 0);
  });

  await t.test('suggestions: limit holds, popular ones stay first, hidden ones disappear', async () => {
    await Promise.all([Suggestion, LoginAttempt].map((m) => m.deleteMany({})));
    const json = (who, path, method, body) =>
      who.get(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const mine = await login('citizen@test.local', password);
    const sent = await Promise.all(Array.from({ length: 20 }, () => json(mine, '/api/suggestions', 'POST', { title: 't', body: 'b' })));
    assert.equal(sent.filter((r) => r.status === 201).length, 5);
    const old = await Suggestion.create({
      title: 'OLD-POPULAR', body: 'b', author: citizen._id,
      supporters: [citizen._id, service._id], createdAt: new Date('2020-01-01'),
    });
    await Suggestion.insertMany(Array.from({ length: 100 }, () => ({ title: 'n', body: 'b', author: citizen._id })));
    const shown = async (who) => (await (await who.get('/suggestions')).text()).includes('OLD-POPULAR');
    assert.ok(await shown(mine));
    const path = `/api/suggestions/${old._id}`;
    assert.equal((await json(mine, path, 'PATCH', { hidden: 'true' })).status, 400);
    const admin = await login('admin@test.local', password);
    assert.equal((await json(admin, path, 'PATCH', { hidden: 'true' })).status, 200);
    assert.equal(await shown(mine), false);
    assert.ok(await shown(admin));
    assert.equal((await json(mine, path, 'PATCH', { support: 'true' })).status, 409);
  });

  await t.test('transfer, password change and retired services', async () => {
    await LoginAttempt.deleteMany({});
    const json = (who, path, method, body) =>
      who.get(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const complaint = await Complaint.create({
      trackingNo: `X-${Date.now()}`, citizen: citizen._id, category: 'Other', department: 'Registration', ward: 1, location: 'x', description: 'x',
    });
    const head = await login('head@test.local', password);
    const move = `/api/complaints/${complaint._id}/transfer`;
    assert.equal((await json(head, move, 'POST', { department: 'Sanitation', remarks: 'waste' })).status, 200);
    assert.equal((await Complaint.findById(complaint._id)).department, 'Sanitation');
    assert.equal((await json(head, move, 'POST', { department: 'Infrastructure', remarks: 'x' })).status, 409);

    const admin = await login('admin@test.local', password);
    assert.equal((await json(admin, '/api/admin/services', 'PATCH', { id: String(service._id), active: 'false' })).status, 200);
    const mine = await login('citizen@test.local', password);
    assert.equal((await json(mine, '/api/applications', 'POST', { serviceId: String(service._id), details: 'x' })).status, 404);
    assert.equal((await json(mine, '/api/password', 'PATCH', { current: 'wrong-one', next: 'brand-new-pass' })).status, 400);
    assert.equal((await json(mine, '/api/password', 'PATCH', { current: password, next: 'brand-new-pass' })).status, 200);
    assert.equal((await login('citizen@test.local', password)).ok, false);
    assert.equal((await login('citizen@test.local', 'brand-new-pass')).ok, true);
  });

  await t.test('the administrator manages departments', async () => {
    await LoginAttempt.deleteMany({});
    const json = (who, path, method, body) =>
      who.get(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const admin = await login('admin@test.local', password);
    const url = '/api/admin/departments';
    const send = async (method, body) => (await json(admin, url, method, body)).status;
    const find = (name) => Department.findOne({ name });

    assert.equal(await send('POST', { name: 'Public Health' }), 201);
    assert.equal(await send('POST', { name: 'public health' }), 409);
    assert.equal((await json(await login('head@test.local', password), url, 'POST', { name: 'Nope' })).status, 403);
    assert.match(await (await admin.get('/admin')).text(), /Public Health/);

    const { _id } = await find('Sanitation');
    const id = String(_id);
    assert.equal(await send('PATCH', { id, active: 'false' }), 409); // Garbage still goes there
    assert.equal(await send('PATCH', { id, name: 'infrastructure' }), 409);
    const worker = await person('waste@test.local', 'employee');
    await User.updateOne({ _id: worker._id }, { department: 'Sanitation' });
    const old = await Complaint.findOne({ department: 'Sanitation' });
    assert.equal(await send('PATCH', { id, name: 'Waste' }), 200);
    assert.equal((await User.findById(worker._id)).department, 'Waste');
    assert.equal((await Complaint.findById(old._id)).department, 'Waste');
    assert.equal(await Complaint.countDocuments({ department: 'Sanitation' }), 0);

    const routing = {
      routing: 'true', 'Road damage': 'Infrastructure', Drainage: 'Infrastructure', Streetlight: 'Infrastructure',
      'Water supply': 'Infrastructure', Garbage: 'Public Health', Other: 'Administration',
    };
    assert.equal(await send('PATCH', { ...routing, Garbage: 'Nowhere' }), 400);
    assert.equal(await send('PATCH', routing), 200);
    const mine = await login('citizen@test.local', 'brand-new-pass');
    const report = { category: 'Garbage', ward: 1, location: 'x', description: 'new-garbage' };
    assert.equal((await json(mine, '/api/complaints', 'POST', report)).status, 201);
    assert.equal((await Complaint.findOne({ description: 'new-garbage' })).department, 'Public Health');

    // Retire Waste once nothing depends on it, then reopen one of its old complaints
    assert.equal(await send('PATCH', { id, active: 'false' }), 409);
    await User.updateOne({ _id: worker._id }, { active: false });
    await Complaint.updateOne({ _id: old._id }, { status: 'resolved' });
    assert.equal(await send('PATCH', { id, active: 'false' }), 200);
    assert.equal((await json(admin, '/api/admin/users', 'PATCH', { id: String(worker._id), active: 'true' })).status, 409);
    const staff = { name: 'n', email: 'n@test.local', password, role: 'employee', department: 'Waste' };
    assert.equal((await json(admin, '/api/admin/users', 'POST', staff)).status, 400);
    assert.equal((await json(mine, `/api/complaints/${old._id}`, 'PATCH', { to: 'reopened', remarks: 'again' })).status, 200);
    assert.equal((await Complaint.findById(old._id)).department, 'Administration'); // its category is Other
    assert.equal(await Department.countDocuments(), 5);

    // Reopening also tells the head of a department that is still active
    await Notification.deleteMany({});
    const head = await User.findOne({ email: 'infra@test.local' });
    const road = await Complaint.create({
      trackingNo: 'R-1', citizen: (await User.findOne({ email: 'citizen@test.local' }))._id,
      category: 'Drainage', department: 'Infrastructure', ward: 1, location: 'x', description: 'x', status: 'resolved',
    });
    assert.equal((await json(mine, `/api/complaints/${road._id}`, 'PATCH', { to: 'reopened', remarks: 'again' })).status, 200);
    assert.equal(await Notification.countDocuments({ user: head._id }), 1);
  });

  await t.test('staff can be moved, and their old head is told', async () => {
    await Promise.all([LoginAttempt, Notification].map((m) => m.deleteMany({})));
    const admin = await login('admin@test.local', password);
    const worker = await person('mover@test.local', 'employee');
    await User.updateOne({ _id: worker._id }, { department: 'Infrastructure' });
    await Complaint.create({
      trackingNo: 'M-1', citizen: (await User.findOne({ role: 'citizen' }))._id, category: 'Drainage',
      department: 'Infrastructure', ward: 1, location: 'x', description: 'x', status: 'assigned', assignee: worker._id,
    });
    const move = (department) => admin.get('/api/admin/users', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: String(worker._id), department }),
    }).then((r) => r.status);
    assert.equal(await move('Nowhere'), 400);
    assert.equal(await move('Public Health'), 200);
    assert.equal((await User.findById(worker._id)).department, 'Public Health');
    const head = await User.findOne({ email: 'infra@test.local' });
    assert.equal(await Notification.countDocuments({ user: head._id }), 1);
  });

  await t.test('a citizen can report 10 complaints a day', async () => {
    await LoginAttempt.deleteMany({});
    await person('busy@test.local', 'citizen');
    const who = await login('busy@test.local', password);
    const body = JSON.stringify({ category: 'Drainage', ward: 1, location: 'x', description: 'x' });
    const statuses = [];
    for (let i = 0; i < 11; i++)
      statuses.push((await who.get('/api/complaints', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })).status);
    assert.deepEqual(statuses, [...Array(10).fill(201), 429]);
  });

  await t.test('public pages, one vote per citizen, and map points', async () => {
    await LoginAttempt.deleteMany({});
    const json = (who, path, method, body) =>
      who.get(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const admin = await login('admin@test.local', password);
    await person('voter@test.local', 'citizen');
    const voter = await login('voter@test.local', password);
    for (const path of ['/about', '/contact', '/departments', '/polls']) assert.equal((await admin.get(path)).status, 200);
    const service = await Service.create({ name: 'Detail', description: 'd', requirements: 'r', department: 'Administration' });
    assert.match(await (await voter.get(`/services/${service._id}`)).text(), /Apply for this service/);
    assert.equal((await voter.get('/services/nope')).status, 404);

    const question = `Poll ${Date.now()}`;
    assert.equal((await json(voter, '/api/polls', 'POST', { question, options: 'a\nb' })).status, 403);
    assert.equal((await json(admin, '/api/polls', 'POST', { question, options: 'a\nb' })).status, 201);
    const page = await (await voter.get('/polls')).text();
    const id = page.match(/name="id" value="([a-f0-9]{24})"/)[1];
    const votes = await Promise.all([0, 1].map((option) => json(voter, '/api/polls', 'PATCH', { id, option })));
    assert.deepEqual(votes.map((r) => r.status).sort(), [200, 409]);

    const report = { category: 'Drainage', ward: 1, location: 'x', description: 'mapped' };
    assert.equal((await json(voter, '/api/complaints', 'POST', { ...report, lat: '999', lng: '85' })).status, 400);
    assert.equal((await json(voter, '/api/complaints', 'POST', { ...report, lat: '27.7', lng: '85.3' })).status, 201);
    assert.equal((await Complaint.findOne({ description: 'mapped' })).lat, 27.7);
  });

  await t.test('a citizen sees only their own dues, and a duplicate is rejected', async () => {
    await Promise.all([Due, Notification, LoginAttempt].map((m) => m.deleteMany({})));
    await Due.init();
    await person('payer@test.local', 'citizen');
    await person('neighbour@test.local', 'citizen');
    const json = (who, method, body) =>
      who.get('/api/dues', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const admin = await login('admin@test.local', password);
    const due = { email: 'payer@test.local', title: 'OWN-HOUSE-TAX', type: 'property_tax', period: '2083/84', amount: '900', dueDate: '2027-03-15' };
    assert.equal((await json(admin, 'POST', due)).status, 201);
    assert.equal((await json(admin, 'POST', { ...due, title: 'own-house-tax' })).status, 409);
    assert.equal(await Due.countDocuments(), 1);
    assert.equal(await Notification.countDocuments(), 1);

    const payer = await login('payer@test.local', password);
    const neighbour = await login('neighbour@test.local', password);
    assert.equal((await json(payer, 'POST', due)).status, 403);
    assert.match(await (await payer.get('/payments')).text(), /OWN-HOUSE-TAX/);
    assert.doesNotMatch(await (await neighbour.get('/payments')).text(), /OWN-HOUSE-TAX/);

    const id = String((await Due.findOne())._id);
    await Due.updateOne({ _id: id }, { status: 'paid' });
    assert.equal((await json(admin, 'PATCH', { id, status: 'cancelled' })).status, 409);
    assert.equal((await json(admin, 'PATCH', { ...due, id, amount: '1' })).status, 409);
  });

  await t.test('mock payments: one per record, server amount, counter needs the administrator', async () => {
    await Promise.all([Due, Payment, LoginAttempt].map((m) => m.deleteMany({})));
    await Promise.all([Due, Payment].map((m) => m.init()));
    const json = (who, path, method, body) =>
      who.get(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const owner = await person('pays@test.local', 'citizen');
    await person('stranger@test.local', 'citizen');
    const mine = await login('pays@test.local', password);
    const stranger = await login('stranger@test.local', password);
    const admin = await login('admin@test.local', password);
    const due = (title) => Due.create({ citizen: owner._id, title, type: 'other', period: '2083/84', amount: 700, dueDate: new Date() });
    const request = (d, method) => ({ itemType: 'due', itemId: String(d._id), method, amount: 1 });

    const online = await due('online');
    assert.equal((await json(stranger, '/api/payments', 'POST', request(online, 'online'))).status, 404);
    const results = await Promise.all(Array.from({ length: 8 }, () => json(mine, '/api/payments', 'POST', request(online, 'online'))));
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.equal(await Payment.countDocuments(), 1);
    assert.equal((await Payment.findOne()).amount, 700);
    assert.equal((await Due.findById(online._id)).status, 'paid');

    const counter = await due('counter');
    assert.equal((await json(mine, '/api/payments', 'POST', request(counter, 'counter'))).status, 201);
    const { _id } = await Payment.findOne({ item: counter._id });
    assert.equal((await json(mine, `/api/payments/${_id}`, 'PATCH', { status: 'paid' })).status, 403);
    assert.equal((await Due.findById(counter._id)).status, 'unpaid');
    assert.equal((await json(admin, `/api/payments/${_id}`, 'PATCH', { status: 'paid' })).status, 200);
    assert.equal((await Due.findById(counter._id)).status, 'paid');

    const switched = await due('switched');
    await json(mine, '/api/payments', 'POST', request(switched, 'counter'));
    const waiting = await Payment.findOne({ item: switched._id });
    assert.equal((await json(mine, `/api/payments/${waiting._id}`, 'PATCH', { method: 'online' })).status, 200);
    assert.equal((await Payment.findById(waiting._id)).method, 'online');

    const paid = await Payment.findOne({ item: online._id });
    const page = async (who, path) => (await who.get(path)).text();
    assert.match(await page(mine, `/payments/${paid._id}`), new RegExp(paid.reference));
    assert.match(await page(admin, `/payments/${paid._id}`), new RegExp(paid.reference));
    assert.doesNotMatch(await page(stranger, `/payments/${paid._id}`), new RegExp(paid.reference));
    assert.match(await page(mine, '/payments'), /Payment history/);
    assert.match(await page(admin, '/admin'), new RegExp(paid.reference));
  });

  await t.test('only the owner rates a decided application, and only once', async () => {
    await LoginAttempt.deleteMany({});
    const rater = await person('rater@test.local', 'citizen');
    await person('nosy@test.local', 'citizen');
    const application = await Application.create({
      trackingNo: 'RATE-1', citizen: rater._id, service: service._id, department: 'Registration', details: 'd', status: 'recommended',
    });
    const owner = await login('rater@test.local', password);
    const nosy = await login('nosy@test.local', password);
    const rate = (who, rating) => who.get(`/api/applications/${application._id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rating }),
    }).then((r) => r.status);

    assert.equal(await rate(owner, '5'), 403); // not decided yet
    await Application.updateOne({ _id: application._id }, { status: 'approved' });
    assert.equal(await rate(nosy, '1'), 404);
    assert.equal(await rate(owner, '9'), 400);
    const both = await Promise.all([rate(owner, '4'), rate(owner, '4')]);
    assert.equal(both.filter((status) => status === 200).length, 1);
    assert.equal(await rate(owner, '1'), 403);
    assert.equal((await Application.findById(application._id)).rating, 4);
  });

  await t.test('a head reports on their own department, without collections', async () => {
    await LoginAttempt.deleteMany({});
    await Application.deleteMany({});
    await Application.collection.insertMany(['Registration', 'OtherDept'].map((department, i) => ({
      trackingNo: `REP-${i}`, citizen: citizen._id, service: new mongoose.Types.ObjectId(),
      department, status: 'approved', createdAt: new Date(),
    })));
    const report = async (email) => (await (await login(email, password)).get('/reports')).text();
    const head = await report('head@test.local');
    assert.match(head, /Applications/);
    assert.doesNotMatch(head, /OtherDept|Collections/);
    const admin = await report('admin@test.local');
    assert.match(admin, /OtherDept/);
    assert.match(admin, /Collections/);
  });

  const send = (who, path, body) =>
    who.get(path, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  await t.test('T3 to T5: other citizens, early approval and invalid changes are refused', async () => {
    await LoginAttempt.deleteMany({});
    const holder = await person('holder@test.local', 'citizen');
    await person('peeker@test.local', 'citizen');
    await person('clerk@test.local', 'employee');
    await person('chief@test.local', 'department_head');
    const application = await Application.create({
      trackingNo: 'SEC-1', citizen: holder._id, service: service._id, department: 'Registration', details: 'SECRET-DETAILS',
      status: 'recommended', documents: [{ name: 'private.pdf', publicId: 'none', format: 'pdf' }],
    });
    const path = `/api/applications/${application._id}`;
    const [peeker, clerk, chief] = await Promise.all(['peeker', 'clerk', 'chief'].map((n) => login(`${n}@test.local`, password)));

    assert.equal((await peeker.get(`${path}/documents/${application.documents[0]._id}`)).status, 404);
    assert.doesNotMatch(await (await peeker.get('/dashboard?status=recommended')).text(), /SEC-1|SECRET-DETAILS/);
    assert.equal((await send(clerk, path, { to: 'approved' })).status, 403); // T4
    assert.equal((await send(chief, path, { to: 'submitted' })).status, 403); // T5
    const after = await Application.findById(application._id);
    assert.deepEqual([after.status, after.history.length], ['recommended', 0]);
  });

  await t.test('a fee change is written to the audit log', async () => {
    await LoginAttempt.deleteMany({});
    const admin = await login('admin@test.local', password);
    const fields = { name: 'Fee log', description: 'd', requirements: 'r', department: 'Administration' };
    const item = await Service.create({ ...fields, fee: 100 });
    assert.equal((await send(admin, '/api/admin/services', { ...fields, id: String(item._id), fee: '250' })).status, 200);
    assert.ok(await AuditEntry.exists({ action: 'edited service', target: 'Fee log, fee Rs. 100 to Rs. 250' }));
  });

  await t.test('pages carry security headers and a matching nonce', async () => {
    for (const path of ['/', '/login']) {
      const response = await browser()(path);
      const nonce = response.headers.get('content-security-policy').match(/'nonce-([^']+)'/)[1];
      const scripts = (await response.text()).match(/<script[^>]*>/g);
      assert.ok(scripts.every((s) => s.includes(`nonce="${nonce}"`)));
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(response.headers.get('x-frame-options'), 'DENY');
    }
  });
});
