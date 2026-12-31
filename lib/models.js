import mongoose from 'mongoose';
import { MAX_WARD } from './profile.js';
import { APPLICATION_STATUSES } from './queue.js';

const { Schema, models, model } = mongoose;
const str = (max, extra) => ({ type: String, trim: true, maxlength: max, ...extra });
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name });
const req = { required: true };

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
  department: str(60, req),
  active: { type: Boolean, default: true },
}));

export const Application = models.Application || model('Application', new Schema({
  trackingNo: { type: String, ...req, unique: true },
  citizen: { ...ref('User'), ...req, index: true },
  service: { ...ref('Service'), ...req },
  department: str(60, req),
  details: str(2000, req),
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
