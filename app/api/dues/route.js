import { isValidObjectId } from 'mongoose';
import { record } from '@/lib/activity';
import { currentUser, sameOrigin } from '@/lib/auth';
import { parseDue } from '@/lib/dues';
import { Due, User } from '@/lib/models';

const fail = (error, status = 400) => Response.json({ error }, { status });
const duplicate = () => fail('This citizen already has this due for that period.', 409);
const describe = (due, email) => `${due.title}, ${due.period}, Rs. ${due.amount} (${email})`;

// Only the administrator adds, edits and cancels dues
async function handle(request) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const admin = await currentUser();
  if (!admin) return fail('Please log in.', 401);
  if (admin.role !== 'municipal_admin') return fail('Administrators only.', 403);
  const input = (await request.json().catch(() => null)) ?? {};

  try {
    await Due.init(); // the unique index must exist before any write
    if (request.method === 'POST') {
      const data = parseDue(input);
      if (!data || typeof input.email !== 'string') return fail('Check the fields and try again.');
      const email = input.email.trim().toLowerCase();
      const citizen = await User.findOne({ email, role: 'citizen', active: true }, '_id').lean();
      if (!citizen) return fail('No citizen account has that email.', 404);
      await Due.create({ ...data, citizen: citizen._id });
      await record(admin, 'added due', describe(data, email), [{
        user: citizen._id, link: '/payments',
        text: `New due: ${data.title.slice(0, 80)}, ${data.period}, Rs. ${data.amount}.`,
      }]);
      return Response.json({}, { status: 201 });
    }

    if (!isValidObjectId(input.id)) return fail('Invalid request.');
    const cancel = input.status === 'cancelled';
    const data = cancel ? { status: 'cancelled' } : parseDue(input);
    if (!data) return fail('Check the fields and try again.');
    // The status is part of the filter, so a paid or cancelled due can never be changed
    const before = await Due.findOneAndUpdate({ _id: input.id, status: 'unpaid' }, data, { runValidators: true })
      .populate('citizen', 'email').lean();
    if (!before) {
      return (await Due.exists({ _id: input.id }))
        ? fail('A paid or cancelled due cannot be changed.', 409) : fail('Due not found.', 404);
    }
    const target = describe(before, before.citizen?.email);
    await record(admin, cancel ? 'cancelled due' : 'edited due',
      cancel ? target : `${target} changed to ${data.title}, ${data.period}, Rs. ${data.amount}`);
    return Response.json({});
  } catch (error) {
    if (error.code === 11000) return duplicate();
    console.error(error);
    return fail('Could not save.', 500);
  }
}

export { handle as POST, handle as PATCH };
