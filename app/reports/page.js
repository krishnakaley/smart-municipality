import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { Application, Complaint, Due, Payment } from '@/lib/models';
import { MOCK_LABEL } from '@/lib/payments';
import { OVERDUE_DAYS, summarize, summarizeApplications, summarizeCollections } from '@/lib/reports';

const label = (s) => s.replaceAll('_', ' ');
const PERIODS = { 30: 'Last 30 days', 90: 'Last 90 days', all: 'All time' };
const days = (n) => (n === null ? 'none resolved' : `${n.toFixed(1)} days`);
const Bar = ({ value, max }) => (
  <div className="h-2 rounded bg-slate-200"><div className="h-2 rounded bg-river" style={{ width: `${max ? (value / max) * 100 : 0}%` }} /></div>
);

function Breakdown({ title, rows, name }) {
  const max = Math.max(...rows.map((r) => r.total), 0);
  return (
    <section className="space-y-3">
      <h2 className="font-semibold">{title}</h2>
      {rows.map((r) => (
        <div key={r.name}>
          <p className="flex justify-between gap-2"><span>{name(r.name)}</span><span>{r.total}</span></p>
          <Bar value={r.total} max={max} />
          <p className="text-sm text-slate-600">{r.open} open, {r.overdue} overdue. Average to resolve: {days(r.days)}</p>
        </div>
      ))}
    </section>
  );
}

// Only ever called for the administrator
async function collections(since) {
  const payments = await Payment.find({ status: 'paid', ...(since && { paidAt: { $gte: since } }) }).select('itemType item amount status').lean();
  const dues = await Due.find({ _id: { $in: payments.filter((p) => p.itemType === 'due').map((p) => p.item) } }).select('type').lean();
  return summarizeCollections(payments, new Map(dues.map((d) => [String(d._id), d.type])));
}

export default async function Reports({ searchParams }) {
  const user = await currentUser();
  if (!['municipal_admin', 'department_head'].includes(user?.role)) redirect('/login');
  const { period: asked } = await searchParams;
  const period = Object.hasOwn(PERIODS, asked) ? asked : '90';
  const admin = user.role === 'municipal_admin';
  const since = period === 'all' ? null : new Date(Date.now() - Number(period) * 86_400_000);
  // A department head is limited to their own department in every query
  const where = { ...(!admin && { department: user.department }), ...(since && { createdAt: { $gte: since } }) };
  const [complaints, applications, money] = await Promise.all([
    Complaint.find(where).select('department category ward status rating createdAt history.to history.at').lean(),
    Application.find(where).select('department status rating').lean(),
    admin ? collections(since) : null,
  ]);
  const data = summarize(complaints);
  const services = summarizeApplications(applications);
  const rated = data.stars.reduce((sum, s) => sum + s.count, 0);

  return (
    <>
      <h1>{admin ? 'Municipal report' : `${user.department} report`}</h1>
      <form action="/reports" className="flex gap-2">
        <select name="period" key={period} defaultValue={period} aria-label="Period">
          {Object.entries(PERIODS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
        <button>Show</button>
      </form>
      <h2>Complaints</h2>
      {!data.total ? <p>No complaints were filed in this period.</p> : (
        <>
          <dl className="grid grid-cols-2 gap-4">
            {[['Complaints filed', data.total], ['Still open', data.open], [`Open over ${OVERDUE_DAYS} days`, data.overdue], ['Average to resolve', days(data.days)]]
              .map(([term, value]) => <div key={term}><dt className="text-sm text-slate-600">{term}</dt><dd className="text-2xl font-bold">{value}</dd></div>)}
          </dl>
          <Breakdown title="By department" rows={data.departments} name={(n) => n} />
          <Breakdown title="By category" rows={data.categories} name={(n) => n} />
          <Breakdown title="By ward" rows={data.wards} name={(n) => `Ward ${n}`} />
          <section className="space-y-2">
            <h2 className="font-semibold">Citizen ratings</h2>
            <p>{rated ? `${data.rating.toFixed(1)} out of 5, from ${rated} closed complaints` : 'No ratings yet.'}</p>
            {rated > 0 && data.stars.map((s) => (
              <div key={s.star} className="grid grid-cols-[4rem_1fr_2rem] items-center gap-2 text-sm">
                <span>{s.star} star</span><Bar value={s.count} max={rated} /><span>{s.count}</span>
              </div>
            ))}
          </section>
        </>
      )}

      <h2>Applications</h2>
      {!services.total ? <p>No applications were filed in this period.</p> : (
        <section className="space-y-3">
          <p>{services.total} filed. {services.rated ? `Average service rating ${services.rating.toFixed(1)} out of 5, from ${services.rated} ratings.` : 'No service ratings yet.'}</p>
          {services.departments.map((d) => (
            <div key={d.name}>
              <p className="flex justify-between gap-2"><span>{d.name}</span><span>{d.total}</span></p>
              <p className="text-sm text-slate-600">{Object.entries(d.statuses).map(([status, count]) => `${label(status)}: ${count}`).join(', ')}</p>
            </div>
          ))}
        </section>
      )}

      {money && (
        <section className="space-y-2">
          <h2>Collections</h2>
          <p className="text-sm text-slate-600">{MOCK_LABEL}. Counted by payment date.</p>
          <p className="text-2xl font-bold">Rs. {money.total}</p>
          {money.types.map((t) => (
            <p key={t.type} className="flex justify-between gap-2"><span className="capitalize">{label(t.type)}</span><span>Rs. {t.amount}</span></p>
          ))}
        </section>
      )}
    </>
  );
}
