export const PAGE_SIZE = 20;
export const APPLICATION_STATUSES = {
  open: ['submitted', 'under_review', 'info_requested', 'recommended'],
  done: ['approved', 'rejected', 'withdrawn'],
};
export const COMPLAINT_STATUSES = {
  open: ['submitted', 'assigned', 'in_progress', 'resolved', 'reopened'],
  done: ['closed', 'rejected'],
};

// Turns the address bar values into a safe database query
export function parseQueue(params, statuses, oldestFirst) {
  const one = (v) => (typeof v === 'string' ? v : '');
  const all = [...statuses.open, ...statuses.done];
  const view = ['open', 'done', ...all].includes(one(params.status)) ? one(params.status) : 'open';
  const q = one(params.q).trim().toUpperCase().slice(0, 30);
  const page = Math.min(Math.max(Math.trunc(Number(one(params.page))) || 1, 1), 10000);

  // A tracking number search looks through every status
  const filter = q
    ? { trackingNo: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') } }
    : { status: { $in: statuses[view] ?? [view] } };

  // Staff work through waiting items oldest first; everything else is newest first
  const waiting = view !== 'done' && !statuses.done.includes(view);
  const direction = oldestFirst && waiting && !q ? 1 : -1;
  return { view, q, page, filter, sort: { createdAt: direction, _id: direction }, skip: (page - 1) * PAGE_SIZE };
}
