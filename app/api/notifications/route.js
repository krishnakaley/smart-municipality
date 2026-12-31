import { currentUser, sameOrigin } from '@/lib/auth';
import { Notification } from '@/lib/models';

// Marks the signed-in person's own notifications as read
export async function PATCH(request) {
  if (!sameOrigin(request)) return Response.json({ error: 'Forbidden.' }, { status: 403 });
  const user = await currentUser();
  if (!user) return Response.json({ error: 'Please log in.' }, { status: 401 });
  await Notification.updateMany({ user: user._id, read: false }, { read: true });
  return Response.json({});
}
