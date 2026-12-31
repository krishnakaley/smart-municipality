import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { AuditEntry } from '@/lib/models';
import { dateTime } from '@/lib/dates';

const SIZE = 30;

export default async function Audit({ searchParams }) {
  const user = await currentUser();
  if (user?.role !== 'municipal_admin') redirect('/login');
  const page = Math.min(Math.max(Math.trunc(Number((await searchParams).page)) || 1, 1), 10000);
  const rows = await AuditEntry.find().sort({ createdAt: -1, _id: -1 }).skip((page - 1) * SIZE).limit(SIZE + 1).lean();
  return (
    <>
      <h1>Audit log</h1>
      {!rows.length && <p>No entries on this page.</p>}
      <ul className="divide-y divide-line rounded-lg border border-line bg-white">
        {rows.slice(0, SIZE).map((e) => (
          <li key={String(e._id)} className="p-3">
            <p>{e.actorName} ({e.role.replaceAll('_', ' ')}): {e.action.replaceAll('_', ' ')}, {e.target}</p>
            <p className="text-sm text-slate-600">{dateTime(e.createdAt)}</p>
          </li>
        ))}
      </ul>
      <nav aria-label="Pages" className="flex justify-between">
        {page > 1 ? <Link href={`/audit?page=${page - 1}`} className="link">Newer</Link> : <span />}
        {rows.length > SIZE && <Link href={`/audit?page=${page + 1}`} className="link">Older</Link>}
      </nav>
    </>
  );
}
