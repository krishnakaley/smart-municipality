import { redirect } from 'next/navigation';
import { NOTICE_CATEGORIES, STAFF_ROLES } from '@/lib/admin';
import { currentUser } from '@/lib/auth';
import { CATEGORIES } from '@/lib/complaints';
import { listDepartments } from '@/lib/departments';
import { Notice, Service, User } from '@/lib/models';
import { MAX_WARD } from '@/lib/profile';
import { ApiForm } from '../components/Forms';

const options = (list) => list.map((v) => <option key={v} value={v}>{v.replaceAll('_', ' ')}</option>);
const plain = (list) => list.map((v) => <option key={v} value={v}>{v}</option>); // department names, as typed
const field = (name, props) => <input name={name} required placeholder={name[0].toUpperCase() + name.slice(1)} aria-label={name} {...props} />;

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

export default async function Admin() {
  const user = await currentUser();
  if (user?.role !== 'municipal_admin') redirect('/login');
  const departments = await listDepartments();
  const active = departments.filter((d) => d.active).map((d) => d.name);
  const routedTo = (category) => departments.find((d) => d.categories.includes(category))?.name;
  const notices = await Notice.find().sort({ createdAt: -1 }).limit(30).lean();
  const services = await Service.find().sort({ name: 1 }).lean();
  const staff = await User.find({ role: { $in: STAFF_ROLES } }).sort({ department: 1 }).lean();

  return (
    <>
      <h1>Administration</h1>
      <nav aria-label="Admin sections" className="flex flex-wrap gap-2">
        {[['#notices', 'Notices'], ['#departments', 'Departments'], ['#services', 'Services'], ['#staff', 'Staff'], ['/reports', 'Complaint report'], ['/audit', 'Audit log']]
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
            <button name="active" value={String(!d.active)}>{d.active ? 'Retire' : 'Restore'}</button>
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
            <select name="department" key={s.department} defaultValue={s.department} aria-label="department">
              {plain(active.includes(s.department) ? active : [s.department, ...active])}
            </select>
            <button>Save service</button>
          </ApiForm>
          <ApiForm url="/api/admin/services" method="PATCH">
            <input type="hidden" name="id" value={String(s._id)} />
            <button name="active" value={String(s.active === false)}>{s.active === false ? 'Restore' : 'Retire'}</button>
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
    </>
  );
}
