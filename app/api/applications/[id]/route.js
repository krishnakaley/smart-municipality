import { isValidObjectId } from 'mongoose';
import { recipients, record } from '@/lib/activity';
import { currentUser, sameOrigin } from '@/lib/auth';
import { Application } from '@/lib/models';
import { canRate, needsRemarks, nextStatuses, parseRating, RATEABLE, scope } from '@/lib/workflow';

const fail = (error, status = 400) => Response.json({ error }, { status });

export async function PATCH(request, { params }) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const user = await currentUser();
  if (!user) return fail('Please log in.', 401);
  const { id } = await params;
  const { to, remarks = '', rating } = (await request.json().catch(() => null)) ?? {};
  if (!isValidObjectId(id) || typeof remarks !== 'string' || remarks.length > 500) return fail('Invalid request.');

  const application = await Application.findOne({ _id: id, ...scope(user) }).lean();
  if (!application) return fail('Application not found.', 404);

  if (rating !== undefined) {
    if (to !== undefined) return fail('Invalid request.');
    if (!canRate(application, user)) return fail('You cannot rate this application.', 403);
    const stars = parseRating(rating);
    if (!stars) return fail('Choose a rating from 1 to 5.');
    // Matching on "no rating yet" means a repeated request cannot change the first one
    const saved = await Application.updateOne(
      { _id: id, citizen: user._id, status: { $in: RATEABLE }, rating: null },
      { rating: stars },
      { runValidators: true }
    );
    if (!saved.modifiedCount) return fail('This application just changed. Reload the page.', 409);
    await record(user, `application rated ${stars}/5`, application.trackingNo);
    return Response.json({});
  }

  const from = application.status;
  if (!nextStatuses(from, user.role).includes(to)) return fail('That action is not allowed.', 403);
  const returned = from === 'recommended' && to === 'under_review';
  if ((needsRemarks(to) || returned) && !remarks.trim()) return fail('Remarks are required for this action.');

  // Matching on the old status stops two people from acting on it at once
  const result = await Application.updateOne(
    { _id: id, status: from, ...scope(user) },
    { status: to, $push: { history: { from, to, by: user._id, remarks, at: new Date() } } },
    { runValidators: true }
  );
  if (!result.modifiedCount) return fail('This application just changed. Reload the page.', 409);
  await record(user, `application ${from} to ${to}`, application.trackingNo, recipients('application', application, to, user._id));
  return Response.json({});
}
