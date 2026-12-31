import { isValidObjectId } from 'mongoose';
import { record } from '@/lib/activity';
import { currentUser, sameOrigin } from '@/lib/auth';
import { Suggestion } from '@/lib/models';
import { parseResponse } from '@/lib/suggestions';

const fail = (error, status = 400) => Response.json({ error }, { status });

export async function PATCH(request, { params }) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const user = await currentUser();
  if (!user) return fail('Please log in.', 401);
  const { id } = await params;
  if (!isValidObjectId(id)) return fail('Suggestion not found.', 404);
  const input = (await request.json().catch(() => null)) ?? {};

  if (user.role === 'citizen') {
    if (!['true', 'false'].includes(input.support)) return fail('Invalid request.');
    // $addToSet counts each person once, however many times they click
    const change = input.support === 'true' ? '$addToSet' : '$pull';
    const result = await Suggestion.updateOne(
      { _id: id, hidden: { $ne: true }, status: { $in: ['open', 'under_consideration'] } },
      { [change]: { supporters: user._id } }
    );
    return result.matchedCount ? Response.json({}) : fail('This suggestion is closed.', 409);
  }

  if (user.role !== 'municipal_admin') return fail('Not allowed.', 403);
  if (['true', 'false'].includes(input.hidden)) {
    const hidden = input.hidden === 'true';
    const changed = await Suggestion.findByIdAndUpdate(id, { hidden }).lean();
    if (!changed) return fail('Suggestion not found.', 404);
    await record(user, hidden ? 'suggestion hidden' : 'suggestion restored', changed.title);
    return Response.json({});
  }
  const data = parseResponse(input);
  if (!data) return fail('Choose a decision and write a reply.');
  // A hidden title must not be sent out again in a notification
  const suggestion = await Suggestion.findOneAndUpdate({ _id: id, hidden: { $ne: true } }, data, { runValidators: true }).lean();
  if (!suggestion) return fail('Suggestion not found.', 404);
  await record(user, `suggestion ${data.status.replaceAll('_', ' ')}`, suggestion.title,
    suggestion.supporters.map((supporter) => ({
      user: supporter, link: '/suggestions',
      text: `The municipality replied to "${suggestion.title.slice(0, 100)}".`,
    })));
  return Response.json({});
}
