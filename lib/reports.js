export const OVERDUE_DAYS = 7;
const DAY = 86_400_000;
const WORKING = ['submitted', 'assigned', 'in_progress', 'reopened']; // waiting on the municipality
const average = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

// Days from filing to the latest resolution, only for work that is still resolved
function daysToResolve(c) {
  if (!['resolved', 'closed'].includes(c.status)) return null;
  const done = c.history.findLast((h) => h.to === 'resolved');
  return done ? (done.at - c.createdAt) / DAY : null;
}

function measure(list, now) {
  const open = list.filter((c) => WORKING.includes(c.status));
  return {
    total: list.length,
    open: open.length,
    overdue: open.filter((c) => now - c.createdAt > OVERDUE_DAYS * DAY).length,
    days: average(list.map(daysToResolve).filter((d) => d !== null)),
  };
}

function group(list, key, now) {
  const groups = new Map(); // Map.groupBy is missing from Node 20
  for (const c of list) groups.get(c[key])?.push(c) ?? groups.set(c[key], [c]);
  return [...groups].map(([name, items]) => ({ name, ...measure(items, now) }))
    .sort((a, b) => b.total - a.total || String(a.name).localeCompare(String(b.name), 'en', { numeric: true }));
}

export function summarize(complaints, now = new Date()) {
  const ratings = complaints.filter((c) => c.status === 'closed' && c.rating).map((c) => c.rating);
  return {
    ...measure(complaints, now),
    departments: group(complaints, 'department', now),
    categories: group(complaints, 'category', now),
    wards: group(complaints, 'ward', now),
    rating: average(ratings),
    stars: [5, 4, 3, 2, 1].map((star) => ({ star, count: ratings.filter((r) => r === star).length })),
  };
}

// Application counts by department and status, and the average service rating
export function summarizeApplications(applications) {
  const departments = new Map();
  for (const a of applications) {
    const row = departments.get(a.department) ?? { name: a.department, total: 0, statuses: {} };
    row.total += 1;
    row.statuses[a.status] = (row.statuses[a.status] ?? 0) + 1;
    departments.set(a.department, row);
  }
  const ratings = applications.map((a) => a.rating).filter(Boolean);
  return {
    total: applications.length,
    departments: [...departments.values()].sort((a, b) => b.total - a.total || String(a.name).localeCompare(String(b.name))),
    rating: average(ratings),
    rated: ratings.length,
  };
}

// Money collected, by type. Only paid payments count. `dueTypes` maps a due id to its type.
export function summarizeCollections(payments, dueTypes) {
  const totals = new Map();
  let total = 0;
  for (const p of payments) {
    if (p.status !== 'paid') continue;
    const type = p.itemType === 'application' ? 'application_fee' : dueTypes.get(String(p.item)) ?? 'other';
    totals.set(type, (totals.get(type) ?? 0) + p.amount);
    total += p.amount;
  }
  return { total, types: [...totals].map(([type, amount]) => ({ type, amount })).sort((a, b) => b.amount - a.amount) };
}
