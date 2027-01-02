// The only allowed status changes: from -> to -> the role that may make it
export const TRANSITIONS = {
  submitted: { under_review: 'employee', withdrawn: 'citizen' },
  under_review: { info_requested: 'employee', recommended: 'employee' },
  info_requested: { submitted: 'citizen', withdrawn: 'citizen' },
  recommended: { approved: 'department_head', rejected: 'department_head', under_review: 'department_head' },
};

export const nextStatuses = (status, role) =>
  Object.entries(TRANSITIONS[status] ?? {})
    .filter(([, allowed]) => allowed === role)
    .map(([to]) => to);

export const needsRemarks = (to) =>
  ['info_requested', 'rejected', 'submitted'].includes(to);

// A citizen rates the service once a decision is made
export const RATEABLE = ['approved', 'rejected'];
export const canRate = (application, user) =>
  user.role === 'citizen' && String(application.citizen?._id ?? application.citizen) === String(user._id) &&
  RATEABLE.includes(application.status) && !application.rating;
// 1 to 5 as a number or form text; anything else gives null
export const parseRating = (value) =>
  ['string', 'number'].includes(typeof value) && /^[1-5]$/.test(value) ? Number(value) : null;

// Which records a user may see or change
export const scope = (user) =>
  user.role === 'citizen' ? { citizen: user._id } : { department: user.department };
