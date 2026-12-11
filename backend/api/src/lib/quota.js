import { User } from "../models/index.js";

/**
 * Takes one unit of a per-user quota stored on the user as `{ since, count }`, atomically: a window that is over starts
 * again, then a unit is taken only if one is left. Parallel requests can never exceed the limit. Returns true when taken.
 */
export async function takeQuota(userId, field, limit, windowMs) {
  const now = new Date();
  await User.updateOne({ _id: userId, $or: [{ [`${field}.since`]: null }, { [`${field}.since`]: { $lte: new Date(now - windowMs) } }] }, { [field]: { since: now, count: 0 } });
  return Boolean(await User.findOneAndUpdate({ _id: userId, [`${field}.count`]: { $lt: limit } }, { $inc: { [`${field}.count`]: 1 } }));
}
