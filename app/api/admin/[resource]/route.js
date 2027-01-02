import bcrypt from 'bcryptjs';
import { isValidObjectId } from 'mongoose';
import { record } from '@/lib/activity';
import { parse, serviceChange, STAFF_ROLES } from '@/lib/admin';
import { currentUser, sameOrigin } from '@/lib/auth';
import { activeNames, blockers, ensureDepartments, renameDepartment, saveRouting } from '@/lib/departments';
import { Complaint, Department, Notice, Service, User } from '@/lib/models';

const MODELS = { departments: Department, notices: Notice, services: Service, users: User };
const fail = (error, status = 400) => Response.json({ error }, { status });

async function changeDepartment(admin, input) {
  if (input.routing) {
    if (!(await saveRouting(input))) return fail('Choose an active department for every category.');
    await record(admin, 'changed complaint routing', 'complaint categories');
    return Response.json({});
  }
  if (!isValidObjectId(input.id)) return fail('Invalid request.');
  const department = await Department.findById(input.id).lean();
  if (!department) return fail('Record not found.', 404);

  if (['true', 'false'].includes(input.active)) {
    const active = input.active === 'true';
    const inUse = active ? [] : await blockers(department);
    if (inUse.length) return fail(`Still in use (${inUse.join(', ')}). Move or finish these first.`, 409);
    await Department.updateOne({ _id: input.id }, { active });
    await record(admin, active ? 'restored department' : 'retired department', department.name);
  } else {
    const data = parse.departments(input);
    if (!data) return fail('Enter a name of up to 60 characters.');
    await renameDepartment(input.id, data.name);
    await record(admin, 'renamed department', `${department.name} to ${data.name}`);
  }
  return Response.json({});
}

async function moveStaff(admin, input, departments) {
  if (!departments.includes(input.department)) return fail('Choose an active department.');
  const staff = await User.findOneAndUpdate(
    { _id: input.id, role: { $in: STAFF_ROLES }, department: { $ne: input.department } },
    { department: input.department }
  ).lean(); // the record as it was before the move
  if (!staff) return fail('Choose a different department.');

  // Work stays with the old department, whose head has to give it to someone else
  const open = await Complaint.countDocuments({ assignee: staff._id, status: { $in: ['assigned', 'in_progress', 'reopened'] } });
  const heads = open
    ? await User.find({ role: 'department_head', department: staff.department, active: true }, '_id').lean()
    : [];
  await record(admin, `moved staff to ${input.department}`, staff.email, heads.map((head) => ({
    user: head._id, link: '/complaints',
    text: `${staff.name.slice(0, 80)} moved to another department. Reassign their open complaints: ${open}.`,
  })));
  return Response.json({});
}

async function handle(request, { params }) {
  if (!sameOrigin(request)) return fail('Forbidden.', 403);
  const admin = await currentUser();
  if (!admin) return fail('Please log in.', 401);
  if (admin.role !== 'municipal_admin') return fail('Administrators only.', 403);
  const { resource } = await params;
  if (!Object.hasOwn(MODELS, resource)) return fail('Not found.', 404);
  const input = (await request.json().catch(() => null)) ?? {};

  try {
    await ensureDepartments();
    if (resource === 'departments' && request.method === 'PATCH') return await changeDepartment(admin, input);
    const departments = await activeNames();
    if (request.method === 'POST') {
      const data = parse[resource](input, departments);
      if (!data) return fail('Check the fields and try again.');
      if (resource === 'users') data.password = await bcrypt.hash(data.password, 12);
      if (resource === 'notices') data.author = admin._id;
      await MODELS[resource].init();
      await MODELS[resource].create(data);
      // Targeted alert: a ward notice is pushed to the citizens of that ward
      const residents = resource === 'notices' && data.ward
        ? await User.find({ role: 'citizen', ward: data.ward, active: true }, '_id').lean().catch(() => [])
        : [];
      await record(admin, `created ${resource.slice(0, -1)}`, data.email ?? data.name ?? data.title,
        residents.map((r) => ({ user: r._id, link: '/notices', text: `Ward ${data.ward} alert: ${data.title.trim()}` })));
      return Response.json({}, { status: 201 });
    }

    if (!isValidObjectId(input.id)) return fail('Invalid request.');
    if (resource === 'users' && input.department) return await moveStaff(admin, input, departments);
    let result;
    let oldFee, newFee;
    if (resource === 'notices') {
      const data = input.archived ? { archived: input.archived === 'true' } : parse.notices(input);
      if (!data) return fail('Check the fields and try again.');
      result = await Notice.updateOne({ _id: input.id }, data, { runValidators: true });
    } else if (resource === 'users' && ['true', 'false'].includes(input.active)) {
      // Only staff accounts can be switched on or off here
      const filter = { _id: input.id, role: { $in: STAFF_ROLES } };
      if (input.active === 'true' && !(await User.exists({ ...filter, department: { $in: departments } })) && (await User.exists(filter)))
        return fail('Their department is retired. Restore it first.', 409);
      result = await User.updateOne(filter, { active: input.active === 'true' });
    } else if (resource === 'services') {
      const data = input.active ? { active: input.active === 'true' } : parse.services(input, departments);
      if (!data) return fail('Check the fields and try again.');
      if (data.active && !(await Service.exists({ _id: input.id, department: { $in: departments } })))
        return fail('Restore its department first, or move the service to another one.', 409);
      // Returns the service as it was before this edit, so the old fee cannot be misread
      const before = await Service.findOneAndUpdate({ _id: input.id }, data, { runValidators: true }).lean();
      result = { matchedCount: before ? 1 : 0 };
      [oldFee, newFee] = [before?.fee, data.fee];
    } else return fail('That change is not supported.');
    if (!result.matchedCount) return fail('Record not found.', 404);
    const changed = await MODELS[resource].findById(input.id).select('email name title active archived').lean();
    const action = resource === 'services'
      ? (input.active ? (changed.active ? 'restored service' : 'retired service') : 'edited service')
      : resource === 'users' ? (changed.active ? 'activated user' : 'deactivated user')
      : input.archived ? (changed.archived ? 'archived notice' : 'restored notice') : 'edited notice';
    const target = changed.email ?? changed.title ?? changed.name;
    await record(admin, action, resource === 'services' ? serviceChange(target, oldFee, newFee) : target);
    return Response.json({});
  } catch (error) {
    if (error.code === 11000) return fail('That name or email already exists.', 409);
    console.error(error);
    return fail('Could not save.', 500);
  }
}

export { handle as POST, handle as PATCH };
