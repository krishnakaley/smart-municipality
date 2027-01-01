import { isValidObjectId } from 'mongoose';
import { record } from '@/lib/activity';
import { currentUser, sameOrigin } from '@/lib/auth';
import { Payment } from '@/lib/models';
import { ITEM_TYPES, METHODS, newReference, payable } from '@/lib/payments';
import { ITEM_MODELS, Refused, settle } from '@/lib/settle';

const fail = (error, status = 400) => Response.json({ error }, { status });

// What to answer when this record already has a payment
function repeat(payment, method) {
  if (payment.status === 'paid') return fail('This is already paid.', 409);
  if (method === 'counter') return Response.json({ reference: payment.reference });
  return fail('A counter payment is waiting. Switch it to online instead.', 409);
}

export async function POST(request) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const user = await currentUser();
  if (!user) return fail('Please log in.', 401);
  if (user.role !== 'citizen') return fail('Only citizens can pay.', 403);

  // Only these three fields are read, so an amount sent by the client has no effect
  const { itemType, itemId, method } = (await request.json().catch(() => null)) ?? {};
  if (!ITEM_TYPES.includes(itemType) || !METHODS.includes(method) || !isValidObjectId(itemId))
    return fail('Invalid request.');

  const key = { itemType, item: itemId };
  try {
    const item = await ITEM_MODELS[itemType].findOne({ _id: itemId, citizen: user._id }).lean();
    if (!item) return fail('Record not found.', 404);
    const existing = await Payment.findOne(key).lean();
    if (existing) return repeat(existing, method);
    const { amount, error } = payable(itemType, item);
    if (error) return fail(error, 409);

    let payment;
    if (method === 'online') {
      payment = await settle({ itemType, itemId, citizen: user._id, method });
    } else {
      await Payment.init(); // the unique index must exist before the first insert
      payment = await Payment.create({ ...key, citizen: user._id, amount, method, status: 'pending', reference: newReference() });
    }
    await record(user, `${method} payment ${payment.status}`, `${payment.reference}, Rs. ${payment.amount}`);
    return Response.json({ reference: payment.reference }, { status: 201 });
  } catch (error) {
    if (error instanceof Refused) return fail(error.message, 409);
    if (error.code === 11000) {
      const existing = await Payment.findOne(key).lean(); // another request got there first
      if (existing) return repeat(existing, method);
    }
    console.error(error);
    return fail('Could not save the payment.', 500);
  }
}
