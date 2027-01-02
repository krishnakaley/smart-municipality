import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { MAX_FILES, UPLOAD_STATUSES } from '@/lib/files';
import { Application, Service } from '@/lib/models';
import { NO_FEE_STATUSES } from '@/lib/payments';
import { canRate, nextStatuses, scope } from '@/lib/workflow';
import { APPLICATION_STATUSES, PAGE_SIZE, parseQueue } from '@/lib/queue';
import { ApiForm } from '../components/Forms';
import Badge from '../components/Badge';
import History from '../components/History';
import { Pager, QueueFilters } from '../components/Queue';

const label = (s) => s.replaceAll('_', ' ');
const CONFIRM = {
  approved: 'Approve this application?',
  rejected: 'Reject this application?',
  withdrawn: 'Withdraw this application?',
};

export default async function Dashboard({ searchParams }) {
  const user = await currentUser();
  if (!user) redirect('/login');
  if (user.role === 'municipal_admin') redirect('/admin');
  const citizen = user.role === 'citizen';
  const params = await searchParams;
  const queue = parseQueue(params, APPLICATION_STATUSES, !citizen);
  const where = { ...queue.filter, ...scope(user) };
  const [services, applications, total] = await Promise.all([
    citizen ? Service.find({ active: { $ne: false } }, 'name').sort({ name: 1 }).lean() : [],
    Application.find(where).populate('service citizen', 'name').sort(queue.sort).skip(queue.skip).limit(PAGE_SIZE).lean(),
    Application.countDocuments(where),
  ]);
  const chosen = services.find((s) => String(s._id) === params.service);

  return (
    <>
      <div>
        <h1>{citizen ? 'My dashboard' : `${user.department} dashboard`}</h1>
        <p className="muted capitalize">{user.name}, {label(user.role)}</p>
      </div>
      {citizen && (
        <ApiForm url="/api/applications" className="card space-y-3">
          <h2>New application</h2>
          <label className="field">Service
            <select name="serviceId" required key={params.service} defaultValue={chosen && String(chosen._id)}>
              {services.map((s) => <option key={String(s._id)} value={String(s._id)}>{s.name}</option>)}
            </select>
          </label>
          <label className="field">Your request
            <textarea name="details" required maxLength={2000} placeholder="What do you need, and why?" />
          </label>
          <button>Submit application</button>
        </ApiForm>
      )}
      <h2 className="pt-3">{citizen ? 'My applications' : `${user.department} applications`}</h2>
      <QueueFilters path="/dashboard" queue={queue} statuses={APPLICATION_STATUSES} />
      {!applications.length && <p className="empty">No applications match this filter.</p>}
      {applications.map((a) => {
        const actions = nextStatuses(a.status, user.role);
        return (
          <article key={String(a._id)} className="card space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold">{a.service?.name}</h3>
                <p className="muted">{a.trackingNo}{!citizen && `, ${a.citizen?.name}`}</p>
              </div>
              <Badge status={a.status} />
            </div>
            <p className="whitespace-pre-wrap">{a.details}</p>
            {a.fee > 0 && (a.feePaidAt || !NO_FEE_STATUSES.includes(a.status)) && (
              <p className="flex flex-wrap items-center gap-2">
                Fee: Rs. {a.fee} <Badge status={a.feePaidAt ? 'paid' : 'unpaid'} />
                {citizen && !a.feePaidAt && <Link href="/payments" className="link">Pay</Link>}
              </p>
            )}
            {a.documents?.map((d) => (
              <p key={String(d._id)}><a className="link" href={`/api/applications/${a._id}/documents/${d._id}`}>{d.name}</a></p>
            ))}
            {citizen && UPLOAD_STATUSES.includes(a.status) && (a.documents?.length ?? 0) < MAX_FILES && (
              <ApiForm url={`/api/applications/${a._id}/documents`}>
                <input type="file" name="file" required accept=".pdf,.jpg,.jpeg,.png" aria-label="Document" />
                <button>Upload (PDF, JPG or PNG, up to 4 MB)</button>
              </ApiForm>
            )}
            <History items={a.history} />
            {a.rating && <p className="muted">Service rated {a.rating}/5</p>}
            {canRate(a, user) && (
              <ApiForm url={`/api/applications/${a._id}`} method="PATCH">
                <label className="field">Rate this service
                  <select name="rating" required defaultValue="">
                    <option value="" disabled>Choose a rating</option>
                    {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} out of 5</option>)}
                  </select>
                </label>
                <button>Send rating</button>
              </ApiForm>
            )}
            {actions.length > 0 && (
              <ApiForm url={`/api/applications/${a._id}`} method="PATCH">
                <input name="remarks" maxLength={500} placeholder="Remarks" aria-label="Remarks" />
                <div className="flex flex-wrap gap-2">
                  {actions.map((to) => <button key={to} name="to" value={to} data-confirm={CONFIRM[to]}>Mark {label(to)}</button>)}
                </div>
              </ApiForm>
            )}
          </article>
        );
      })}
      <Pager path="/dashboard" queue={queue} total={total} />
    </>
  );
}
