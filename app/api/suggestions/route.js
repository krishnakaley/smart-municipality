import { record } from '@/lib/activity';
import { currentUser, sameOrigin } from '@/lib/auth';
import { LoginAttempt, Suggestion } from '@/lib/models';
import { hit } from '@/lib/rateLimit';
import { DAILY_LIMIT, parseSuggestion } from '@/lib/suggestions';

const fail = (error, status = 400) => Response.json({ error }, { status });

export async function POST(request) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const user = await currentUser();
  if (!user) return fail('Please log in.', 401);
  if (user.role !== 'citizen') return fail('Only citizens can post suggestions.', 403);
  const data = parseSuggestion((await request.json().catch(() => null)) ?? {});
  if (!data) return fail('Add a title and a description.');

  // One atomic counter, so parallel requests cannot pass the limit together.
  // The 24 hours start with the first post.
  await LoginAttempt.init();
  if ((await hit(`suggestion:${user._id}`, 86_400_000)) > DAILY_LIMIT)
    return fail(`You can post ${DAILY_LIMIT} suggestions a day.`, 429);

  await Suggestion.create({ ...data, author: user._id, supporters: [user._id] });
  await record(user, 'suggestion posted', data.title);
  return Response.json({}, { status: 201 });
}
