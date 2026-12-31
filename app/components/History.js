import { day } from '@/lib/dates';

export default function History({ items }) {
  return (
    <ol className="muted space-y-1 border-l-2 border-line pl-3">
      {items.map((h) => (
        <li key={String(h._id)}>
          <span className="font-medium capitalize">{h.to.replaceAll('_', ' ')}</span>, {day(h.at)}{h.remarks && `: ${h.remarks}`}
        </li>
      ))}
    </ol>
  );
}
