// Run once on an existing database. Reports duplicates; it never deletes anything.
import mongoose from 'mongoose';
import { Application, Due, LoginAttempt, Payment } from '../lib/models.js';
import { APPLICATION_STATUSES } from '../lib/queue.js';

mongoose.set('autoIndex', false);
await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB || 'municipality' });
const duplicates = await Application.aggregate([
  { $match: { status: { $in: APPLICATION_STATUSES.open } } },
  { $group: { _id: { citizen: '$citizen', service: '$service' }, trackingNos: { $push: '$trackingNo' }, count: { $sum: 1 } } },
  { $match: { count: { $gt: 1 } } },
]);
if (duplicates.length) {
  console.log('Close all but one in each group, then run this again:');
  for (const d of duplicates) console.log('  ' + d.trackingNos.join(', '));
  process.exitCode = 1;
} else {
  await Application.createIndexes();
  await LoginAttempt.createIndexes();
  await Due.createIndexes();
  await Payment.createIndexes();
  console.log('Indexes are in place.');
}
await mongoose.disconnect();
