import { AuditEntry, Notification } from './models.js';

const words = (status) => status.replaceAll('_', ' ');

// Who should hear about a change. The person who made it is never told.
export function recipients(kind, record, to, actorId) {
  const link = kind === 'application' ? '/dashboard' : '/complaints';
  const text = `${kind === 'application' ? 'Application' : 'Complaint'} ${record.trackingNo} is now ${words(to)}.`;
  const list = [{ user: record.citizen, text, link }];
  if (kind === 'complaint' && record.assignee) {
    list.push({
      user: record.assignee, link,
      text: to === 'assigned' ? `Complaint ${record.trackingNo} was assigned to you.` : text,
    });
  }
  return list.filter((n) => String(n.user) !== String(actorId));
}

// The change is already saved, so a failure here is logged and not shown to the user
export async function record(actor, action, target, notifications = []) {
  try {
    await AuditEntry.create({ actor: actor._id, actorName: actor.name, role: actor.role, action, target });
    if (notifications.length) await Notification.insertMany(notifications);
  } catch (error) {
    console.error('Could not record activity', error);
  }
}
