const TONES = {
  good: 'bg-emerald-100 text-emerald-900', bad: 'bg-red-100 text-red-900',
  waiting: 'bg-amber-100 text-amber-900', active: 'bg-sky-100 text-sky-900', plain: 'bg-slate-100 text-slate-700',
};
const STATUS = {
  approved: 'good', resolved: 'good', closed: 'plain', accepted: 'good', withdrawn: 'plain',
  unpaid: 'waiting', pending: 'waiting', paid: 'good', cancelled: 'plain',
  rejected: 'bad', declined: 'bad', info_requested: 'waiting', reopened: 'waiting', submitted: 'waiting',
};

export default function Badge({ status, tone = STATUS[status] ?? 'active', children }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-medium capitalize ${TONES[tone]}`}>
      {children ?? status.replaceAll('_', ' ')}
    </span>
  );
}
