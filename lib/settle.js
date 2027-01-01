import mongoose from 'mongoose';
import { Application, Due, Payment } from './models.js';
import { newReference, NO_FEE_STATUSES, payable } from './payments.js';

export const ITEM_MODELS = { application: Application, due: Due };
export class Refused extends Error {}

// Marks the record and its payment as paid together, or changes neither.
// `payment` is the waiting counter payment, if there is one. MongoDB must be a replica set.
export async function settle({ itemType, itemId, citizen, method, payment, receivedBy }) {
  await Payment.init(); // indexes cannot be built inside a transaction
  let saved;
  await mongoose.connection.transaction(async (session) => {
    const Item = ITEM_MODELS[itemType];
    const item = await Item.findOne({ _id: itemId, citizen }).session(session).lean();
    const { amount, error } = payable(itemType, item);
    if (error) throw new Refused(error);

    const paidAt = new Date();
    const changed = itemType === 'due'
      ? await Due.updateOne({ _id: itemId, status: 'unpaid' }, { status: 'paid' }, { session })
      : await Application.updateOne(
        { _id: itemId, feePaidAt: null, status: { $nin: NO_FEE_STATUSES } }, { feePaidAt: paidAt }, { session });
    if (!changed.modifiedCount) throw new Refused('This record just changed. Reload the page.');

    const fields = { amount, method, status: 'paid', paidAt, ...(receivedBy && { receivedBy }) };
    if (payment) {
      saved = await Payment.findOneAndUpdate({ _id: payment._id, status: 'pending' }, fields, { session, returnDocument: 'after' });
      if (!saved) throw new Refused('This payment just changed. Reload the page.');
    } else {
      [saved] = await Payment.create([{ ...fields, citizen, itemType, item: itemId, reference: newReference() }], { session });
    }
  });
  return saved;
}
