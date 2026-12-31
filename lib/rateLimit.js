import { createHash } from 'node:crypto';
import { LoginAttempt } from './models.js';

export const WINDOW_MS = 15 * 60 * 1000;
export const LIMITS = { pair: 5, email: 20 }; // per email from one address, and per email overall

const hash = (value) => createHash('sha256').update(value).digest('hex');

// x-forwarded-for is trustworthy only behind a host that sets it (Vercel does).
// The per-email limit still applies if someone forges it.
export function attemptKeys(email, headers = {}) {
  const ip = String(headers['x-forwarded-for'] ?? '').split(',')[0].trim() || 'unknown';
  return { pair: `pair:${hash(`${email}|${ip}`)}`, email: `email:${hash(email)}` };
}

// Adds one and returns the new count in a single database operation,
// so parallel guesses cannot all slip through
export async function hit(key, windowMs = WINDOW_MS) {
  const now = new Date();
  const live = { $gt: ['$expiresAt', now] };
  const row = await LoginAttempt.findOneAndUpdate(
    { key },
    [{ $set: {
      count: { $cond: [live, { $add: ['$count', 1] }, 1] },
      expiresAt: { $cond: [live, '$expiresAt', new Date(now.getTime() + windowMs)] },
    } }],
    { upsert: true, returnDocument: 'after', updatePipeline: true }
  ).lean();
  return row.count;
}

export async function allowAttempt(keys) {
  await LoginAttempt.init();
  if ((await hit(keys.pair)) > LIMITS.pair) return false;
  return (await hit(keys.email)) <= LIMITS.email;
}

// A successful login is not a guess
export async function clearAttempt(keys) {
  await LoginAttempt.deleteOne({ key: keys.pair });
  await LoginAttempt.updateOne({ key: keys.email }, { $inc: { count: -1 } });
}
