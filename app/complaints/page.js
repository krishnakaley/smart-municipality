import Map from '@/app/components/Map';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { CATEGORIES, TRANSFERABLE, complaintActions, complaintScope } from '@/lib/complaints';
import { activeNames } from '@/lib/departments';
import { Complaint, User } from '@/lib/models';
import { COMPLAINT_STATUSES, PAGE_SIZE, parseQueue } from '@/lib/queue';
import { MAX_WARD } from '@/lib/profile';
import { ApiForm } from '../components/Forms';
import { Pager, QueueFilters } from '../components/Queue';
import Badge from '../components/Badge';
import History from '../components/History';

const label = (s) => s.replaceAll('_', ' ');

export default async function Complaints({ searchParams }) {
  const user = await currentUser();
  if (!user) redirect('/login');
  if (user.role === 'municipal_admin') redirect('/admin');
  const queue = parseQueue(await searchParams, COMPLAINT_STATUSES, user.role !== 'citizen');
  const where = { ...queue.filter, ...complaintScope(user) };
  const complaints = await Complaint.find(where).populate('assignee', 'name').sort(queue.sort).skip(queue.skip).limit(PAGE_SIZE).lean();
  const total = await Complaint.countDocuments(where);
  const staff = user.role === 'department_head'
    ? await User.find({ role: 'employee', department: user.department, active: true }, 'name').lean()
    : [];
  const departments = user.role === 'department_head' ? await activeNames() : [];

  return (
    <>
      <h1>Complaints</h1>
      {user.role === 'citizen' && (
        <ApiForm url="/api/complaints" className="card space-y-3">
          <h2>Report a problem</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="field">Category
              <select name="category">{Object.keys(CATEGORIES).map((c) => <option key={c}>{c}</option>)}</select>
            </label>
            <label className="field">Ward number
              <input name="ward" type="number" min="1" max={MAX_WARD} required defaultValue={user.ward} />
            </label>
          </div>
          <label className="field">Location or landmark<input name="location" required maxLength={200} /></label>
          <label className="field">What is the problem?<textarea name="description" required maxLength={1000} /></label>
          <Map pick />
          <button>Send report</button>
        </ApiForm>
      )}
      {['department_head', 'municipal_admin'].includes(user.role) && <p><a href="/reports" className="link">View complaint report</a></p>}
      <QueueFilters path="/complaints" queue={queue} statuses={COMPLAINT_STATUSES} />
      {!complaints.length && <p className="empty">No complaints match this filter.</p>}
      {complaints.some((c) => c.lat != null) && (
        <Map points={complaints.filter((c) => c.lat != null).map((c) => ({ lat: c.lat, lng: c.lng, label: `${c.trackingNo} · ${c.category}` }))} />
      )}
      {complaints.map((c) => {
        const actions = complaintActions(c.status, user.role);
        return (
          <article key={String(c._id)} className="card space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base">{c.category}, ward {c.ward}</h2>
                <p className="muted">{c.trackingNo}{c.assignee && `, assigned to ${c.assignee.name}`}{c.rating && `, rated ${c.rating}/5`}</p>
              </div>
              <Badge status={c.status} />
            </div>
            <p className="font-medium">{c.location}</p>
            <p className="whitespace-pre-wrap">{c.description}</p>
            {c.photo?.publicId && <a className="link" href={`/api/complaints/${c._id}/photo`} target="_blank">View photo</a>}
            {user.role === 'citizen' && !c.photo?.publicId && !['closed', 'rejected'].includes(c.status) && (
              <ApiForm url={`/api/complaints/${c._id}/photo`}>
                <input type="file" name="file" required accept=".jpg,.jpeg,.png" aria-label="Photo" />
                <button>Add photo (JPG or PNG, up to 4 MB)</button>
              </ApiForm>
            )}
            <History items={c.history} />
            {actions.length > 0 && (
              <ApiForm url={`/api/complaints/${c._id}`} method="PATCH">
                {actions.includes('assigned') && (
                  <select name="assignee" key={String(c.assignee?._id)} defaultValue={c.assignee && String(c.assignee._id)} aria-label="Employee">
                    {staff.map((s) => <option key={String(s._id)} value={String(s._id)}>{s.name}</option>)}
                  </select>
                )}
                {actions.includes('closed') && (
                  <select name="rating" aria-label="Rating">
                    {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} out of 5</option>)}
                  </select>
                )}
                <input name="remarks" maxLength={500} placeholder="Remarks" aria-label="Remarks" />
                <div className="flex flex-wrap gap-2">
                  {actions.map((to) => <button key={to} name="to" value={to} data-confirm={to === 'rejected' ? 'Reject this complaint?' : undefined}>Mark {label(to)}</button>)}
                </div>
              </ApiForm>
            )}
            {user.role === 'department_head' && TRANSFERABLE.includes(c.status) && (
              <details>
                <summary>Wrong department?</summary>
                <ApiForm url={`/api/complaints/${c._id}/transfer`}>
                  <select name="department" aria-label="New department">
                    {departments.filter((d) => d !== user.department).map((d) => <option key={d}>{d}</option>)}
                  </select>
                  <input name="remarks" required maxLength={400} placeholder="Reason" aria-label="Reason" />
                  <button>Transfer</button>
                </ApiForm>
              </details>
            )}
          </article>
        );
      })}
      <Pager path="/complaints" queue={queue} total={total} />
    </>
  );
}
