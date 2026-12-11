import { Activity, Notification, User } from "../models/index.js";

/** Adds a notification for each user, unless they switched that category off (M9-FE-6). */
export async function notify(userIds, { category, title, body = "", href = null }) {
  const ids = [].concat(userIds).filter(Boolean);
  if (!ids.length) return;
  const users = await User.find({ _id: { $in: ids } }).select("notificationPrefs");
  const docs = users.filter((u) => u.notificationPrefs?.[category] !== false).map((u) => ({ userId: u._id, category, title, body, href }));
  if (docs.length) await Notification.insertMany(docs);
}

/** A user's own account history (M2-FE-7). Only actions the system performed are recorded. */
export const recordActivity = (userId, text) => Activity.create({ userId, text });
