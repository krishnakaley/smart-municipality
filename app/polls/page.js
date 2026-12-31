import { ApiForm } from '@/app/components/Forms';
import Badge from '@/app/components/Badge';
import { currentUser } from '@/lib/auth';
import connectDB from '@/lib/db';
import { Poll } from '@/lib/models';

export default async function Polls() {
  await connectDB();
  const user = await currentUser();
  const admin = user?.role === 'municipal_admin';
  const polls = await Poll.find().sort({ createdAt: -1 }).limit(20).lean();
  return (
    <>
      <h1>Polls</h1>
      {admin && (
        <ApiForm url="/api/polls">
          <input name="question" required maxLength={200} placeholder="Question" aria-label="Question" />
          <textarea name="options" required placeholder="Options, one per line" aria-label="Options" />
          <button>Create poll</button>
        </ApiForm>
      )}
      {!polls.length && <p className="empty">No polls yet.</p>}
      {polls.map((p) => {
        const voted = p.votes.some((v) => String(v.user) === String(user?._id));
        const canVote = user?.role === 'citizen' && !voted && !p.closed;
        return (
          <article key={String(p._id)} className="card space-y-3">
            <h2 className="flex flex-wrap items-center justify-between gap-2">{p.question}{p.closed && <Badge tone="plain">Closed</Badge>}</h2>
            {canVote ? (
              <ApiForm url="/api/polls" method="PATCH">
                <input type="hidden" name="id" value={String(p._id)} />
                {p.options.map((o, i) => (
                  <label key={o} className="flex gap-2"><input type="radio" name="option" value={i} required />{o}</label>
                ))}
                <button>Vote</button>
              </ApiForm>
            ) : (
              <ul className="space-y-2">
                {p.options.map((o, i) => {
                  const count = p.votes.filter((v) => v.option === i).length;
                  return (
                    <li key={o}>
                      <p className="flex justify-between gap-3"><span>{o}</span><span className="muted">{count} {count === 1 ? 'vote' : 'votes'}</span></p>
                      <div className="h-2 rounded bg-mist"><div className="h-2 rounded bg-river" style={{ width: `${p.votes.length ? (count / p.votes.length) * 100 : 0}%` }} /></div>
                    </li>
                  );
                })}
              </ul>
            )}
            {!user && !p.closed && <p className="text-sm">Log in as a citizen to vote.</p>}
            {admin && !p.closed && (
              <ApiForm url="/api/polls" method="PATCH">
                <input type="hidden" name="id" value={String(p._id)} />
                <button>Close poll</button>
              </ApiForm>
            )}
          </article>
        );
      })}
    </>
  );
}
