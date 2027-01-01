import Link from 'next/link';
import connectDB from '@/lib/db';
import { day } from '@/lib/dates';
import { Notice, Service } from '@/lib/models';
import Badge from './components/Badge';

export const dynamic = 'force-dynamic';

export default async function Home() {
  await connectDB();
  const [services, notices] = await Promise.all([
    Service.find({ active: { $ne: false } }, 'name description').sort({ name: 1 }).lean(),
    Notice.find({ archived: false }).sort({ createdAt: -1 }).limit(3).lean(),
  ]);
  return (
    <>
      <section className="space-y-4 rounded-xl bg-white p-6 sm:p-8 border border-line border-t-4 border-t-river">
        <h1>Municipal services online</h1>
        <p className="max-w-xl">Apply for a service, report a problem in your ward, and follow what happens next.</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/dashboard" className="btn">Apply for a service</Link>
          <Link href="/complaints" className="btn-quiet">Report a problem</Link>
        </div>
      </section>
      <div className="grid gap-6 pt-2 md:grid-cols-[3fr_2fr]">
        <div className="space-y-3">
          <h2>Services</h2>
          {!services.length && <p className="empty">No services are published yet.</p>}
          <ul className="divide-y divide-line rounded-lg border border-line bg-white">
            {services.map((s) => (
              <li key={String(s._id)} className="p-4">
                <Link href={`/services/${s._id}`} className="link">{s.name}</Link>
                <p className="muted">{s.description}</p>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-3">
          <h2>Latest notices</h2>
          {!notices.length && <p className="empty">There are no notices.</p>}
          {notices.map((n) => (
            <article key={String(n._id)} className={`card space-y-1 ${n.category === 'Emergency' ? 'border-l-4 border-l-flag' : ''}`}>
              <Badge tone={n.category === 'Emergency' ? 'bad' : 'plain'}>{n.category}</Badge>
              <p className="font-semibold">{n.title}</p>
              <p className="muted">{day(n.createdAt)}{n.ward && `, ward ${n.ward}`}</p>
            </article>
          ))}
          <Link href="/notices" className="link">All notices</Link>
        </div>
      </div>
    </>
  );
}
