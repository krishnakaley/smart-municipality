import { randomBytes } from 'node:crypto';
import { currentUser, sameOrigin } from '@/lib/auth';
import { CATEGORIES } from '@/lib/complaints';
import { departmentFor } from '@/lib/departments';
import { MAX_WARD } from '@/lib/profile';
import { record } from '@/lib/activity';
import { Complaint, LoginAttempt, User } from '@/lib/models';
import { hit } from '@/lib/rateLimit';

const DAILY_LIMIT = 10;
const fail = (error, status = 400) => Response.json({ error }, { status });
const text = (v, max) => typeof v === 'string' && v.trim() && v.length <= max;

export async function POST(request) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const user = await currentUser();
  if (!user) return fail('Please log in.', 401);
  if (user.role !== 'citizen') return fail('Only citizens can report complaints.', 403);

  const { category, ward, location, description, ...form } = (await request.json().catch(() => null)) ?? {};
  const wardNo = Number(ward);
  if (!Object.hasOwn(CATEGORIES, category) || !Number.isInteger(wardNo) || wardNo < 1 || wardNo > MAX_WARD ||
      !text(location, 200) || !text(description, 1000))
    return fail(`Fill in the category, ward (1 to ${MAX_WARD}), location and description.`);

  // A map point is optional
  const [lat, lng] = [form.lat, form.lng].map((v) => (v === undefined || v === '' ? undefined : Number(v)));
  if ((lat === undefined) !== (lng === undefined) || (lat !== undefined && !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)))
    return fail('Invalid map location.');

  const department = await departmentFor(category);
  if (!department) return fail('No department handles this category yet. Please try again later.', 503);

  // Counted last, so a rejected form does not use up the daily allowance
  await LoginAttempt.init();
  if ((await hit(`complaint:${user._id}`, 86_400_000)) > DAILY_LIMIT)
    return fail(`You can report ${DAILY_LIMIT} complaints a day.`, 429);

  const complaint = await Complaint.create({
    trackingNo: `CMP-${new Date().getFullYear()}-${randomBytes(4).toString('hex').toUpperCase()}`,
    citizen: user._id, category, department, ward: wardNo, location, description, lat, lng,
    history: [{ to: 'submitted', by: user._id, at: new Date() }],
  });
  const heads = await User.find({ role: 'department_head', department: complaint.department, active: true }, '_id')
    .lean()
    .catch(() => []); // the complaint is saved, so a failed lookup must not look like a failed report
  await record(user, 'complaint filed', complaint.trackingNo, heads.map((head) => ({
    user: head._id, link: '/complaints', text: `New complaint ${complaint.trackingNo}: ${category}, ward ${wardNo}.`,
  })));
  return Response.json({}, { status: 201 });
}
