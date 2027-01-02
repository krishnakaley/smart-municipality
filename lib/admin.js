import { parseWard } from './profile.js';

export const NOTICE_CATEGORIES = ['Announcement', 'Emergency', 'Tender', 'Event', 'Service update'];
export const STAFF_ROLES = ['employee', 'department_head'];

const text = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
// Form values arrive as text. Empty gives `empty`; anything but 0 or a whole number gives undefined.
function wholeNumber(value, empty) {
  if (value === undefined || value === null || value === '') return empty;
  return ['string', 'number'].includes(typeof value) && /^\d{1,9}$/.test(value) ? Number(value) : undefined;
}
const tidy = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');

// What the audit log says about an edited service: a changed fee is spelled out
export const serviceChange = (name, before, after) =>
  after === undefined || (before ?? 0) === after ? name : `${name}, fee Rs. ${before ?? 0} to Rs. ${after}`;

// Each check returns only the allowed fields, or null
export const parse = {
  notices: ({ title, body, category, ward }) =>
    text(title, 150) && text(body, 3000) && NOTICE_CATEGORIES.includes(category) && parseWard(ward) !== undefined
      ? { title, body, category, ward: parseWard(ward) } : null,
  departments: ({ name }) => (text(tidy(name), 60) ? { name: tidy(name) } : null),
  // `departments` is the list of names that are active right now
  services: ({ name, description, requirements, department, eligibility = '', fee, processingDays }, departments) => {
    const amount = wholeNumber(fee, 0);
    const days = wholeNumber(processingDays, null); // null clears a saved value
    return text(name, 120) && text(description, 500) && text(requirements, 500) && departments.includes(department) &&
      typeof eligibility === 'string' && eligibility.length <= 500 && amount !== undefined && days !== undefined
      ? { name, description, requirements, department, eligibility: eligibility.trim(), fee: amount, processingDays: days } : null;
  },
  users: ({ name, email, password, role, department }, departments) =>
    text(name, 100) && text(email, 254) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) &&
    text(password, 72) && password.length >= 8 && new TextEncoder().encode(password).length <= 72 &&
    STAFF_ROLES.includes(role) && departments.includes(department)
      ? { name, email: email.trim(), password, role, department } : null,
};
