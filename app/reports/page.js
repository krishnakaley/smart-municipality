import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { Complaint } from '@/lib/models';
import { OVERDUE_DAYS, summarize } from '@/lib/reports';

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

export default async function Reports({ searchParams }) {
  const user = await currentUser();
  if (!['municipal_admin', 'department_head'].includes(user?.role)) redirect('/login');
  const { period: asked } = await searchParams;
  const period = Object.hasOwn(PERIODS, asked) ? asked : '90';
  const where = user.role === 'department_head' ? { department: user.department } : {};
  if (period !== 'all') where.createdAt = { $gte: new Date(Date.now() - Number(period) * 86_400_000) };
  const data = summarize(await Complaint.find(where).select('category ward status rating createdAt history.to history.at').lean());
  const rated = data.stars.reduce((sum, s) => sum + s.count, 0);

  return (
    <>
      <h1>{user.role === 'municipal_admin' ? 'Complaint report' : `${user.department} complaint report`}</h1>
      <form action="/reports" className="flex gap-2">
        <select name="period" key={period} defaultValue={period} aria-label="Filed during">
          {Object.entries(PERIODS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
        <button>Show</button>
      </form>
      {!data.total ? <p>No complaints were filed in this period.</p> : (
        <>
          <dl className="grid grid-cols-2 gap-4">
            {[['Complaints filed', data.total], ['Still open', data.open], [`Open over ${OVERDUE_DAYS} days`, data.overdue], ['Average to resolve', days(data.days)]]
              .map(([term, value]) => <div key={term}><dt className="text-sm text-slate-600">{term}</dt><dd className="text-2xl font-bold">{value}</dd></div>)}
          </dl>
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
    </>
  );
}
