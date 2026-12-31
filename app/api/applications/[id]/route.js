import { isValidObjectId } from 'mongoose';
import { recipients, record } from '@/lib/activity';
import { currentUser, sameOrigin } from '@/lib/auth';
import { Application } from '@/lib/models';
import { needsRemarks, nextStatuses, scope } from '@/lib/workflow';

const fail = (error, status = 400) => Response.json({ error }, { status });

export async function PATCH(request, { params }) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const user = await currentUser();
  if (!user) return fail('Please log in.', 401);
  const { id } = await params;
  const { to, remarks = '' } = (await request.json().catch(() => null)) ?? {};
  if (!isValidObjectId(id) || typeof remarks !== 'string' || remarks.length > 500) return fail('Invalid request.');

  const application = await Application.findOne({ _id: id, ...scope(user) }).lean();
  if (!application) return fail('Application not found.', 404);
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
