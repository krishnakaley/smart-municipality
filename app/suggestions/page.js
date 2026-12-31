import { currentUser } from '@/lib/auth';
import connectDB from '@/lib/db';
import { Suggestion } from '@/lib/models';
import { RESPONSE_STATUSES } from '@/lib/suggestions';
import { ApiForm } from '../components/Forms';
import Badge from '../components/Badge';

const SIZE = 20;

export default async function Suggestions({ searchParams }) {
  const user = await currentUser();
  await connectDB();
  const page = Math.min(Math.max(Math.trunc(Number((await searchParams).page)) || 1, 1), 10000);
  // Sort every suggestion by support before cutting the page; one extra row shows if there is more
  const rows = await Suggestion.aggregate([
    { $match: user?.role === 'municipal_admin' ? {} : { hidden: { $ne: true } } },
    { $addFields: { support: { $size: '$supporters' } } },
    { $sort: { support: -1, createdAt: -1, _id: -1 } },
    { $skip: (page - 1) * SIZE },
    { $limit: SIZE + 1 },
  ]);
  const list = rows.slice(0, SIZE);

  return (
    <>
      <h1>Public consultation</h1>
      <p className="text-sm">Suggestions and support counts inform the municipality. They are not a vote and do not bind any decision.</p>
      {user?.role === 'citizen' && (
        <ApiForm url="/api/suggestions" className="card space-y-3">
          <input name="title" required maxLength={150} placeholder="Your suggestion in one line" aria-label="Title" />
          <textarea name="body" required maxLength={1500} placeholder="Why it matters" aria-label="Description" />
          <button>Post (your name is not shown publicly)</button>
        </ApiForm>
      )}
      {!list.length && <p className="empty">No suggestions yet.</p>}
      {list.map((s) => {
        const supported = s.supporters.some((id) => String(id) === String(user?._id));
        const open = ['open', 'under_consideration'].includes(s.status);
        return (
          <article key={String(s._id)} className="card space-y-3">
            <h2 className="font-semibold">{s.title}</h2>
            <p className="whitespace-pre-wrap">{s.body}</p>
            <p className="muted flex flex-wrap items-center gap-2">
              <Badge status={s.status} />{s.supporters.length} supporting{s.hidden && <Badge tone="bad">Hidden from the public</Badge>}
            </p>
            {s.response && <p className="border-l-4 border-river pl-3">Municipality: {s.response}</p>}
            {user?.role === 'citizen' && open && (
              <ApiForm url={`/api/suggestions/${s._id}`} method="PATCH">
                <button name="support" value={String(!supported)}>{supported ? 'Withdraw support' : 'Support'}</button>
              </ApiForm>
            )}
            {user?.role === 'municipal_admin' && !s.hidden && (
              <ApiForm url={`/api/suggestions/${s._id}`} method="PATCH">
                <select name="status" aria-label="Decision">
                  {RESPONSE_STATUSES.map((v) => <option key={v} value={v}>{v.replaceAll('_', ' ')}</option>)}
                </select>
                <input name="response" required maxLength={1000} placeholder="Public reply" aria-label="Public reply" />
                <button>Reply</button>
              </ApiForm>
            )}
            {user?.role === 'municipal_admin' && (
              <ApiForm url={`/api/suggestions/${s._id}`} method="PATCH">
                <button name="hidden" value={String(!s.hidden)}>{s.hidden ? 'Restore' : 'Hide'}</button>
              </ApiForm>
            )}
          </article>
        );
      })}
      <nav aria-label="Pages" className="flex justify-between">
        {page > 1 ? <a href={`/suggestions?page=${page - 1}`} className="link">Previous</a> : <span />}
        {rows.length > SIZE && <a href={`/suggestions?page=${page + 1}`} className="link">Next</a>}
      </nav>
    </>
  );
}
