'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';

export function ApiForm({ url, method = 'POST', children, className = 'space-y-2' }) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event) {
    event.preventDefault();
    // Buttons that are hard to undo carry the question to ask first
    const question = event.nativeEvent.submitter?.dataset.confirm;
    if (question && !window.confirm(question)) return;
    const form = event.currentTarget;
    const data = new FormData(form, event.nativeEvent.submitter);
    setBusy(true);
    setError('');
    setDone(false);
    try {
      // Files go as multipart; everything else as JSON
      const options = [...data.values()].some((v) => v instanceof File)
        ? { method, body: data }
        : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(data)) };
      const response = await fetch(url, options);
      const result = await response.json();
      if (!response.ok) return setError(result.error);
      form.reset();
      setDone(true);
      router.refresh();
    } catch {
      setError('Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  // Enter in a text box would press the first action button (approve, close, withdraw),
  // so where there is a choice of actions it has to be clicked
  function keyDown(event) {
    if (event.key === 'Enter' && event.target.tagName === 'INPUT' && event.currentTarget.querySelector('button[name]'))
      event.preventDefault();
  }

  return (
    <form onSubmit={submit} onKeyDown={keyDown} className={className}>
      <fieldset disabled={busy} className="space-y-2">{children}</fieldset>
      {error && <p role="alert" >{error}</p>}
      {done && <p role="status" className="text-sm font-medium text-emerald-800">Done.</p>}
    </form>
  );
}

export const LogoutButton = () => <button className="border border-white/40 bg-transparent px-3 py-1 hover:bg-white/10" onClick={() => signOut({ callbackUrl: '/' })}>Log out</button>;
