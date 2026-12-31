'use client';
import { useState } from 'react';
import { signIn } from 'next-auth/react';

export default function Login() {
  const [register, setRegister] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      if (register) {
        const response = await fetch('/api/register', { method: 'POST', body: JSON.stringify(body) });
        if (!response.ok) return setError((await response.json()).error);
      }
      const result = await signIn('credentials', { ...body, redirect: false });
      if (!result.ok) return setError(result.error === 'TOO_MANY_ATTEMPTS'
        ? 'Too many attempts. Try again in 15 minutes.'
        : 'Invalid email or password.');
      window.location.assign('/dashboard');
    } catch {
      setError('Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card mx-auto max-w-md space-y-4">
      <h1>{register ? 'Register' : 'Log in'}</h1>
      {register && <label className="field">Name<input name="name" required maxLength={100} /></label>}
      <label className="field">Email<input name="email" type="email" required /></label>
      <label className="field">Password<input name="password" type="password" required minLength={8} /></label>
      {error && <p role="alert" >{error}</p>}
      <button disabled={busy} className="w-full">{register ? 'Create account' : 'Log in'}</button>
      <p className="text-center">
        <button type="button" className="bg-transparent p-1 text-river underline hover:bg-transparent hover:text-ink" onClick={() => { setRegister(!register); setError(''); }}>
          {register ? 'I already have an account' : 'Create a citizen account'}
        </button>
      </p>
    </form>
  );
}
