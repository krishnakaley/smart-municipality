import { Due, Payment } from './models.js';
import { summarizeCollections } from './reports.js';
import { ITEM_MODELS } from './settle.js';

// Adds a readable name to each payment. One query per kind of record.
export async function withLabels(payments) {
  const found = await Promise.all(Object.entries(ITEM_MODELS).map(([type, Model]) =>
    Model.find({ _id: { $in: payments.filter((p) => p.itemType === type).map((p) => p.item) } }, 'title period trackingNo').lean()));
  const items = new Map(found.flat().map((item) => [String(item._id), item]));
  return payments.map((p) => {
    const item = items.get(String(p.item));
    const label = !item ? 'Record not found' : item.title ? `${item.title}, ${item.period}` : `Application fee, ${item.trackingNo}`;
    return { ...p, label };
  });
}

// Municipality-wide money: only call this for the administrator
export async function collections(since) {
  const payments = await Payment.find({ status: 'paid', ...(since && { paidAt: { $gte: since } }) }).select('itemType item amount status').lean();
  const dues = await Due.find({ _id: { $in: payments.filter((p) => p.itemType === 'due').map((p) => p.item) } }).select('type').lean();
  return summarizeCollections(payments, new Map(dues.map((d) => [String(d._id), d.type])));
}
