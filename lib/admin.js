import { parseWard } from './profile.js';

export const NOTICE_CATEGORIES = ['Announcement', 'Emergency', 'Tender', 'Event', 'Service update'];
export const STAFF_ROLES = ['employee', 'department_head'];

const text = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const tidy = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');

// Each check returns only the allowed fields, or null
export const parse = {
  notices: ({ title, body, category, ward }) =>
    text(title, 150) && text(body, 3000) && NOTICE_CATEGORIES.includes(category) && parseWard(ward) !== undefined
      ? { title, body, category, ward: parseWard(ward) } : null,
  departments: ({ name }) => (text(tidy(name), 60) ? { name: tidy(name) } : null),
  // `departments` is the list of names that are active right now
  services: ({ name, description, requirements, department }, departments) =>
    text(name, 120) && text(description, 500) && text(requirements, 500) && departments.includes(department)
      ? { name, description, requirements, department } : null,
  users: ({ name, email, password, role, department }, departments) =>
    text(name, 100) && text(email, 254) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) &&
    text(password, 72) && password.length >= 8 && new TextEncoder().encode(password).length <= 72 &&
    STAFF_ROLES.includes(role) && departments.includes(department)
      ? { name, email: email.trim(), password, role, department } : null,
};
