import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { MAX_WARD } from '@/lib/profile';
import { ApiForm } from '../components/Forms';

export default async function Profile() {
  const user = await currentUser();
  if (user?.role !== 'citizen') redirect('/login');
  return (
    <>
      <h1>My profile</h1>
      <p className="text-sm">{user.email}. Set your ward to receive alerts for your area.</p>
      {/* The key remounts the form so it shows the saved values after saving */}
      <ApiForm className="card max-w-md space-y-3" url="/api/profile" method="PATCH" key={String(user.updatedAt)}>
        <label className="field">Name<input name="name" required maxLength={100} defaultValue={user.name} /></label>
        <label className="field">Ward<input name="ward" type="number" min="1" max={MAX_WARD} defaultValue={user.ward ?? ''} /></label>
        <label className="field">Phone<input name="phone" maxLength={20} defaultValue={user.phone} /></label>
        <label className="field">Address<input name="address" maxLength={200} defaultValue={user.address} /></label>
        <button>Save</button>
      </ApiForm>
    </>
  );
}
