import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { Notification } from '@/lib/models';
import { dateTime } from '@/lib/dates';
import { ApiForm } from '../components/Forms';

export default async function Notifications() {
  const user = await currentUser();
  if (!user) redirect('/login');
  const items = await Notification.find({ user: user._id }).sort({ createdAt: -1 }).limit(50).lean();
  return (
    <>
      <h1>Notifications</h1>
      {items.some((n) => !n.read) && <ApiForm url="/api/notifications" method="PATCH"><button>Mark all as read</button></ApiForm>}
      {!items.length && <p>Nothing yet. Status changes will appear here.</p>}
      <ul className="space-y-3">
        {items.map((n) => (
          <li key={String(n._id)} className={`card ${n.read ? 'text-slate-600' : 'border-l-4 border-l-river font-semibold'}`}>
            <Link href={n.link} className="link">{n.text}</Link>
            <p className="text-sm font-normal">{dateTime(n.createdAt)}{!n.read && ', unread'}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
