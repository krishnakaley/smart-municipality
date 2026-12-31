import { isValidObjectId } from 'mongoose';
import { recipients, record } from '@/lib/activity';
import { currentUser, sameOrigin } from '@/lib/auth';
import { complaintActions, complaintScope } from '@/lib/complaints';
import { activeNames, departmentFor } from '@/lib/departments';
import { Complaint, User } from '@/lib/models';

const fail = (error, status = 400) => Response.json({ error }, { status });

export async function PATCH(request, { params }) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const user = await currentUser();
  if (!user) return fail('Please log in.', 401);
  const { id } = await params;
  const { to, remarks = '', assignee, rating } = (await request.json().catch(() => null)) ?? {};
  if (!isValidObjectId(id) || typeof remarks !== 'string' || remarks.length > 500) return fail('Invalid request.');

  const complaint = await Complaint.findOne({ _id: id, ...complaintScope(user) }).lean();
  if (!complaint) return fail('Complaint not found.', 404);
  if (!complaintActions(complaint.status, user.role).includes(to)) return fail('That action is not allowed.', 403);
  if (['rejected', 'resolved', 'reopened'].includes(to) && !remarks.trim()) return fail('Remarks are required.');

  const changes = { status: to };
  // Its department may have been retired since it was resolved: send it where the category goes now
  let moved;
  if (to === 'reopened' && !(await activeNames()).includes(complaint.department)) {
    moved = await departmentFor(complaint.category);
    if (moved) Object.assign(changes, { department: moved, assignee: null });
  }
  if (to === 'assigned') {
    const staff = isValidObjectId(assignee) &&
      (await User.exists({ _id: assignee, role: 'employee', department: user.department, active: true }));
    if (!staff) return fail('Choose an employee from your department.');
    changes.assignee = assignee;
  }
  if (to === 'closed') {
    const stars = Number(rating);
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) return fail('Choose a rating from 1 to 5.');
    changes.rating = stars;
  }

  const result = await Complaint.updateOne(
    { _id: id, status: complaint.status, updatedAt: complaint.updatedAt },
    { ...changes, $push: { history: { to, by: user._id, remarks, at: new Date() } } },
    { runValidators: true }
  );
  if (!result.modifiedCount) return fail('This complaint just changed. Reload the page.', 409);
  // A reopened complaint waits for the head to assign it again, so tell them
  const heads = to === 'reopened'
    ? await User.find({ role: 'department_head', department: moved ?? complaint.department, active: true }, '_id').lean().catch(() => [])
    : [];
  await record(user, `complaint ${complaint.status} to ${to}`, complaint.trackingNo, [
    ...recipients('complaint', { ...complaint, ...changes }, to, user._id),
    ...heads.map((h) => ({ user: h._id, link: '/complaints', text: `Complaint ${complaint.trackingNo} was reopened and needs to be assigned.` })),
  ]);
  return Response.json({});
}
