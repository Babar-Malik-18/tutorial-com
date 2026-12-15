"use client";

import { useEffect, useState } from "react";
import { UserCheck, UserPlus } from "lucide-react";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { useSession } from "@/lib/session/SessionProvider";
import { formatCount } from "@/lib/format";
import { Button } from "@/components/ui/Button";

const NONE = [];

/**
 * Follow a Tutor (M2-FE-8, owner's request 2026-12-14; replaces the excluded Subscribe). Followers hear about the Tutor's new
 * content. Signed-out visitors are sent to sign in; a Tutor never sees the button on their own content. `initialCount` is the
 * count the page already loaded (the profile); the button keeps it current after a click. `fromContentId` is the video or course
 * the button sits on, so the Tutor can see which content brought them followers (owner's request, 2026-12-15).
 */
export function FollowButton({ tutorId, tutorName, fromContentId = null, initialCount = null, showCount = false, size = "sm", className }) {
  const { user } = useSession();
  const mine = useStoredValue(user ? api.engage.follows.key(user.id) : null, NONE);
  const stored = useStoredValue(api.engage.follows.countKey(tutorId), null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.engage.follows.load(user?.id);
  }, [user?.id]);

  if (!tutorId || (user && user.tutorId === tutorId)) return null;
  const following = Boolean(user) && (mine ?? NONE).includes(tutorId);
  const count = api.engage.follows.count(tutorId) ?? stored ?? initialCount;

  if (!user) {
    return (
      <Button href={`/login?next=${encodeURIComponent(`/tutors/${tutorId}`)}`} size={size} className={className}>
        <UserPlus className="size-4" aria-hidden="true" /> Follow
      </Button>
    );
  }

  const toggle = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.engage.follows.toggle(user, tutorId, { from: fromContentId });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        size={size}
        variant={following ? "secondary" : "primary"}
        aria-pressed={following}
        aria-label={`${following ? "Following" : "Follow"} ${tutorName ?? "this tutor"}`}
        loading={busy}
        onClick={toggle}
        className={className}
      >
        {following ? <UserCheck className="size-4" aria-hidden="true" /> : <UserPlus className="size-4" aria-hidden="true" />}
        {following ? "Following" : "Follow"}
        {showCount && typeof count === "number" && <span className="text-caption-md opacity-80">· {formatCount(count)}</span>}
      </Button>
      {error && (
        <span role="alert" className="text-caption-md text-danger-fg">
          {error}
        </span>
      )}
    </span>
  );
}
