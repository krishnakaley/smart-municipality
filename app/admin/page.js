import { redirect } from 'next/navigation';
import { NOTICE_CATEGORIES, STAFF_ROLES } from '@/lib/admin';
import { currentUser } from '@/lib/auth';
import { CATEGORIES } from '@/lib/complaints';
import { day } from '@/lib/dates';
import { listDepartments } from '@/lib/departments';
import { DUE_TYPES } from '@/lib/dues';
import { Due, Notice, Payment, Service, User } from '@/lib/models';
import { collections, withLabels } from '@/lib/collections';
import { dateTime } from '@/lib/dates';
import { payable } from '@/lib/payments';
import { ITEM_MODELS } from '@/lib/settle';
import { MAX_WARD } from '@/lib/profile';
import Badge from '../components/Badge';
import { ApiForm } from '../components/Forms';

const options = (list) => list.map((v) => <option key={v} value={v}>{v.replaceAll('_', ' ')}</option>);
const plain = (list) => list.map((v) => <option key={v} value={v}>{v}</option>); // department names, as typed
const field = (name, props) => <input name={name} required placeholder={name[0].toUpperCase() + name.slice(1)} aria-label={name} {...props} />;

const count = (name, label, value) => (
  <label className="field">{label}
    <input name={name} type="number" min="0" step="1" max="999999999" defaultValue={value ?? ''} />
  </label>
);

function ServiceTerms({ service }) {
  return (
    <>
      <textarea name="eligibility" maxLength={500} defaultValue={service?.eligibility} placeholder="Eligibility (who can apply)" aria-label="eligibility" />
      {count('fee', 'Fee in rupees (leave empty for free)', service?.fee)}
      {count('processingDays', 'Processing time in days (optional)', service?.processingDays)}
    </>
  );
}

function NoticeFields({ notice }) {
  return (
    <>
      {field('title', { maxLength: 150, defaultValue: notice?.title })}
      <select name="category" key={notice?.category} defaultValue={notice?.category} aria-label="category">{options(NOTICE_CATEGORIES)}</select>
      <input name="ward" type="number" min="1" max={MAX_WARD} defaultValue={notice?.ward ?? ''} placeholder="Ward (leave empty for everyone)" aria-label="ward" />
      <textarea name="body" placeholder="Notice text" required maxLength={3000} defaultValue={notice?.body} aria-label="body" />
    </>
  );
}

function DueFields({ due }) {
  return (
    <>
      {field('title', { maxLength: 120, defaultValue: due?.title })}
      <select name="type" key={due?.type} defaultValue={due?.type} aria-label="type">{options(DUE_TYPES)}</select>
      {field('period', { maxLength: 30, defaultValue: due?.period, placeholder: 'Period, for example 2083/84' })}
      <label className="field">Amount in rupees
        <input name="amount" type="number" required min="1" step="1" max="999999999" defaultValue={due?.amount} />
      </label>
      <label className="field">Due date
        <input name="dueDate" type="date" required defaultValue={due?.dueDate.toISOString().slice(0, 10)} />
      </label>
    </>
  );
}

// Counter payments still waiting, leaving out records that can no longer be paid.
// One query per kind of record, however many payments there are.
async function waitingAtCounter() {
  const pending = await Payment.find({ status: 'pending' }).populate('citizen', 'name email').sort({ createdAt: 1 }).limit(100).lean();
  const found = await Promise.all(Object.entries(ITEM_MODELS).map(([type, Model]) =>
    Model.find({ _id: { $in: pending.filter((p) => p.itemType === type).map((p) => p.item) } }).lean()));
  const items = new Map(found.flat().map((item) => [String(item._id), item]));
  return pending.flatMap((p) => {
    const item = items.get(String(p.item));
    const { amount } = payable(p.itemType, item);
    return amount ? [{ ...p, amount, label: item.title ? `${item.title}, ${item.period}` : `Application ${item.trackingNo}` }] : [];
  });
}

export default async function Admin({ searchParams }) {
  const user = await currentUser();
  if (user?.role !== 'municipal_admin') redirect('/login');
  const { dueEmail } = await searchParams;
  const email = typeof dueEmail === 'string' ? dueEmail.trim().toLowerCase() : '';
  const findDues = async () => {
    const wanted = email ? await User.findOne({ email, role: 'citizen' }, '_id').lean() : null;
    return Due.find(email ? { citizen: wanted?._id ?? null } : {})
      .populate('citizen', 'name email').sort({ createdAt: -1 }).limit(50).lean();
  };
  // Independent queries run together
  const [departments, notices, services, staff, dues, waiting, money, received] = await Promise.all([
    listDepartments(),
    Notice.find().sort({ createdAt: -1 }).limit(30).lean(),
    Service.find().sort({ name: 1 }).lean(),
    User.find({ role: { $in: STAFF_ROLES } }).sort({ department: 1 }).lean(),
    findDues(),
    waitingAtCounter(),
    collections(null),
    Payment.find({ status: 'paid' }).populate('citizen', 'name email').sort({ paidAt: -1 }).limit(50).lean().then(withLabels),
  ]);
  const active = departments.filter((d) => d.active).map((d) => d.name);
  const routedTo = (category) => departments.find((d) => d.categories.includes(category))?.name;

  return (
    <>
      <h1>Administration</h1>
      <nav aria-label="Admin sections" className="flex flex-wrap gap-2">
        {[['#notices', 'Notices'], ['#departments', 'Departments'], ['#services', 'Services'], ['#staff', 'Staff'], ['#dues', 'Dues'], ['#counter', 'Counter payments'], ['#collections', 'Collections'], ['/reports', 'Reports'], ['/audit', 'Audit log']]
          .map(([href, text]) => <a key={href} href={href} className="btn-quiet text-sm">{text}</a>)}
      </nav>

      <h2 id="notices" className="pt-4">Publish a notice</h2>
      <ApiForm url="/api/admin/notices" className="card space-y-2"><NoticeFields /><button>Publish</button></ApiForm>
      {notices.map((n) => (
        <details key={String(n._id)} className="card">
          <summary>{n.title}{n.archived && ' (archived)'}</summary>
          <ApiForm url="/api/admin/notices" method="PATCH">
            <input type="hidden" name="id" value={String(n._id)} />
            <NoticeFields notice={n} />
            <button>Save changes</button>
          </ApiForm>
          <ApiForm url="/api/admin/notices" method="PATCH">
            <input type="hidden" name="id" value={String(n._id)} />
            <button name="archived" value={String(!n.archived)}>{n.archived ? 'Restore' : 'Archive'}</button>
          </ApiForm>
        </details>
      ))}

      <h2 id="departments" className="pt-4">Departments</h2>
      <ApiForm url="/api/admin/departments">
        {field('name', { maxLength: 60, placeholder: 'New department name', 'aria-label': 'New department name' })}
        <button>Add department</button>
      </ApiForm>
      {departments.map((d) => (
        <details key={String(d._id)} className="card">
          <summary>{d.name}{!d.active && ' (retired)'}</summary>
          <ApiForm url="/api/admin/departments" method="PATCH">
            <input type="hidden" name="id" value={String(d._id)} />
            <input key={d.name} name="name" required maxLength={60} defaultValue={d.name} aria-label="name" />
            <button>Rename</button>
          </ApiForm>
          <ApiForm url="/api/admin/departments" method="PATCH">
            <input type="hidden" name="id" value={String(d._id)} />
            <button name="active" value={String(!d.active)} data-confirm={d.active ? `Retire the ${d.name} department?` : undefined}>{d.active ? 'Retire' : 'Restore'}</button>
          </ApiForm>
        </details>
      ))}

      <h3 className="pt-2 font-semibold">Where complaints go</h3>
      <ApiForm url="/api/admin/departments" method="PATCH">
        <input type="hidden" name="routing" value="true" />
        {Object.keys(CATEGORIES).map((c) => (
          <label key={c} className="grid grid-cols-2 items-center gap-2">
            {c}
            <select name={c} key={routedTo(c)} defaultValue={routedTo(c)}>{plain(active)}</select>
          </label>
        ))}
        <button>Save routing</button>
      </ApiForm>

      <h2 id="services" className="pt-4">Add a service</h2>
      <ApiForm url="/api/admin/services" className="card space-y-2">
        {field('name', { maxLength: 120 })}
        {field('description', { maxLength: 500 })}
        {field('requirements', { maxLength: 500 })}
        <ServiceTerms />
        <select name="department" aria-label="department">{plain(active)}</select>
        <button>Add service</button>
      </ApiForm>

      {services.map((s) => (
        <details key={String(s._id)} className="card">
          <summary>{s.name}{s.active === false && ' (retired)'}</summary>
          <ApiForm url="/api/admin/services" method="PATCH">
            <input type="hidden" name="id" value={String(s._id)} />
            {field('name', { maxLength: 120, defaultValue: s.name })}
            {field('description', { maxLength: 500, defaultValue: s.description })}
            {field('requirements', { maxLength: 500, defaultValue: s.requirements })}
            <ServiceTerms service={s} />
            <select name="department" key={s.department} defaultValue={s.department} aria-label="department">
              {plain(active.includes(s.department) ? active : [s.department, ...active])}
            </select>
            <button>Save service</button>
          </ApiForm>
          <ApiForm url="/api/admin/services" method="PATCH">
            <input type="hidden" name="id" value={String(s._id)} />
            <button name="active" value={String(s.active === false)} data-confirm={s.active === false ? undefined : `Retire the service "${s.name}"?`}>{s.active === false ? 'Restore' : 'Retire'}</button>
          </ApiForm>
        </details>
      ))}

      <h2 id="staff" className="pt-4">Staff</h2>
      <ApiForm url="/api/admin/users" className="card space-y-2">
        {field('name', { maxLength: 100 })}
        {field('email', { type: 'email' })}
        {field('password', { type: 'password', minLength: 8, autoComplete: 'new-password' })}
        <select name="role" aria-label="role">{options(STAFF_ROLES)}</select>
        <select name="department" aria-label="department">{plain(active)}</select>
        <button>Create account</button>
      </ApiForm>
      {staff.map((s) => (
        <div key={String(s._id)} className="space-y-2 card">
          <p>{s.name} · {s.department} · {s.role.replaceAll('_', ' ')}{!s.active && ' · deactivated'}</p>
          <ApiForm url="/api/admin/users" method="PATCH" className="space-y-2">
            <input type="hidden" name="id" value={String(s._id)} />
            <div className="flex gap-2">
              <select name="department" key={s.department} defaultValue={s.department} aria-label={`Department of ${s.name}`}>
                {plain(active.includes(s.department) ? active : [s.department, ...active])}
              </select>
              <button>Move</button>
            </div>
          </ApiForm>
          <ApiForm url="/api/admin/users" method="PATCH">
            <input type="hidden" name="id" value={String(s._id)} />
            <button name="active" value={String(!s.active)}>{s.active ? 'Deactivate' : 'Activate'}</button>
          </ApiForm>
        </div>
      ))}

      <h2 id="counter" className="pt-4">Counter payments waiting</h2>
      {!waiting.length && <p className="empty">No counter payments are waiting.</p>}
      {waiting.map((p) => (
        <div key={String(p._id)} className="card space-y-2">
          <p>{p.label} · Rs. {p.amount}</p>
          <p className="muted">{p.citizen?.name}, {p.citizen?.email}, {p.reference}</p>
          <ApiForm url={`/api/payments/${p._id}`} method="PATCH">
            <button name="status" value="paid" data-confirm="Mark this payment as received?">Mark received</button>
          </ApiForm>
        </div>
      ))}

      <h2 id="dues" className="pt-4">Add a due</h2>
      <ApiForm url="/api/dues" className="card space-y-2">
        {field('email', { type: 'email', placeholder: 'Citizen email', 'aria-label': 'Citizen email' })}
        <DueFields />
        <button>Add due</button>
      </ApiForm>
      <form action="/admin#dues" className="flex gap-2">
        <input name="dueEmail" type="email" defaultValue={email} placeholder="Find dues by citizen email" aria-label="Find dues by citizen email" />
        <button>Find</button>
      </form>
      {!dues.length && <p className="empty">No dues found.</p>}
      {dues.map((d) => (
        <details key={String(d._id)} className="card">
          <summary>{d.title}, {d.period} · Rs. {d.amount} · {d.citizen?.email} <Badge status={d.status} /></summary>
          <p className="muted">{d.citizen?.name}, due {day(d.dueDate)}</p>
          {d.status === 'unpaid' && (
            <>
              <ApiForm url="/api/dues" method="PATCH">
                <input type="hidden" name="id" value={String(d._id)} />
                <DueFields due={d} />
                <button>Save due</button>
              </ApiForm>
              <ApiForm url="/api/dues" method="PATCH">
                <input type="hidden" name="id" value={String(d._id)} />
                <button name="status" value="cancelled" data-confirm="Cancel this due?">Cancel due</button>
              </ApiForm>
            </>
          )}
        </details>
      ))}

      <h2 id="collections" className="pt-4">Collections</h2>
      <p className="muted">Mock payments: no money is transferred. Totals cover all time.</p>
      <div className="card space-y-1">
        <p className="font-semibold">Total: Rs. {money.total}</p>
        {money.types.map((t) => (
          <p key={t.type} className="flex justify-between gap-2"><span className="capitalize">{t.type.replaceAll('_', ' ')}</span><span>Rs. {t.amount}</span></p>
        ))}
      </div>
      {!received.length && <p className="empty">No payments have been collected yet.</p>}
      {received.length === 50 && <p className="muted">Showing the latest 50.</p>}
      {received.map((p) => (
        <article key={String(p._id)} className="card flex flex-wrap justify-between gap-2">
          <div>
            <a className="link" href={`/payments/${p._id}`}>{p.reference}</a>
            <p className="muted">{p.citizen?.name}, {p.label}</p>
          </div>
          <div className="text-right">
            <p className="font-semibold">Rs. {p.amount}</p>
            <p className="muted">{p.method}, {dateTime(p.paidAt)}</p>
          </div>
        </article>
      ))}
    </>
  );
}
