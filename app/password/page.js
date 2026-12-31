import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { ApiForm } from '../components/Forms';

export default async function Password() {
  if (!(await currentUser())) redirect('/login');
  return (
    <>
      <h1>Change password</h1>
      <p className="text-sm">The form clears when the change is saved.</p>
      <ApiForm className="card max-w-md space-y-3" url="/api/password" method="PATCH">
        <label className="field">Current password<input name="current" type="password" required autoComplete="current-password" /></label>
        <label className="field">New password<input name="next" type="password" required minLength={8} maxLength={72} autoComplete="new-password" /></label>
        <button>Change password</button>
      </ApiForm>
    </>
  );
}
