import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { withLabels } from '@/lib/collections';
import { dateTime, day } from '@/lib/dates';
import { Application, Due, Payment } from '@/lib/models';
import { MOCK_LABEL, NO_FEE_STATUSES } from '@/lib/payments';
import Badge from '../components/Badge';
import { ApiForm } from '../components/Forms';

export default async function Payments() {
  const user = await currentUser();
  if (user?.role !== 'citizen') redirect('/login');
  // Every query is filtered by the signed-in citizen
  const [dues, fees, payments] = await Promise.all([
    Due.find({ citizen: user._id }).sort({ dueDate: 1 }).lean(),
    Application.find({ citizen: user._id, fee: { $gt: 0 }, feePaidAt: null, status: { $nin: NO_FEE_STATUSES } }, 'service trackingNo fee')
      .populate('service', 'name').sort({ createdAt: 1 }).lean(),
    Payment.find({ citizen: user._id }).sort({ createdAt: -1 }).lean(),
  ]);
  const byItem = new Map(payments.map((p) => [String(p.item), p]));
  const paymentFor = (id) => byItem.get(String(id));

  const unpaid = [
    ...fees.map((a) => ({ type: 'application', id: a._id, title: a.service?.name, note: `Application fee, ${a.trackingNo}`, amount: a.fee })),
    ...dues.filter((d) => d.status === 'unpaid').map((d) => ({
      type: 'due', id: d._id, title: d.title, amount: d.amount,
      note: `${d.type.replaceAll('_', ' ')}, ${d.period}, due ${day(d.dueDate)}`,
    })),
  ];
  const history = await withLabels(payments.filter((p) => p.status === 'paid'));
  const past = dues.filter((d) => d.status !== 'unpaid').reverse();

  return (
    <>
      <h1>Payments</h1>
      <p className="muted">{MOCK_LABEL}.</p>
      <h2>Unpaid fees and dues</h2>
      {unpaid.length
        ? <p className="muted">Total: Rs. {unpaid.reduce((sum, u) => sum + u.amount, 0)}</p>
        : <p className="empty">You have nothing to pay.</p>}
      {unpaid.map((u) => {
        const waiting = paymentFor(u.id);
        return (
          <article key={String(u.id)} className="card space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold">{u.title}</h3>
                <p className="muted">{u.note}</p>
              </div>
              <div className="text-right">
                <p className="font-semibold">Rs. {u.amount}</p>
                <Badge status={waiting ? 'pending' : 'unpaid'} />
              </div>
            </div>
            {waiting && <p className="muted">Pay at the municipal counter and quote {waiting.reference}.</p>}
            <div className="flex flex-wrap gap-2">
              <Link href={`/payments/confirm?type=${u.type}&id=${u.id}`} className="btn">{waiting ? 'Switch to online' : 'Pay online'}</Link>
              {!waiting && (
                <ApiForm url="/api/payments">
                  <input type="hidden" name="itemType" value={u.type} />
                  <input type="hidden" name="itemId" value={String(u.id)} />
                  <button name="method" value="counter">Pay at counter</button>
                </ApiForm>
              )}
            </div>
          </article>
        );
      })}
      {past.length > 0 && <h2 className="pt-3">Past dues</h2>}
      {past.map((d) => (
        <article key={String(d._id)} className="card flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-semibold">{d.title}</h3>
            <p className="muted">{d.period}{paymentFor(d._id)?.status === 'paid' && `, ${paymentFor(d._id).reference}`}</p>
          </div>
          <div className="text-right">
            <p className="font-semibold">Rs. {d.amount}</p>
            <Badge status={d.status} />
          </div>
        </article>
      ))}
      {history.length > 0 && <h2 className="pt-3">Payment history</h2>}
      {history.map((p) => (
        <article key={String(p._id)} className="card flex flex-wrap justify-between gap-2">
          <div>
            <h3 className="font-semibold">{p.label}</h3>
            <Link href={`/payments/${p._id}`} className="link">Receipt {p.reference}</Link>
          </div>
          <div className="text-right">
            <p className="font-semibold">Rs. {p.amount}</p>
            <p className="muted">{dateTime(p.paidAt)}</p>
          </div>
        </article>
      ))}
    </>
  );
}
