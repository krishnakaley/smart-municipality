// Sample complaints for demonstrating the report. Only runs on a database with none.
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Complaint, User } from '../lib/models.js';
import { CATEGORIES } from '../lib/complaints.js';
import { departmentFor } from '../lib/departments.js';

const { MONGODB_URI, SEED_PASSWORD } = process.env;
if (!SEED_PASSWORD || SEED_PASSWORD.length < 8) throw new Error('Set SEED_PASSWORD (8+ characters)');
await mongoose.connect(MONGODB_URI, { dbName: process.env.MONGODB_DB || 'municipality' });
if (await Complaint.exists({})) {
  console.log('Complaints already exist, so nothing was added.');
} else {
  const citizen = await User.findOneAndUpdate(
    { email: 'citizen@demo.test' },
    { $setOnInsert: { name: 'Demo Citizen', role: 'citizen', password: await bcrypt.hash(SEED_PASSWORD, 12) } },
    { upsert: true, returnDocument: 'after' });
  const staff = await User.find({ role: 'employee' });
  const categories = Object.keys(CATEGORIES);
  const routing = new Map();
  for (const c of categories) routing.set(c, await departmentFor(c));
  const statuses = ['closed', 'closed', 'resolved', 'in_progress', 'assigned', 'submitted', 'closed'];
  const rows = Array.from({ length: 60 }, (_, i) => {
    const category = categories[(i + Math.floor(i / 7)) % categories.length];
    const department = routing.get(category);
    const status = statuses[i % statuses.length];
    const age = ['closed', 'resolved'].includes(status) ? 10 + ((i * 13) % 75) : 1 + ((i * 3) % 20);
    const createdAt = new Date(Date.now() - age * 86_400_000);
    const history = [{ to: 'submitted', by: citizen._id, at: createdAt }];
    if (['closed', 'resolved'].includes(status)) history.push({ to: 'resolved', at: new Date(+createdAt + (1 + (i % 8)) * 86_400_000) });
    return {
      trackingNo: `DEMO-${String(i + 1).padStart(3, '0')}`, citizen: citizen._id, category, department, status, history, createdAt,
      ward: 1 + ((i * 5) % 9), location: 'Sample location', description: `Sample ${category.toLowerCase()} complaint`,
      assignee: status === 'submitted' ? undefined : staff.find((s) => s.department === department)?._id,
      rating: status === 'closed' ? 2 + (i % 4) : undefined,
    };
  });
  await Complaint.create(rows);
  console.log(`Added ${rows.length} sample complaints.`);
}
await mongoose.disconnect();
