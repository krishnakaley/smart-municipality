// Sample records for every page. Run after seed.mjs. It only adds what is missing and never deletes.
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Application, AuditEntry, Complaint, Due, Notice, Notification, Payment, Poll, Service, Suggestion, User } from '../lib/models.js';
import { CATEGORIES } from '../lib/complaints.js';
import { departmentFor } from '../lib/departments.js';

const { MONGODB_URI, SEED_PASSWORD } = process.env;
if (!SEED_PASSWORD || SEED_PASSWORD.length < 8) throw new Error('Set SEED_PASSWORD (8+ characters)');
await mongoose.connect(MONGODB_URI, { dbName: process.env.MONGODB_DB || 'municipality' });
await Promise.all([Application, Complaint, Due, Payment].map((m) => m.init()));

const ago = (days) => new Date(Date.now() - days * 86_400_000);
// Adds the record unless one matches `key`. A clash with a record made by hand is skipped.
async function put(Model, key, data = {}, days = 5) {
  try {
    return await Model.findOneAndUpdate(key, { $setOnInsert: { ...data, createdAt: ago(days), updatedAt: ago(days) } },
      { upsert: true, returnDocument: 'after', timestamps: false, setDefaultsOnInsert: true }).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    console.log(`Skipped one ${Model.modelName}: a similar record already exists.`);
    return null;
  }
}

const admin = await User.findOne({ email: 'admin@demo.test' });
const services = await Service.find({ active: { $ne: false } }).sort({ name: 1 }).lean();
if (!admin || !services.length) throw new Error('Run "npm run seed" first.');
const password = await bcrypt.hash(SEED_PASSWORD, 12);
const citizens = [];
for (const [email, name, ward] of [['citizen@demo.test', 'Demo Citizen', 2], ['citizen2@demo.test', 'Sample Resident', 3], ['citizen3@demo.test', 'Sample Trader', 5]])
  citizens.push(await put(User, { email }, { name, ward, role: 'citizen', password, address: `Sample address, Ward ${ward}`, phone: '9800000000' }, 60));
const [me, second, third] = citizens;
const staffOf = (role, department) => User.findOne({ role, department, active: true }).lean();

for (const [title, category, body, ward] of [
  ['Sample: ward office hours', 'Announcement', 'Sample notice. The ward office is open Sunday to Friday.'],
  ['Sample: water supply interruption', 'Emergency', 'Sample notice. Water supply in Ward 2 is off for repairs.', 2],
  ['Sample: road repair tender', 'Tender', 'Sample notice. Bids are invited for road repair.'],
  ['Sample: cleanliness campaign', 'Event', 'Sample notice. Join the community clean-up.'],
  ['Sample: online fee payment', 'Service update', 'Sample notice. Fees can be paid here as a mock payment.'],
]) await put(Notice, { title }, { category, body, ward, author: admin._id });

for (const [question, options, closed] of [
  ['Sample poll: which should the ward improve first?', ['Roads', 'Drainage', 'Streetlights'], false],
  ['Sample poll: best day for waste collection?', ['Sunday', 'Wednesday'], true],
]) await put(Poll, { question }, { options, closed, votes: [{ user: second._id, option: 0 }, { user: third._id, option: 1 }] });

for (const [title, status, response] of [
  ['Sample: add benches near the bus stop', 'open'],
  ['Sample: plant trees along the main road', 'accepted', 'Sample reply: added to next year’s plan.'],
]) await put(Suggestion, { title }, { body: 'Sample suggestion for demonstration.', author: me._id, supporters: [second._id, third._id], status, response });

// One complaint in each status for the main demo citizen
const categories = Object.keys(CATEGORIES);
for (const [i, status] of ['submitted', 'assigned', 'in_progress', 'resolved', 'closed', 'rejected'].entries()) {
  const category = categories[i % categories.length];
  const department = await departmentFor(category);
  const worker = ['submitted', 'rejected'].includes(status) ? null : await staffOf('employee', department);
  const history = [{ to: 'submitted', by: me._id, at: ago(12) }];
  if (status !== 'submitted') history.push({ to: status === 'closed' ? 'resolved' : status, by: worker?._id ?? admin._id, remarks: 'Sample remark', at: ago(8) });
  if (status === 'closed') history.push({ to: 'closed', by: me._id, at: ago(7) });
  await put(Complaint, { trackingNo: `DEMO-C${i + 1}` }, {
    citizen: me._id, category, department, status, history, assignee: worker?._id, ward: me.ward ?? 2,
    location: 'Sample location', description: `Sample ${category.toLowerCase()} complaint`,
    lat: 27.7172 + i * 0.002, lng: 85.324 + i * 0.002, rating: status === 'closed' ? 4 : undefined,
  }, 12);
}

// Applications covering every stage of review
const path = { submitted: [], under_review: ['under_review'], info_requested: ['under_review', 'info_requested'], recommended: ['under_review', 'recommended'], approved: ['under_review', 'recommended', 'approved'], rejected: ['under_review', 'recommended', 'rejected'] };
const applications = [];
for (const [i, [status, citizen]] of [['submitted', me], ['under_review', me], ['info_requested', me], ['recommended', me], ['approved', me], ['rejected', second], ['approved', third]].entries()) {
  const service = services[i % services.length];
  const employee = await staffOf('employee', service.department);
  const head = await staffOf('department_head', service.department);
  let from = 'submitted';
  const history = [{ to: from, by: citizen._id, at: ago(10) }];
  for (const to of path[status]) {
    history.push({ from, to, by: (['approved', 'rejected'].includes(to) ? head : employee)?._id ?? admin._id, remarks: 'Sample remark', at: ago(8) });
    from = to;
  }
  applications.push(await put(Application, { trackingNo: `DEMO-A${i + 1}` }, {
    citizen: citizen._id, service: service._id, department: service.department, status, history,
    fee: service.fee ?? 0, details: `Sample request for ${service.name.toLowerCase()}.`, rating: i === 6 ? 5 : undefined,
  }, 10));
}

const due = (citizen, title, type, amount) => put(Due, { citizen: citizen._id, title, type, period: '2083/84' },
  { amount, dueDate: new Date(Date.now() + 60 * 86_400_000), status: 'unpaid' });
await due(me, 'Sample house tax', 'property_tax', 2500);
const waiting = await due(me, 'Sample business tax', 'business_tax', 1500);
const settled = await due(me, 'Sample service charge', 'other', 400);
const traded = await due(third, 'Sample shop tax', 'business_tax', 3000);

async function pay(n, itemType, item, amount, method, status) {
  if (!item || !amount) return;
  const paid = status === 'paid';
  const payment = await put(Payment, { itemType, item: item._id }, {
    citizen: item.citizen, amount, method, status, reference: `MOCK-DEMO-${n}`,
    paidAt: paid ? ago(3) : undefined, receivedBy: paid && method === 'counter' ? admin._id : undefined,
  });
  // Keep the record in step with its payment
  if (payment?.status !== 'paid') return;
  if (itemType === 'due') await Due.updateOne({ _id: item._id }, { status: 'paid' });
  else await Application.updateOne({ _id: item._id, feePaidAt: null }, { feePaidAt: payment.paidAt });
}
await pay(1, 'due', settled, 400, 'counter', 'paid');
await pay(2, 'due', waiting, 1500, 'counter', 'pending');
await pay(3, 'due', traded, 3000, 'online', 'paid');
await pay(4, 'application', applications[4], applications[4]?.fee, 'online', 'paid');

const everyone = [...citizens, ...(await User.find({ role: { $ne: 'citizen' }, email: /@demo\.test$/ }).lean())];
for (const user of everyone) {
  const link = user.role === 'citizen' ? '/dashboard' : user.role === 'municipal_admin' ? '/admin' : '/complaints';
  await put(Notification, { user: user._id, text: 'Sample notification for demonstration.' }, { link }, 1);
}
for (const [i, action] of ['application filed', 'added due', 'counter payment received', 'created notice'].entries())
  await put(AuditEntry, { target: `Sample entry ${i + 1}` }, { actor: admin._id, actorName: admin.name, role: admin.role, action }, i + 1);

await mongoose.disconnect();
console.log('Sample data is in place.');
