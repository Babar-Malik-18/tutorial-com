"use client";

import { useEffect, useState } from "react";
import { Inbox } from "lucide-react";
import { api } from "@/lib/api";
import { REQUEST_KINDS } from "@/lib/governance";
import { formatDate, formatTimeAgo } from "@/lib/format";
import { Alert, Badge, Card, EmptyState, Skeleton } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";
import { TextAreaField } from "@/components/ui/Field";

const TONE = { Pending: "warning", Done: "success", Declined: "neutral" };

/**
 * Requests to the super admin (owner's decision, 2026-12-13): Admins and Checkers can't change their own password or email,
 * and Admins ask here for more Content Checkers. The super admin does the work (Manage: set a password or email; Add staff)
 * and then marks the request done, or declines it with a reason.
 */
export function StaffRequests({ actor, staff, onChanged, onManage }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [replies, setReplies] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    let live = true;
    api.staff.requests(actor).then(
      (list) => live && setItems(list),
      (e) => live && setError(e.message || "Requests could not be loaded."),
    );
    return () => {
      live = false;
    };
  }, [actor]);

  const decide = async (request, status) => {
    const response = (replies[request.id] ?? "").trim();
    if (status === "Declined" && response.length < 10) return setFieldErrors({ [request.id]: "Tell them why (at least 10 characters)." });
    setBusy(request.id + status);
    setFieldErrors({});
    try {
      const updated = await api.staff.decideRequest(actor, request.id, { status, response });
      const next = items.map((r) => (r.id === updated.id ? updated : r));
      setItems(next);
      onChanged?.(next.filter((r) => r.status === "Pending").length);
    } catch (e) {
      setFieldErrors({ [request.id]: e.details?.response ?? e.message });
    } finally {
      setBusy(null);
    }
  };

  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!items) return <Skeleton className="h-40 w-full rounded-card" />;
  if (!items.length) return <EmptyState icon={Inbox} title="No requests" description="When an Admin or Content Checker needs a new password or email, or an Admin asks for more Checkers, it shows here." />;

  return (
    <ul className="flex flex-col gap-3" aria-label="Staff requests">
      {items.map((r) => {
        const member = staff.find((m) => m.id === r.from?.id);
        return (
          <li key={r.id}>
            <Card className="flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-ink">
                  {REQUEST_KINDS[r.kind]}
                  {r.kind === "checkers" && r.count ? `: ${r.count}` : ""}
                  {r.kind === "email" && r.newEmail ? `: ${r.newEmail}` : ""}
                </p>
                <Badge tone={TONE[r.status]}>{r.status}</Badge>
              </div>
              <p className="text-caption-md text-muted">
                From {r.from ? `${r.from.name} (${r.from.role === "admin" ? "Admin" : "Content Checker"}, ${r.from.email})` : "a removed account"} ·{" "}
                <time dateTime={r.createdAt} title={formatDate(r.createdAt)}>
                  {formatTimeAgo(r.createdAt)}
                </time>
              </p>
              <p className="text-body-md text-body">{r.message}</p>
              {r.status === "Pending" ? (
                <>
                  <p className="text-caption-md text-muted">
                    {r.kind === "checkers" ? "Add the new Content Checkers with Add staff, then mark this done." : `Open Manage to set the new ${r.kind === "email" ? "email" : "password"}, then mark this done.`}
                  </p>
                  <TextAreaField label="Reply (required to decline)" rows={2} maxLength={1000} value={replies[r.id] ?? ""} onChange={(e) => setReplies((all) => ({ ...all, [r.id]: e.target.value }))} error={fieldErrors[r.id]} />
                  <div className="flex flex-wrap gap-2">
                    {member && r.kind !== "checkers" && (
                      <Button variant="secondary" size="sm" onClick={() => onManage(member.id)}>
                        Manage {member.name}
                      </Button>
                    )}
                    <Button size="sm" loading={busy === r.id + "Done"} onClick={() => decide(r, "Done")}>
                      Mark as done
                    </Button>
                    <Button size="sm" variant="danger" loading={busy === r.id + "Declined"} onClick={() => decide(r, "Declined")}>
                      Decline
                    </Button>
                  </div>
                </>
              ) : (
                r.response && <p className="text-caption-md text-muted">Your reply: {r.response}</p>
              )}
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
