import { isValidObjectId } from 'mongoose';
import { record } from '@/lib/activity';
import { currentUser, sameOrigin } from '@/lib/auth';
import { Poll } from '@/lib/models';

const fail = (error, status = 400) => Response.json({ error }, { status });

// The administrator creates and closes polls; a citizen votes once
async function handle(request) {
  if (!sameOrigin(request)) return fail('Invalid origin.', 403);
  const user = await currentUser();
  if (!user) return fail('Please log in.', 401);
  const input = (await request.json().catch(() => null)) ?? {};
  const admin = user.role === 'municipal_admin';

  if (request.method === 'POST') {
    if (!admin) return fail('Not allowed.', 403);
    const question = String(input.question ?? '').trim();
    const options = [...new Set(String(input.options ?? '').split('\n').map((o) => o.trim()).filter(Boolean))];
    if (!question || question.length > 200 || options.length < 2 || options.length > 8 || options.some((o) => o.length > 80))
      return fail('Enter a question and 2 to 8 options, one per line.');
    await Poll.create({ question, options });
    await record(user, 'created poll', question);
    return Response.json({}, { status: 201 });
  }

  if (!isValidObjectId(input.id)) return fail('Invalid request.');
  if (admin) {
    const poll = await Poll.findOneAndUpdate({ _id: input.id }, { closed: true });
    if (!poll) return fail('Poll not found.', 404);
    await record(user, 'closed poll', poll.question);
    return Response.json({});
  }
  if (user.role !== 'citizen') return fail('Only citizens can vote.', 403);
  const option = Number(input.option ?? NaN);
  if (!Number.isInteger(option) || option < 0) return fail('Choose an option.');
  // One update checks everything, so two quick clicks cannot vote twice
  const result = await Poll.updateOne(
    { _id: input.id, closed: false, 'votes.user': { $ne: user._id }, [`options.${option}`]: { $exists: true } },
    { $push: { votes: { user: user._id, option } } }
  );
  if (!result.modifiedCount) return fail('You already voted, or this poll is closed.', 409);
  return Response.json({});
}

export const POST = handle;
export const PATCH = handle;
