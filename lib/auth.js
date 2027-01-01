import bcrypt from 'bcryptjs';
import { cache } from 'react';
import { getServerSession } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import connectDB from './db';
import { User } from './models';
import { allowAttempt, attemptKeys, clearAttempt } from './rateLimit';

export const authOptions = {
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(input, request) {
        if (typeof input?.email !== 'string' || typeof input?.password !== 'string') return null;
        await connectDB();
        const email = input.email.trim().toLowerCase();
        const keys = attemptKeys(email, request?.headers);
        if (!(await allowAttempt(keys))) throw new Error('TOO_MANY_ATTEMPTS');
        const user = await User.findOne({ email }).select('+password');
        if (!user?.active || !(await bcrypt.compare(input.password, user.password))) return null;
        await clearAttempt(keys);
        return { id: String(user._id) };
      },
    }),
  ],
  session: { strategy: 'jwt', maxAge: 8 * 60 * 60 },
  pages: { signIn: '/login' },
  callbacks: {
    jwt: ({ token, user }) => (user ? { ...token, id: user.id } : token),
    session: ({ session, token }) => ({ ...session, user: { id: token.id } }),
  },
};

// Role and department are read from the database each time, so changes apply at once
// cache() shares one lookup between the layout and the page of the same request
export const currentUser = cache(async () => {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  await connectDB();
  return User.findOne({ _id: session.user.id, active: true }).lean();
});

export function sameOrigin(request) {
  const origin = request.headers.get('origin');
  return Boolean(origin) && URL.canParse(origin) && new URL(origin).host === request.headers.get('host');
}
