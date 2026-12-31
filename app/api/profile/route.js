import { currentUser, sameOrigin } from '@/lib/auth';
import { User } from '@/lib/models';
import { MAX_WARD, parseProfile } from '@/lib/profile';

const fail = (error, status = 400) => Response.json({ error }, { status });

export async function PATCH(request) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const user = await currentUser();
  if (!user) return fail('Please log in.', 401);
  if (user.role !== 'citizen') return fail('Only citizens have a profile to edit.', 403);
  const data = parseProfile((await request.json().catch(() => null)) ?? {});
  if (!data) return fail(`Check your name, ward (1 to ${MAX_WARD}), phone and address.`);
  // Only the listed fields are saved, and only on the signed-in account
  await User.updateOne({ _id: user._id }, data, { runValidators: true });
  return Response.json({});
}
