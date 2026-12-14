"use client";

import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Alert, Card, Skeleton } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";
import { TextAreaField } from "@/components/ui/Field";
import { Modal } from "@/components/ui/interactive";

/*
 * Course ratings (owner's request, 2026-12-13; M5): learners who finished a course rate it from 1 to 5 stars. Everyone sees
 * the real average and count before enrolling, like IMDb but out of 5. Comments are private to the Tutor and the Admins.
 */

/** The public rating of a course: on the course itself from the API, or the demo's stored ratings. */
const NO_RATING = Object.freeze({ average: 0, count: 0 });

export function useCourseRating(course) {
  // The demo keeps ratings in this browser. Reading them through the store hook keeps the first render the same as the
  // server's (no ratings), then shows the stored ones, so hydration never mismatches.
  const stored = useStoredValue("tutorial-com:mock-course-ratings", null);
  if (course?.rating) return course.rating;
  if (!stored || !course) return NO_RATING;
  return api.courseReviews.summary?.(course.id) ?? NO_RATING;
}

/** Five stars filled to the average, the number and how many rated. */
export function StarRating({ rating, size = "md", className, tone = "default" }) {
  const { average = 0, count = 0 } = rating ?? {};
  const icon = size === "sm" ? "size-3.5" : "size-4";
  if (!count) return <span className={cn("text-caption-md", tone === "inverse" ? "text-white/75" : "text-muted", className)}>No ratings yet</span>;
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)} aria-label={`Rated ${average.toFixed(1)} out of 5 by ${count} ${count === 1 ? "learner" : "learners"}`}>
      <span className={cn("font-bold", tone === "inverse" ? "text-white" : "text-ink")}>{average.toFixed(1)}</span>
      <span className="flex" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((n) => {
          const fill = Math.max(0, Math.min(1, average - (n - 1)));
          return (
            <span key={n} className={cn("relative", icon)}>
              <Star className={cn("absolute inset-0 text-warning-fg/30", icon)} />
              <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                <Star className={cn("fill-current text-warning-fg", icon)} />
              </span>
            </span>
          );
        })}
      </span>
      <span className={cn("text-caption-md", tone === "inverse" ? "text-white/75" : "text-muted")}>
        ({count} {count === 1 ? "rating" : "ratings"})
      </span>
    </span>
  );
}

/** The small rating line on course cards, only once someone has rated the course. */
export function CardRating({ course }) {
  const rating = useCourseRating(course);
  if (!rating.count) return null;
  return <StarRating rating={rating} size="sm" className="mt-0.5 text-caption-md" />;
}

/** Rate a finished course: stars and a private comment. Shown to enrolled learners; explains what is needed before finishing. */
export function RateCourse({ course, user }) {
  const [state, setState] = useState(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const courseId = course?.id;

  useEffect(() => {
    if (!user || !courseId) return undefined;
    let live = true;
    api.courseReviews.mine(user, courseId).then(
      (s) => {
        if (!live) return;
        setState(s);
        setRating(s.review?.rating ?? 0);
        setComment(s.review?.comment ?? "");
      },
      () => live && setState({ eligible: false, review: null }),
    );
    return () => {
      live = false;
    };
  }, [user, courseId]);

  if (!user || !course) return null;
  if (!state) return <Skeleton className="h-24 w-full rounded-card" />;
  if (!state.eligible && !state.review) {
    return (
      <Card className="p-5">
        <h2 className="text-headline-sm">Rate this course</h2>
        <p className="mt-1 text-body-md text-muted">Finish every lesson to rate this course and tell the Tutor what you think.</p>
      </Card>
    );
  }
  const save = async () => {
    if (rating < 1) return setError("Choose 1 to 5 stars.");
    setBusy(true);
    setError(null);
    try {
      await api.courseReviews.save(user, courseId, { rating, comment: comment.trim() });
      setSaved(state.review ? "Your rating was updated." : "Thank you for rating this course.");
      setState((s) => ({ ...s, review: { rating, comment: comment.trim() } }));
    } catch (e) {
      setError(e.details?.rating ?? e.details?.comment ?? e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card as="section" aria-labelledby="rate-course" className="flex flex-col gap-3 p-5">
      <h2 id="rate-course" className="text-headline-sm">
        {state.review ? "Your rating" : "You finished this course: rate it"}
      </h2>
      <fieldset>
        <legend className="mb-1 text-body-md font-medium text-ink">Stars</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer rounded-control p-0.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40">
              <input type="radio" name="course-stars" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
              <Star className={cn("size-7", n <= rating ? "fill-current text-warning-fg" : "text-muted")} aria-hidden="true" />
              <span className="sr-only">
                {n} {n === 1 ? "star" : "stars"}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <TextAreaField label="Comment for the Tutor (optional)" rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} hint="Only the Tutor and the administrators read comments. Everyone sees the average rating." />
      {error && <Alert tone="danger">{error}</Alert>}
      {saved && <Alert tone="success">{saved}</Alert>}
      <Button className="self-start" loading={busy} onClick={save}>
        {state.review ? "Update rating" : "Submit rating"}
      </Button>
    </Card>
  );
}

/** Every rating with its private comment: for the course's Tutor and the Admins. An Admin can delete a comment (the rating stays). */
export function CourseReviewsModal({ courseId, actor, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [deleting, setDeleting] = useState(null); // the review whose comment is being deleted
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const isAdmin = Boolean(actor?.roles?.includes("admin"));
  const removeComment = async () => {
    if (reason.trim().length < 5) return setError("Give a reason of at least 5 characters.");
    setBusy(true);
    setError(null);
    try {
      await api.courseReviews.deleteComment(actor, courseId, deleting.id, reason.trim());
      setData(await api.courseReviews.list(actor, courseId));
      setNotice(`${deleting.name || "The learner"}'s comment was deleted. Their rating still counts, and they were told why.`);
      setDeleting(null);
      setReason("");
    } catch (e) {
      setError(e.details?.reason ?? e.message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!courseId) return undefined;
    let live = true;
    api.courseReviews.list(actor, courseId).then(
      (d) => live && setData(d),
      (e) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [courseId, actor]);
  if (!courseId) return <Modal open={false} onClose={onClose} title="Ratings" />;
  return (
    <Modal open size="lg" onClose={onClose} title={data ? `Ratings: ${data.title}` : "Ratings"} description={isAdmin ? "Comments are private to the Tutor and the administrators. You can delete a comment that breaks the rules; the rating stays." : "Comments are private: only the Tutor and the administrators read them."}>
      {error && !data ? (
        <Alert tone="danger">{error}</Alert>
      ) : !data ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <div className="flex flex-col gap-4">
          <StarRating rating={data} />
          {notice && <Alert tone="success">{notice}</Alert>}
          <ol className="flex flex-col gap-1" aria-label="Ratings by stars">
            {[5, 4, 3, 2, 1].map((n) => {
              const count = data.distribution[n - 1] ?? 0;
              return (
                <li key={n} className="flex items-center gap-2 text-caption-md">
                  <span className="w-12 text-muted">{n} stars</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-bg">
                    <span className="block h-full rounded-full bg-warning-fg" style={{ width: `${data.count ? (count / data.count) * 100 : 0}%` }} />
                  </span>
                  <span className="w-8 text-right text-muted">{count}</span>
                </li>
              );
            })}
          </ol>
          {data.items.length === 0 ? (
            <p className="text-body-md text-muted">No ratings yet.</p>
          ) : (
            <ul className="max-h-80 divide-y divide-line overflow-y-auto rounded-control border border-line">
              {data.items.map((r) => (
                <li key={r.id} className="px-3 py-2 text-body-md">
                  <p className="flex items-center gap-2 font-medium text-ink">
                    {r.name || "A learner"} <span className="text-warning-fg">{"★".repeat(r.rating)}</span>
                    <span className="sr-only">{r.rating} stars</span>
                  </p>
                  {r.comment ? <p className="text-body">{r.comment}</p> : <p className="text-caption-md text-muted">{r.commentRemoved ? "Comment deleted by an administrator." : "No comment."}</p>}
                  <p className="flex flex-wrap items-center gap-2 text-caption-md text-muted">
                    {formatDate(r.updatedAt)}
                    {isAdmin && r.comment && deleting?.id !== r.id && (
                      <button type="button" className="font-semibold text-danger underline-offset-2 hover:underline" onClick={() => (setDeleting(r), setReason(""), setError(null))} aria-label={`Delete the comment by ${r.name || "a learner"}`}>
                        Delete comment
                      </button>
                    )}
                  </p>
                  {deleting?.id === r.id && (
                    <div className="mt-2 flex flex-col gap-2 rounded-control border border-line bg-neutral-bg p-3">
                      <TextAreaField label="Reason (the learner reads it)" required rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={error} />
                      <div className="flex gap-2">
                        <Button size="sm" variant="danger" loading={busy} onClick={removeComment}>
                          Delete comment
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => setDeleting(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}
