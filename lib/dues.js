export const DUE_TYPES = ['property_tax', 'business_tax', 'other'];
export const DUE_STATUSES = ['unpaid', 'paid', 'cancelled'];

const tidy = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');

// A real calendar date written as YYYY-MM-DD, or null
function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? date : null;
}

// Returns only the fields an administrator may set, or null
export function parseDue(input) {
  const title = tidy(input.title);
  const period = tidy(input.period);
  const dueDate = parseDate(input.dueDate);
  const amount = ['string', 'number'].includes(typeof input.amount) && /^[1-9]\d{0,8}$/.test(input.amount) ? Number(input.amount) : null;
  if (!title || title.length > 120 || !period || period.length > 30 || !DUE_TYPES.includes(input.type) || !amount || !dueDate) return null;
  return { title, type: input.type, period, amount, dueDate };
}
