import bcrypt from 'bcryptjs';
import connectDB from '@/lib/db';
import { User } from '@/lib/models';
import { sameOrigin } from '@/lib/auth';

const fail = (error, status = 400) => Response.json({ error }, { status });

export async function POST(request) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const { name, email, password } = (await request.json().catch(() => null)) ?? {};
  if (
    typeof name !== 'string' || !name.trim() || name.length > 100 ||
    typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72
  ) return fail('Enter a name, a valid email and a password of 8 to 72 characters.');

  try {
    await connectDB();
    await User.init();
    // Role is never taken from the request
    await User.create({ name, email: email.trim(), password: await bcrypt.hash(password, 12) });
    return Response.json({}, { status: 201 });
  } catch (error) {
    if (error.code === 11000) return fail('That email is already registered.', 409);
    console.error(error);
    return fail('Registration failed.', 500);
  }
}
