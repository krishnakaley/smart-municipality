import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { isValidObjectId } from 'mongoose';
import { currentUser } from '@/lib/auth';
import { Payment } from '@/lib/models';
import { ITEM_TYPES, MOCK_LABEL, payable } from '@/lib/payments';
import { ITEM_MODELS } from '@/lib/settle';
import { ApiForm } from '../../components/Forms';

export default async function Confirm({ searchParams }) {
  const user = await currentUser();
  if (user?.role !== 'citizen') redirect('/login');
  const { type, id } = await searchParams;
  if (!ITEM_TYPES.includes(type) || !isValidObjectId(id)) notFound();
  const [item, payment] = await Promise.all([
    ITEM_MODELS[type].findOne({ _id: id, citizen: user._id }).lean(),
    Payment.findOne({ itemType: type, item: id }).lean(),
  ]);
  if (!item) notFound();
  const { amount, error } = payable(type, item);
  const back = <Link href="/payments" className="link">Back to payments</Link>;

  if (payment?.status === 'paid')
    return (<><h1>Payment complete</h1><p>Rs. {payment.amount} paid. Reference {payment.reference}.</p>{back}</>);
  if (error) return (<><h1>Cannot pay</h1><p>{error}</p>{back}</>);

  return (
    <>
      <h1>Confirm payment</h1>
      <p role="note" className="card font-semibold">{MOCK_LABEL}</p>
      <p>{type === 'due' ? `${item.title}, ${item.period}` : `Application fee, ${item.trackingNo}`}</p>
      <p className="text-2xl font-bold">Rs. {amount}</p>
      {payment
        ? (
          <ApiForm url={`/api/payments/${payment._id}`} method="PATCH">
            <input type="hidden" name="method" value="online" />
            <button>Confirm mock payment</button>
          </ApiForm>
        )
        : (
          <ApiForm url="/api/payments">
            <input type="hidden" name="itemType" value={type} />
            <input type="hidden" name="itemId" value={id} />
            <input type="hidden" name="method" value="online" />
            <button>Confirm mock payment</button>
          </ApiForm>
        )}
      {back}
    </>
  );
}
