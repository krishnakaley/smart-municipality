import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isValidObjectId } from 'mongoose';
import connectDB from '@/lib/db';
import { Service } from '@/lib/models';

export default async function ServiceDetail({ params }) {
  const { id } = await params;
  if (!isValidObjectId(id)) notFound();
  await connectDB();
  const service = await Service.findOne({ _id: id, active: { $ne: false } }).lean();
  if (!service) notFound();
  return (
    <>
      <h1>{service.name}</h1>
      <p>{service.description}</p>
      <p><strong>Required:</strong> {service.requirements}</p>
      <p><strong>Department:</strong> {service.department}</p>
      <p className="whitespace-pre-wrap"><strong>Eligibility:</strong> {service.eligibility || 'Not specified'}</p>
      <p><strong>Fee:</strong> {service.fee ? `Rs. ${service.fee}` : 'Free'}</p>
      <p><strong>Processing time:</strong> {service.processingDays == null ? 'Not specified' : `${service.processingDays} ${service.processingDays === 1 ? 'day' : 'days'}`}</p>
      <Link href={`/dashboard?service=${service._id}`} className="btn">Apply for this service</Link>
    </>
  );
}
