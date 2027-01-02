import './globals.css';
import Link from 'next/link';
import Nav from '@/app/components/Nav';
import { LogoutButton } from '@/app/components/Forms';
import { connection } from 'next/server';
import { currentUser } from '@/lib/auth';
import { Notification } from '@/lib/models';

export const metadata = { title: process.env.NEXT_PUBLIC_MUNICIPALITY_NAME || 'Smart Municipality' };

export default async function RootLayout({ children }) {
  await connection(); // pages are rendered per request so scripts get the CSP nonce
  // The header must still render if the database is unreachable
  const user = await currentUser().catch(() => null);
  const unread = user ? await Notification.countDocuments({ user: user._id, read: false }).catch(() => 0) : 0;
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <a href="#content" className="sr-only focus:not-sr-only focus:bg-white focus:p-2">Skip to content</a>
        <header className="border-b-4 border-flag bg-ink text-white">
          <div className="mx-auto max-w-4xl px-1">
            <div className="flex flex-wrap items-center justify-between gap-x-4">
              <Link href="/" className="px-3 py-3 text-lg font-bold">{process.env.NEXT_PUBLIC_MUNICIPALITY_NAME || 'Smart Municipality'}</Link>
              <div className="flex flex-wrap items-center">
                <Nav label="Your account" className="text-sm" links={!user ? [['/login', 'Log in']] : [
                  ...(user.role === 'municipal_admin' ? [['/admin', 'Admin']] : [['/dashboard', 'Dashboard'], ['/complaints', 'Complaints']]),
                  ...(user.role === 'citizen' ? [['/payments', 'Payments'], ['/profile', 'Profile']] : []),
                  ['/notifications', unread ? `Notifications (${unread})` : 'Notifications'],
                  ['/password', 'Password'],
                ]} />
                {user && <div className="px-3 py-1 text-sm"><LogoutButton /></div>}
              </div>
            </div>
            <Nav label="Site" className="border-t border-white/15" links={[
              ['/', 'Home'], ['/notices', 'Notices'], ['/departments', 'Departments'], ['/polls', 'Polls'],
              ['/suggestions', 'Consultation'], ['/about', 'About'], ['/contact', 'Contact'],
            ]} />
          </div>
        </header>
        <p className="border-b border-line p-2 text-center text-sm">Demonstration system: staff accounts, services, fees and records are sample data.</p>
        <main id="content" className="mx-auto w-full max-w-4xl flex-1 space-y-5 px-4 py-8">{children}</main>
        <footer className="border-t border-line p-4 text-center text-sm">Academic prototype. It does not issue official documents.</footer>
      </body>
    </html>
  );
}
