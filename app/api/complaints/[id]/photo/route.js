import { isValidObjectId } from 'mongoose';
import { record } from '@/lib/activity';
import cloudinary from '@/lib/cloudinary';
import { complaintScope } from '@/lib/complaints';
import { detectFormat, MAX_BYTES } from '@/lib/files';
import { Complaint } from '@/lib/models';
import { currentUser, sameOrigin } from '@/lib/auth';
const fail = (error, status = 400) => Response.json({ error }, { status });

const STORE = { type: 'authenticated', resource_type: 'image' };

export async function POST(request, { params }) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const user = await currentUser();
  if (!user) return fail('Please log in.', 401);
  if (user.role !== 'citizen') return fail('Only the person who reported it can add a photo.', 403);
  const { id } = await params;
  if (!isValidObjectId(id)) return fail('Complaint not found.', 404);
  const filter = { _id: id, citizen: user._id, status: { $nin: ['closed', 'rejected'] }, 'photo.publicId': null };
  const complaint = await Complaint.findOne(filter, 'trackingNo').lean();
  if (!complaint) return fail('A photo cannot be added to this complaint.', 409);

  const file = (await request.formData().catch(() => null))?.get('file');
  if (!file?.size || file.size > MAX_BYTES) return fail('Choose a photo up to 4 MB.');
  const bytes = Buffer.from(await file.arrayBuffer());
  const format = detectFormat(bytes);
  if (!['jpg', 'png'].includes(format)) return fail('Only JPG and PNG photos are accepted.');

  let uploaded;
  try {
    uploaded = await new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream({ folder: 'smart-municipality/complaints', ...STORE }, (error, result) => (error ? reject(error) : resolve(result)))
        .end(bytes);
    });
    const result = await Complaint.updateOne(filter, { photo: { publicId: uploaded.public_id, format } });
    if (!result.modifiedCount) throw new Error('Complaint changed during upload');
  } catch (error) {
    console.error('Photo upload failed:', error);
    if (uploaded) await cloudinary.uploader.destroy(uploaded.public_id, STORE).catch(console.error);
    return fail('Upload failed. Try again.', 500);
  }
  await record(user, 'complaint photo added', complaint.trackingNo);
  return Response.json({}, { status: 201 });
}

export async function GET(request, { params }) {
  const user = await currentUser();
  if (!user) return fail('Please log in.', 401);
  const { id } = await params;
  if (!isValidObjectId(id)) return fail('Photo not found.', 404);
  const complaint = await Complaint.findOne({ _id: id, ...complaintScope(user) }, 'photo').lean();
  if (!complaint?.photo?.publicId) return fail('Photo not found.', 404);

  const { publicId, format } = complaint.photo;
  const url = cloudinary.utils.private_download_url(publicId, format, { ...STORE, expires_at: Math.floor(Date.now() / 1000) + 60 });
  const stored = await fetch(url, { cache: 'no-store' });
  if (!stored.ok) return fail('Could not load the photo.', 502);
  return new Response(stored.body, {
    headers: { 'Content-Type': format === 'png' ? 'image/png' : 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}
