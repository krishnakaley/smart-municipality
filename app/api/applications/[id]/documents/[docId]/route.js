import { isValidObjectId } from 'mongoose';
import { record } from '@/lib/activity';
import { currentUser } from '@/lib/auth';
import cloudinary from '@/lib/cloudinary';
import { Application } from '@/lib/models';
import { scope } from '@/lib/workflow';

const notFound = () => Response.json({ error: 'Document not found.' }, { status: 404 });
const TYPES = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg' };

export async function GET(request, { params }) {
  const user = await currentUser();
  if (!user) return Response.json({ error: 'Please log in.' }, { status: 401 });
  const { id, docId } = await params;
  if (!isValidObjectId(id) || !isValidObjectId(docId)) return notFound();

  const application = await Application.findOne({ _id: id, ...scope(user) }).lean();
  const document = application?.documents?.find((d) => String(d._id) === docId);
  if (!document) return notFound();

  // The short-lived storage link stays on the server; the browser only sees this route
  const url = cloudinary.utils.private_download_url(document.publicId, document.format, {
    type: 'authenticated', resource_type: 'image', expires_at: Math.floor(Date.now() / 1000) + 60,
  });
  const stored = await fetch(url, { cache: 'no-store' });
  if (!stored.ok) return Response.json({ error: 'Could not load the file.' }, { status: 502 });

  await record(user, 'document downloaded', application.trackingNo);

  return new Response(stored.body, {
    headers: {
      'Content-Type': TYPES[document.format],
      'Content-Disposition': `attachment; filename="document.${document.format}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
