export const RESPONSE_STATUSES = ['under_consideration', 'accepted', 'declined'];
export const DAILY_LIMIT = 5;

const text = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

export const parseSuggestion = ({ title, body }) => (text(title, 150) && text(body, 1500) ? { title, body } : null);
export const parseResponse = ({ status, response }) =>
  RESPONSE_STATUSES.includes(status) && text(response, 1000) ? { status, response } : null;
