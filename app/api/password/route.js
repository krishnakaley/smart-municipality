import bcrypt from 'bcryptjs';
import { record } from '@/lib/activity';
import { LoginAttempt, User } from '@/lib/models';
import { hit } from '@/lib/rateLimit';
import { currentUser, sameOrigin } from '@/lib/auth';
const fail = (error, status = 400) => Response.json({ error }, { status });

export async function PATCH(request) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const user = await currentUser();
  if (!user) return fail('Please log in.', 401);
  const { current, next } = (await request.json().catch(() => null)) ?? {};
  if (typeof current !== 'string' || typeof next !== 'string' || next.length < 8 || Buffer.byteLength(next) > 72)
    return fail('The new password must be 8 to 72 characters.');

  await LoginAttempt.init();
  const key = `password:${user._id}`;
  if ((await hit(key)) > 5) return fail('Too many attempts. Try again in 15 minutes.', 429);
  const { password } = await User.findById(user._id).select('+password').lean();
  if (!(await bcrypt.compare(current, password))) return fail('Your current password is wrong.');

  await User.updateOne({ _id: user._id }, { password: await bcrypt.hash(next, 12) });
  await LoginAttempt.deleteOne({ key });
  await record(user, 'password changed', user.email);
  return Response.json({});
}
