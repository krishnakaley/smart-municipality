import { randomBytes } from 'node:crypto';
import { isValidObjectId } from 'mongoose';
import { record } from '@/lib/activity';
import { currentUser, sameOrigin } from '@/lib/auth';
import { Application, Service } from '@/lib/models';
import { APPLICATION_STATUSES } from '@/lib/queue';

const fail = (error, status = 400) => Response.json({ error }, { status });
const duplicate = () => fail('You already have an open application for this service.', 409);

export async function POST(request) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const user = await currentUser();
  if (!user) return fail('Please log in.', 401);
  if (user.role !== 'citizen') return fail('Only citizens can apply.', 403);

  const { serviceId, details } = (await request.json().catch(() => null)) ?? {};
  if (!isValidObjectId(serviceId) || typeof details !== 'string' || !details.trim() || details.length > 2000)
    return fail('Choose a service and describe your request.');
  const service = await Service.findById(serviceId).lean();
  if (!service || service.active === false) return fail('Service not found.', 404);
  const open = { citizen: user._id, service: service._id, status: { $in: APPLICATION_STATUSES.open } };
  if (await Application.exists(open)) return duplicate();

  const trackingNo = `APP-${new Date().getFullYear()}-${randomBytes(4).toString('hex').toUpperCase()}`;
  await Application.init(); // the unique index must exist before the first insert
  try {
    await Application.create({
      trackingNo, citizen: user._id, service: service._id, department: service.department, details,
      fee: service.fee ?? 0, // from the stored service, never from the request
      history: [{ to: 'submitted', by: user._id, at: new Date() }],
    });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.citizen) return duplicate();
    throw error;
  }
  await record(user, 'application filed', trackingNo);
  return Response.json({ trackingNo }, { status: 201 });
}
