import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { isValidObjectId } from 'mongoose';
import { currentUser } from '@/lib/auth';
import { withLabels } from '@/lib/collections';
import { dateTime } from '@/lib/dates';
import { Payment } from '@/lib/models';
import { MOCK_LABEL } from '@/lib/payments';

export default async function Receipt({ params }) {
  const user = await currentUser();
  if (!user) redirect('/login');
  const admin = user.role === 'municipal_admin';
  const { id } = await params;
  if (!isValidObjectId(id) || !(admin || user.role === 'citizen')) notFound();
  // A citizen can only ever match their own payment
  const found = await Payment.findOne({ _id: id, ...(!admin && { citizen: user._id }) }).populate('citizen', 'name').lean();
  if (!found) notFound();
  const [payment] = await withLabels([found]);
  const paid = payment.status === 'paid';

  return (
    <>
      <h1>{paid ? 'Receipt' : 'Payment waiting'}</h1>
      <p role="note" className="card font-semibold">{MOCK_LABEL}</p>
      <dl className="card space-y-2">
        {[
          ['Reference', payment.reference], ['Paid by', payment.citizen?.name], ['For', payment.label],
          ['Amount', `Rs. ${payment.amount}`], ['Method', payment.method],
          [paid ? 'Paid on' : 'Status', paid ? dateTime(payment.paidAt) : 'Not yet received at the counter'],
        ].map(([term, value]) => (
          <div key={term} className="flex flex-wrap justify-between gap-2"><dt className="muted">{term}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      <Link href={admin ? '/admin#collections' : '/payments'} className="link">{admin ? 'Back to collections' : 'Back to payments'}</Link>
    </>
  );
}
