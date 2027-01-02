import mongoose from 'mongoose';
import { DUE_STATUSES, DUE_TYPES } from './dues.js';
import { ITEM_TYPES, METHODS, PAYMENT_STATUSES } from './payments.js';
import { MAX_WARD } from './profile.js';
import { APPLICATION_STATUSES } from './queue.js';

const { Schema, models, model } = mongoose;
const str = (max, extra) => ({ type: String, trim: true, maxlength: max, ...extra });
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name });
const req = { required: true };
// null and undefined mean "not set"
const whole = { validator: (v) => v == null || (Number.isInteger(v) && v >= 0), message: '{PATH} must be a whole number, 0 or more' };
const rupees = { type: Number, default: 0, validate: whole };

export const User = models.User || model('User', new Schema({
  name: str(100, req),
  email: str(254, { ...req, unique: true, lowercase: true }),
  password: { type: String, ...req, select: false },
  role: { type: String, enum: ['citizen', 'employee', 'department_head', 'municipal_admin'], default: 'citizen' },
  department: str(60),
  ward: { type: Number, min: 1, max: MAX_WARD },
  phone: str(20),
  address: str(200),
  active: { type: Boolean, default: true },
}, { timestamps: true }));

// Records store the department name, so a rename updates them all (see lib/departments.js)
export const Department = models.Department || model('Department', new Schema({
  name: str(60, req),
  categories: [String], // complaint categories routed here
  active: { type: Boolean, default: true },
}).index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } })); // 'Health' and 'health' are one name

export const Poll = models.Poll || model('Poll', new Schema({
  question: str(200, req),
  options: [str(80, req)],
  closed: { type: Boolean, default: false },
  votes: [{ _id: false, user: ref('User'), option: Number }],
}, { timestamps: true }));

export const Service = models.Service || model('Service', new Schema({
  name: str(120, { ...req, unique: true }),
  description: str(500),
  requirements: str(500),
  eligibility: str(500),
  fee: rupees,
  processingDays: { type: Number, validate: whole },
  department: str(60, req),
  active: { type: Boolean, default: true },
}));

export const Application = models.Application || model('Application', new Schema({
  trackingNo: { type: String, ...req, unique: true },
  citizen: { ...ref('User'), ...req, index: true },
  service: { ...ref('Service'), ...req },
  department: str(60, req),
  details: str(2000, req),
  fee: rupees, // the service fee on the day of submission
  feePaidAt: Date, // set in the same transaction as the payment
  rating: { type: Number, min: 1, max: 5 },
  status: { type: String, default: 'submitted' },
  documents: [{ name: str(120), publicId: String, format: String, at: Date }],
  // Embedded so a status change and its history are saved in one atomic write
  history: [{ from: String, to: String, by: ref('User'), remarks: str(500), at: Date }],
}, { timestamps: true })
  .index({ department: 1, status: 1 })
  // The database itself refuses a second open application for the same service
  .index({ citizen: 1, service: 1 }, { unique: true, partialFilterExpression: { status: { $in: APPLICATION_STATUSES.open } } }));

export const Complaint = models.Complaint || model('Complaint', new Schema({
  trackingNo: { type: String, ...req, unique: true },
  citizen: { ...ref('User'), ...req, index: true },
  category: str(40, req),
  department: str(60, req),
  ward: { type: Number, ...req, min: 1, max: MAX_WARD },
  location: str(200, req),
  description: str(1000, req),
  lat: Number,
  lng: Number,
  status: { type: String, default: 'submitted' },
  assignee: ref('User'),
  photo: { publicId: String, format: String },
  rating: { type: Number, min: 1, max: 5 },
  history: [{ to: String, by: ref('User'), remarks: str(500), at: Date }],
}, { timestamps: true }).index({ department: 1, status: 1 }));

// Counters for login attempts and daily posting limits. MongoDB removes each row after it expires.
export const LoginAttempt = models.LoginAttempt || model('LoginAttempt', new Schema({
  key: { type: String, ...req, unique: true },
  count: Number,
  expiresAt: { type: Date, expires: 0 },
}));

export const Notification = models.Notification || model('Notification', new Schema({
  user: { ...ref('User'), ...req },
  text: str(200, req),
  link: str(200, req),
  read: { type: Boolean, default: false },
}, { timestamps: true }).index({ user: 1, createdAt: -1 }));

export const AuditEntry = models.AuditEntry || model('AuditEntry', new Schema({
  actor: { ...ref('User'), ...req },
  actorName: String, // kept as it was at the time
  role: String,
  action: String,
  target: String,
}, { timestamps: true }).index({ createdAt: -1 }));

export const Notice = models.Notice || model('Notice', new Schema({
  title: str(150, req),
  body: str(3000, req),
  category: str(40, req),
  ward: { type: Number, min: 1, max: MAX_WARD }, // empty means the whole municipality
  archived: { type: Boolean, default: false },
  author: ref('User'),
}, { timestamps: true }));

export const Suggestion = models.Suggestion || model('Suggestion', new Schema({
  title: str(150, req),
  body: str(1500, req),
  author: { ...ref('User'), ...req },
  supporters: [ref('User')],
  status: { type: String, default: 'open' },
  response: str(1000),
  hidden: { type: Boolean, default: false },
}, { timestamps: true }).index({ createdAt: -1 }));

export const Due = models.Due || model('Due', new Schema({
  citizen: { ...ref('User'), ...req, index: true },
  title: str(120, req),
  type: { type: String, ...req, enum: DUE_TYPES },
  period: str(30, req),
  amount: { type: Number, ...req, min: 1, validate: whole },
  dueDate: { type: Date, ...req },
  status: { type: String, enum: DUE_STATUSES, default: 'unpaid' },
}, { timestamps: true })
  .index({ createdAt: -1 }) // the administrator's newest-first list
  // One live due per citizen, type, title and period, ignoring letter case. Cancelled ones do not count.
  .index({ citizen: 1, type: 1, title: 1, period: 1 }, {
    unique: true, collation: { locale: 'en', strength: 2 },
    partialFilterExpression: { status: { $in: ['unpaid', 'paid'] } },
  }));

export const Payment = models.Payment || model('Payment', new Schema({
  citizen: { ...ref('User'), ...req, index: true },
  itemType: { type: String, ...req, enum: ITEM_TYPES },
  item: { type: Schema.Types.ObjectId, ...req },
  amount: { type: Number, ...req, min: 1, validate: whole },
  method: { type: String, ...req, enum: METHODS },
  status: { type: String, ...req, enum: PAYMENT_STATUSES },
  reference: { type: String, ...req, unique: true },
  paidAt: Date,
  receivedBy: ref('User'),
}, { timestamps: true })
  .index({ status: 1, createdAt: 1 }) // counter payments waiting, oldest first
  // One payment for each application or due, however many times the request is sent
  .index({ itemType: 1, item: 1 }, { unique: true }));
