"use client";

import { useState } from "react";
import { Flag } from "lucide-react";
import { api } from "@/lib/api";
import { REPORT_REASONS } from "@/lib/governance";
import { Button } from "@/components/ui/Button";
import { RadioCards, TextAreaField } from "@/components/ui/Field";
import { Alert } from "@/components/ui/display";
import { Modal } from "@/components/ui/interactive";

/**
 * Report a video, a course, or one lesson of a course (owner's request, 2026-12-13), like YouTube: choose a reason and add
 * details. Each person reports an item once; reporters stay anonymous to staff. Signed-out visitors are asked to sign in.
 */
export function ReportButton({ user, contentId, lessonId = null, title, label = "Report", size = "sm", variant = "secondary" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)} aria-label={`${label}: ${title}`}>
        <Flag className="size-4" aria-hidden="true" /> {label}
      </Button>
      <ReportDialog key={open ? "open" : "closed"} open={open} onClose={() => setOpen(false)} user={user} contentId={contentId} lessonId={lessonId} title={title} />
    </>
  );
}

function ReportDialog({ open, onClose, user, contentId, lessonId, title }) {
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  const submit = async () => {
    if (!reason) return setError("Choose a reason.");
    setBusy(true);
    setError(null);
    try {
      await api.moderation.report(user, { contentId, lessonId, reason, details: details.trim() });
      setDone("Thank you. Our team reviews content that many people report.");
    } catch (e) {
      if (e.code === "ALREADY_REPORTED") setDone(e.message);
      else setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Report"
      description={title}
      footer={
        done ? (
          <Button onClick={onClose}>Close</Button>
        ) : (
          user && (
            <>
              <Button variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button loading={busy} onClick={submit}>
                Send report
              </Button>
            </>
          )
        )
      }
    >
      {!user ? (
        <div className="flex flex-col gap-3">
          <p className="text-body-md text-body">Sign in to report content.</p>
          <Button href="/login" className="self-start">
            Sign in
          </Button>
        </div>
      ) : done ? (
        <Alert tone="success">{done}</Alert>
      ) : (
        <div className="flex flex-col gap-4">
          {error && <Alert tone="danger">{error}</Alert>}
          <RadioCards legend="What is wrong?" name="report-reason" value={reason} onChange={setReason} options={REPORT_REASONS.map((r) => ({ value: r.id, label: r.label }))} />
          <TextAreaField label="Details (optional)" rows={3} maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} hint="For example, the time in the video or what is wrong." />
        </div>
      )}
    </Modal>
  );
}
