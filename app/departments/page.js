import Link from 'next/link';
import connectDB from '@/lib/db';
import { listDepartments } from '@/lib/departments';
import { Service } from '@/lib/models';

export default async function Departments() {
  await connectDB();
  const departments = (await listDepartments()).filter((d) => d.active);
  const services = await Service.find({ active: { $ne: false } }).sort({ name: 1 }).lean();
  return (
    <>
      <h1>Departments</h1>
      {departments.map((d) => (
        <section key={String(d._id)} className="card space-y-2">
          <h2 className="font-semibold">{d.name}</h2>
          {d.categories.length > 0 && <p className="text-sm">Handles complaints: {d.categories.join(', ')}</p>}
          {services.filter((s) => s.department === d.name).map((s) => (
            <p key={String(s._id)}><Link href={`/services/${s._id}`} className="link">{s.name}</Link></p>
          ))}
        </section>
      ))}
    </>
  );
}
