import connectDB from '@/lib/db';
import { Notice } from '@/lib/models';
import { day } from '@/lib/dates';
import Badge from '../components/Badge';

export const dynamic = 'force-dynamic';

export default async function Notices() {
  await connectDB();
  const notices = await Notice.find({ archived: false }).sort({ createdAt: -1 }).limit(50).lean();
  return (
    <>
      <h1>Public notices</h1>
      {!notices.length && <p className="empty">There are no notices.</p>}
      {notices.map((n) => (
        <article key={String(n._id)} className={`card space-y-2 ${n.category === 'Emergency' ? 'border-l-4 border-l-flag' : ''}`}>
          <p className="muted flex flex-wrap items-center gap-2">
            <Badge tone={n.category === 'Emergency' ? 'bad' : 'plain'}>{n.category}</Badge>
            {day(n.createdAt)}{n.ward && `, ward ${n.ward}`}
          </p>
          <h2 className="font-semibold">{n.title}</h2>
          <p className="whitespace-pre-wrap">{n.body}</p>
        </article>
      ))}
    </>
  );
}
