import { isValidObjectId } from 'mongoose';
import { record } from '@/lib/activity';
import { currentUser, sameOrigin } from '@/lib/auth';
import cloudinary from '@/lib/cloudinary';
import { detectFormat, MAX_BYTES, MAX_FILES, UPLOAD_STATUSES } from '@/lib/files';
import { Application } from '@/lib/models';

const fail = (error, status = 400) => Response.json({ error }, { status });

export async function POST(request, { params }) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const user = await currentUser();
  if (!user) return fail('Please log in.', 401);
  if (user.role !== 'citizen') return fail('Only the applicant can add documents.', 403);
  const { id } = await params;
  if (!isValidObjectId(id)) return fail('Application not found.', 404);

  const filter = {
    _id: id, citizen: user._id, status: { $in: UPLOAD_STATUSES },
    [`documents.${MAX_FILES - 1}`]: { $exists: false },
  };
  const application = await Application.findOne(filter, 'trackingNo').lean();
  if (!application) return fail('Documents cannot be added to this application now.', 409);

  const file = (await request.formData().catch(() => null))?.get('file');
  if (!file?.size || file.size > MAX_BYTES) return fail('Choose a file up to 4 MB.');
  const bytes = Buffer.from(await file.arrayBuffer());
  const format = detectFormat(bytes);
  if (!format) return fail('Only PDF, JPG and PNG files are accepted.');

  let uploaded;
  try {
    uploaded = await new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          { folder: 'smart-municipality/documents', type: 'authenticated', resource_type: 'image' },
          (error, result) => (error ? reject(error) : resolve(result))
        )
        .end(bytes);
    });
    const result = await Application.updateOne(filter, {
      $push: { documents: { name: file.name.slice(0, 120), publicId: uploaded.public_id, format, at: new Date() } },
    }, { runValidators: true });
    if (!result.modifiedCount) throw new Error('Application changed during upload');
  } catch (error) {
    console.error('Document upload failed:', error);
    if (uploaded) {
      await cloudinary.uploader
        .destroy(uploaded.public_id, { type: 'authenticated', resource_type: 'image' })
        .catch(console.error);
    }
    return fail('Upload failed. Try again.', 500);
  }
  await record(user, 'document uploaded', application.trackingNo);
  return Response.json({}, { status: 201 });
}
