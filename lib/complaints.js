export const CATEGORIES = {
  'Road damage': 'Infrastructure', Drainage: 'Infrastructure', Streetlight: 'Infrastructure',
  'Water supply': 'Infrastructure', Garbage: 'Sanitation', Other: 'Administration',
};

// from -> to -> role allowed to make the change
const RULES = {
  submitted: { assigned: 'department_head', rejected: 'department_head' },
  assigned: { assigned: 'department_head', in_progress: 'employee' },
  in_progress: { assigned: 'department_head', resolved: 'employee' },
  resolved: { closed: 'citizen', reopened: 'citizen' },
  reopened: { assigned: 'department_head' },
};

export const complaintActions = (status, role) =>
  Object.keys(RULES[status] ?? {}).filter((to) => RULES[status][to] === role);

export const TRANSFERABLE = ['submitted', 'assigned', 'in_progress', 'reopened'];

export const complaintScope = (user) => {
  if (user.role === 'citizen') return { citizen: user._id };
  if (user.role === 'employee') return { department: user.department, assignee: user._id };
  return { department: user.department };
};
