import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="card space-y-3">
      <h1>Page not found</h1>
      <p>The address may be wrong, or this item is no longer published.</p>
      <Link href="/" className="btn">Go to the home page</Link>
    </div>
  );
}
