import { httpCatalog } from "./catalog";
import { hydrate, refresh, request } from "./remote";

let last = null; // the marks of the previous check: { userId, latest, unread, catalog, work }
let checking = false;

/**
 * Asks the server whether anything changed (GET /notifications/pulse) and loads only what did: a new notification brings the
 * whole mirror up to date, a publication reloads the public catalog, and a step in the review reloads the content lists. So a
 * Tutor's upload is on the Admin's screen, and an approved course is on everyone's, within seconds.
 */
export async function pulse(user) {
  if (checking) return;
  checking = true;
  try {
    const now = await request("/notifications/pulse");
    const before = last?.userId === user.id ? last : null;
    last = { userId: user.id, ...now };
    if (!before) return; // the first check only learns the marks: the screens have just loaded
    const jobs = [];
    if (now.catalog !== before.catalog) jobs.push(httpCatalog.load());
    if (now.latest !== before.latest) jobs.push(hydrate(user));
    else {
      if (now.unread !== before.unread) jobs.push(refresh.notifications(user.id)); // read on another device
      if (now.work !== before.work) {
        jobs.push(refresh.content());
        if (user.roles.includes("admin")) jobs.push(refresh.checkers());
      }
    }
    await Promise.allSettled(jobs);
  } catch (error) {
    if (error.code === "UNAUTHENTICATED") await hydrate(user); // signs the user out, for example when the account was suspended
    // offline or waking up: the next check tries again
  } finally {
    checking = false;
  }
}
