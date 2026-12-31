'use client';

export default function Error({ reset }) {
  return (
    <div className="card space-y-3">
      <h1>This page could not load</h1>
      <p>The server or database may be unavailable. Try again in a moment.</p>
      <button onClick={reset}>Try again</button>
    </div>
  );
}
