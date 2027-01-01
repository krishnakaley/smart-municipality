import { randomBytes } from 'node:crypto';

export const ITEM_TYPES = ['application', 'due'];
export const METHODS = ['online', 'counter'];
export const PAYMENT_STATUSES = ['pending', 'paid'];
export const NO_FEE_STATUSES = ['withdrawn', 'rejected']; // applications that can no longer be paid for
export const MOCK_LABEL = 'Mock payment: no money is transferred';

export const newReference = (now = new Date()) => `MOCK-${now.getFullYear()}-${randomBytes(5).toString('hex').toUpperCase()}`;

// What is owed on a stored record: { amount }, or { error } when it cannot be paid
export function payable(itemType, item) {
  if (!ITEM_TYPES.includes(itemType) || !item) return { error: 'Nothing to pay was found.' };
  if (itemType === 'due') {
    if (item.status === 'paid') return { error: 'This due is already paid.' };
    if (item.status === 'cancelled') return { error: 'This due was cancelled.' };
    return item.amount > 0 ? { amount: item.amount } : { error: 'There is nothing to pay.' };
  }
  if (item.feePaidAt) return { error: 'This fee is already paid.' };
  if (NO_FEE_STATUSES.includes(item.status)) return { error: `This application was ${item.status}.` };
  return item.fee > 0 ? { amount: item.fee } : { error: 'This service has no fee.' };
}
