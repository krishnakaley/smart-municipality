import { CATEGORIES, TRANSFERABLE } from './complaints.js';
import { Application, Complaint, Department, Service, User } from './models.js';
import { APPLICATION_STATUSES } from './queue.js';

const DEFAULTS = ['Registration', 'Infrastructure', 'Sanitation', 'Administration'];

// Creates the original four on a new or older database. Departments are never
// deleted, so once any exist this does nothing.
export async function ensureDepartments() {
  if (await Department.exists({})) return;
  await Department.init(); // the unique index stops two requests adding them twice
  const rows = DEFAULTS.map((name) => ({
    name, categories: Object.keys(CATEGORIES).filter((c) => CATEGORIES[c] === name),
  }));
  await Department.insertMany(rows, { ordered: false }).catch((error) => {
    if (error.code !== 11000) throw error;
  });
}

export async function listDepartments() {
  await ensureDepartments();
  return Department.find().sort({ name: 1 }).lean();
}

export const activeNames = async () => (await listDepartments()).filter((d) => d.active).map((d) => d.name);

export async function departmentFor(category) {
  await ensureDepartments();
  return (await Department.findOne({ categories: category, active: true }).lean())?.name;
}

export async function renameDepartment(id, name) {
  // The unique index rejects a taken name here, before any record is touched
  const before = await Department.findOneAndUpdate({ _id: id }, { name });
  if (!before) return;
  for (const Model of [User, Service, Application, Complaint])
    await Model.updateMany({ department: before.name }, { department: name }, { timestamps: false });
}

// What still depends on a department and would be stranded if it were retired
export async function blockers({ name, categories }) {
  const counts = await Promise.all([
    User.countDocuments({ department: name, active: true }),
    Service.countDocuments({ department: name, active: { $ne: false } }),
    Application.countDocuments({ department: name, status: { $in: APPLICATION_STATUSES.open } }),
    Complaint.countDocuments({ department: name, status: { $in: TRANSFERABLE } }),
  ]);
  return [categories.length, ...counts]
    .map((n, i) => n && `${['complaint categories', 'active staff', 'active services', 'open applications', 'open complaints'][i]}: ${n}`)
    .filter(Boolean);
}

// routing is { category: department name } for every category. False if any is invalid.
export async function saveRouting(routing) {
  const active = await activeNames();
  const categories = Object.keys(CATEGORIES);
  if (!categories.every((c) => active.includes(routing[c]))) return false;
  for (const name of active)
    await Department.updateOne({ name }, { categories: categories.filter((c) => routing[c] === name) });
  return true;
}
