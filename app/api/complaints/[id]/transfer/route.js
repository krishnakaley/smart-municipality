import { isValidObjectId } from 'mongoose';
import { record } from '@/lib/activity';
import { activeNames } from '@/lib/departments';
import { Complaint, User } from '@/lib/models';
import { TRANSFERABLE } from '@/lib/complaints';
import { currentUser, sameOrigin } from '@/lib/auth';
const fail = (error, status = 400) => Response.json({ error }, { status });

export async function POST(request, { params }) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const user = await currentUser();
  if (!user) return fail('Please log in.', 401);
  if (user.role !== 'department_head') return fail('Only a department head can transfer.', 403);
  const { id } = await params;
  const { department, remarks } = (await request.json().catch(() => null)) ?? {};
  if (!isValidObjectId(id)) return fail('Complaint not found.', 404);
  if (!(await activeNames()).includes(department) || department === user.department) return fail('Choose another department.');
  if (typeof remarks !== 'string' || !remarks.trim() || remarks.length > 400) return fail('Say why it is being transferred.');

  // The filter repeats the checks, so a complaint that just changed is left alone
  const complaint = await Complaint.findOneAndUpdate(
    { _id: id, department: user.department, status: { $in: TRANSFERABLE } },
    {
      $set: { department, status: 'submitted' },
      $unset: { assignee: 1 },
      $push: { history: { to: 'submitted', by: user._id, at: new Date(), remarks: `Transferred from ${user.department} to ${department}: ${remarks}`.slice(0, 500) } },
    }
  ).lean();
  if (!complaint) return fail('This complaint cannot be transferred.', 409);

  const heads = await User.find({ role: 'department_head', department, active: true }, '_id').lean().catch(() => []);
  await record(user, `complaint transferred to ${department}`, complaint.trackingNo, [
    { user: complaint.citizen, link: '/complaints', text: `Complaint ${complaint.trackingNo} was transferred to ${department}.` },
    ...heads.map((h) => ({ user: h._id, link: '/complaints', text: `Complaint ${complaint.trackingNo} was transferred to your department.` })),
  ]);
  return Response.json({});
}
