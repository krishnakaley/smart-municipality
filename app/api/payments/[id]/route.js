import { isValidObjectId } from 'mongoose';
import { record } from '@/lib/activity';
import { currentUser, sameOrigin } from '@/lib/auth';
import { Payment } from '@/lib/models';
import { Refused, settle } from '@/lib/settle';

const fail = (error, status = 400) => Response.json({ error }, { status });

// The owner switches a waiting counter payment to online, or the administrator marks it received
export async function PATCH(request, { params }) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const user = await currentUser();
  if (!user) return fail('Please log in.', 401);
  const admin = user.role === 'municipal_admin';
  if (!admin && user.role !== 'citizen') return fail('Not allowed.', 403);
  const { id } = await params;
  const input = (await request.json().catch(() => null)) ?? {};
  if (!isValidObjectId(id)) return fail('Invalid request.');

  try {
    const payment = await Payment.findOne({ _id: id, ...(!admin && { citizen: user._id }) }).lean();
    if (!payment) return fail('Payment not found.', 404);
    if (admin ? input.status !== 'paid' : input.status !== undefined || input.method !== 'online')
      return fail('That action is not allowed.', 403);
    if (payment.status !== 'pending') return fail('This is already paid.', 409);

    const saved = await settle({
      itemType: payment.itemType, itemId: payment.item, citizen: payment.citizen, payment,
      method: admin ? 'counter' : 'online', receivedBy: admin ? user._id : undefined,
    });
    await record(user, admin ? 'counter payment received' : 'payment switched to online and paid',
      `${saved.reference}, Rs. ${saved.amount}`,
      admin ? [{ user: saved.citizen, link: '/payments', text: `Payment ${saved.reference} of Rs. ${saved.amount} was received.` }] : []);
    return Response.json({ reference: saved.reference });
  } catch (error) {
    if (error instanceof Refused) return fail(error.message, 409);
    console.error(error);
    return fail('Could not save the payment.', 500);
  }
}
