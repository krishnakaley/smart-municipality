import Link from 'next/link';
import { PAGE_SIZE } from '@/lib/queue';

const label = (s) => s.replaceAll('_', ' ');

export function QueueFilters({ path, queue, statuses }) {
  return (
    <form action={path} className="flex flex-wrap gap-2">
      <select name="status" key={queue.view} defaultValue={queue.view} aria-label="Status" className="!w-auto">
        <option value="open">All open</option>
        <option value="done">All finished</option>
        {[...statuses.open, ...statuses.done].map((s) => <option key={s} value={s}>{label(s)}</option>)}
      </select>
      <input name="q" key={queue.q} defaultValue={queue.q} maxLength={30} placeholder="Tracking no."
        aria-label="Tracking number" className="min-w-0 flex-1" />
      <button>Search</button>
    </form>
  );
}

export function Pager({ path, queue, total }) {
  const pages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  const href = (page) => `${path}?${new URLSearchParams({ status: queue.view, q: queue.q, page })}`;
  return (
    <nav aria-label="Pages" className="flex justify-between text-sm">
      {queue.page > 1 ? <Link href={href(Math.min(queue.page - 1, pages))} className="link">Previous</Link> : <span />}
      <span>Page {queue.page} of {pages} ({total} found)</span>
      {queue.page < pages ? <Link href={href(queue.page + 1)} className="link">Next</Link> : <span />}
    </nav>
  );
}
