import Link from 'next/link';
import connectDB from '@/lib/db';
import { listDepartments } from '@/lib/departments';
import { Service } from '@/lib/models';

export default async function Departments() {
  await connectDB();
  const [all, services] = await Promise.all([
    listDepartments(),
    Service.find({ active: { $ne: false } }, 'name department').sort({ name: 1 }).lean(),
  ]);
  const departments = all.filter((d) => d.active);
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
