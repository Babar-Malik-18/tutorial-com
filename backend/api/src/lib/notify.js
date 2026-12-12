import { Activity, Notification, User } from "../models/index.js";

/** The app's mailer, set once by createApp, so important notifications can also go out by email. */
let notificationMailer = null;
export const setNotificationMailer = (mailer) => {
  notificationMailer = mailer;
};

/**
 * Adds a notification for each user, unless they switched that category off (M9-FE-6). With `email: true` (decisions a user
 * is waiting for: content published or returned, a Tutor application or withdrawal decided, an account suspended) it is also
 * emailed to everyone who keeps email notifications on. Email is best effort: a mail failure never fails the action.
 */
export async function notify(userIds, { category, title, body = "", href = null, email = false }) {
  const ids = [].concat(userIds).filter(Boolean);
  if (!ids.length) return;
  const users = await User.find({ _id: { $in: ids } }).select("email notificationPrefs");
  const wanted = users.filter((u) => u.notificationPrefs?.[category] !== false);
  const docs = wanted.map((u) => ({ userId: u._id, category, title, body, href }));
  if (docs.length) await Notification.insertMany(docs);
  if (!email || !notificationMailer) return;
  const mailer = notificationMailer;
  await Promise.all(
    wanted
      .filter((u) => u.notificationPrefs?.email !== false)
      .map((u) => mailer.send({ to: u.email, kind: "notification", title, body, href }).catch(() => console.error("Notification email failed."))),
  );
}

/** A user's own account history (M2-FE-7). Only actions the system performed are recorded. */
export const recordActivity = (userId, text) => Activity.create({ userId, text });
