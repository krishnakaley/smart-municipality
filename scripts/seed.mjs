// Demonstration data only. Safe to run more than once.
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User, Service } from '../lib/models.js';
import { activeNames } from '../lib/departments.js';

const { MONGODB_URI, SEED_PASSWORD } = process.env;
if (!SEED_PASSWORD || SEED_PASSWORD.length < 8) throw new Error('Set SEED_PASSWORD (8+ characters)');
await mongoose.connect(MONGODB_URI, { dbName: process.env.MONGODB_DB || 'municipality' });
const password = await bcrypt.hash(SEED_PASSWORD, 12);
const departments = await activeNames(); // creates the default four on a new database
const department = 'Registration';
const put = (Model, filter, data) => Model.updateOne(filter, { $setOnInsert: data }, { upsert: true });

// Demo records are only added to departments that still exist under these names
for (const [email, name, role] of departments.includes(department) ? [['employee@demo.test', 'Demo Employee', 'employee'], ['head@demo.test', 'Demo Head', 'department_head']] : [])
  await put(User, { email }, { name, role, department, password });

await put(User, { email: 'admin@demo.test' }, { name: 'Demo Administrator', role: 'municipal_admin', password });

for (const dept of ['Infrastructure', 'Sanitation', 'Administration'].filter((d) => departments.includes(d))) {
  for (const [prefix, role] of [['employee', 'employee'], ['head', 'department_head']]) {
    const email = `${prefix}.${dept.toLowerCase()}@demo.test`;
    await put(User, { email }, { name: `${dept} ${prefix}`, role, department: dept, password });
  }
}

// Fees and processing times are made-up demonstration values
for (const [name, description, requirements, eligibility, fee, processingDays] of [
  ['Residence verification', 'Request verification of where you live.', 'Citizenship details and ward number', 'Residents of the ward', 100, 3],
  ['Recommendation letter', 'Request a ward recommendation.', 'Purpose of the recommendation', 'Residents of the municipality', 200, 5],
  ['Business registration recommendation', 'Request a ward recommendation to register a business.', 'Citizenship details, business name, type and address', 'Owners of a business located in the municipality', 500, 7],
  ['Business closure recommendation', 'Request a ward recommendation to close a business.', 'Citizenship details, registration number and reason for closing', 'Owners of a registered business', 300, 7],
]) if (departments.includes(department)) await put(Service, { name }, { description, requirements, eligibility, fee, processingDays, department });

await mongoose.disconnect();
console.log('Seeded demo staff and services.');
