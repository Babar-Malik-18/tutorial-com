/**
 * The appeal rule for anything an Admin removed (owner's decisions, 2026-12-13): the first appeal within APPEAL_WINDOW of the
 * removal, a second only after the first was rejected and APPEAL_WINDOW has passed since; never more than two.
 */
export const APPEAL_WINDOW = 30 * 24 * 60 * 60 * 1000;
export const MAX_APPEALS = 2;

/**
 * When content an Admin removed is deleted for good (owner's request, 2026-12-28), or null while an appeal waits: when the time
 * for the first appeal ends, or 30 days after the last one was rejected. After a rejected first appeal the Tutor waits 30 days
 * and then has 30 days to send the second.
 */
export function deletionDate(removedAt, appeals) {
  if (appeals.some((a) => a.status === "Pending")) return null;
  const last = appeals.at(-1);
  const from = last ? last.decidedAt : removedAt;
  return new Date(from.getTime() + APPEAL_WINDOW * (last && appeals.length < MAX_APPEALS ? 2 : 1));
}

/** Whether an appeal of this removal may be sent now, and if not, why and from when. `appeals`: those of this removal, oldest first. */
export function nextAppeal(removedAt, appeals) {
  if (appeals.some((a) => a.status === "Pending")) return { canAppeal: false, why: "Your appeal is waiting for a decision.", nextAppealAt: null };
  if (appeals.length >= MAX_APPEALS) return { canAppeal: false, why: "You have used both appeals for this removal.", nextAppealAt: null };
  const now = Date.now();
  if (appeals.length === 0) {
    const closes = removedAt.getTime() + APPEAL_WINDOW;
    return now <= closes ? { canAppeal: true, why: null, nextAppealAt: null, closesAt: new Date(closes).toISOString() } : { canAppeal: false, why: "The 30-day appeal window has closed.", nextAppealAt: null };
  }
  const opens = appeals[0].decidedAt.getTime() + APPEAL_WINDOW;
  return now >= opens ? { canAppeal: true, why: null, nextAppealAt: null } : { canAppeal: false, why: "You can appeal once more, 30 days after the first appeal was decided.", nextAppealAt: new Date(opens).toISOString() };
}
