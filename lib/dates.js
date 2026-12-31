// Servers usually run in UTC, so dates are always shown in Nepal time
const zone = { timeZone: 'Asia/Kathmandu' };
export const day = (date) => date.toLocaleDateString('en-GB', { ...zone, day: 'numeric', month: 'short', year: 'numeric' });
export const dateTime = (date) => date.toLocaleString('en-GB', { ...zone, dateStyle: 'medium', timeStyle: 'short' });
