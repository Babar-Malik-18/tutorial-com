"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { RadioCards, TextAreaField } from "@/components/ui/Field";
import { Modal } from "@/components/ui/interactive";
import { Alert, Badge } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";

const NONE = [];
const TONES = { Pending: "warning", Approved: "success", Rejected: "danger" };

/** Admin review of Tutor applications (K05, working assumption D4). Approval adds the Tutor role. */
export function TutorApplications() {
  const applications = useStoredValue(api.tutorApplications.key, NONE);
  const categories = api.catalog.listCategories();
  const [open, setOpen] = useState(null);
  const [form, setForm] = useState({ decision: "", note: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const pending = applications.filter((a) => a.status === "Pending").length;

  const confirm = async () => {
    if (!form.decision) return setError("Choose a decision.");
    setBusy(true);
    setError(null);
    try {
      await api.tutorApplications.decide(open.id, form);
      setNotice(`${open.applicantName}'s application was ${form.decision === "Approve" ? "approved. They now have the Tutor role" : "rejected"}.`);
      setOpen(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="applications">
      <h2 id="applications" className="mt-10 mb-3 scroll-mt-24 text-headline-sm">
        Tutor applications {pending > 0 && <Badge tone="warning">{pending} pending</Badge>}
      </h2>
      {notice && (
        <Alert tone="success" className="mb-3">
          {notice}
        </Alert>
      )}
      <DataTable
        caption="Tutor applications"
        rows={applications}
        empty="No Tutor applications yet."
        columns={[
          { key: "name", header: "Applicant", render: (a) => <span className="font-medium text-ink">{a.applicantName}</span> },
          { key: "languages", header: "Teaches", render: (a) => a.languages.map((id) => categories.find((c) => c.id === id)?.name).join(", ") },
          { key: "submittedAt", header: "Applied", render: (a) => formatDate(a.submittedAt) },
          { key: "status", header: "Status", render: (a) => <Badge tone={TONES[a.status]}>{a.status}</Badge> },
          {
            key: "action",
            header: <span className="sr-only">Action</span>,
            render: (a) => (
              <Button
                size="sm"
                variant={a.status === "Pending" ? "primary" : "ghost"}
                onClick={() => {
                  setOpen(a);
                  setForm({ decision: "", note: "" });
                  setError(null);
                }}
              >
                {a.status === "Pending" ? "Review" : "View"}
              </Button>
            ),
          },
        ]}
      />
      <Modal
        open={Boolean(open)}
        onClose={() => setOpen(null)}
        title="Tutor application"
        description={open ? `${open.applicantName} (${open.email})` : undefined}
        footer={
          open?.status === "Pending" ? (
            <>
              <Button variant="secondary" onClick={() => setOpen(null)}>
                Cancel
              </Button>
              <Button loading={busy} onClick={confirm}>
                Confirm decision
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={() => setOpen(null)}>
              Close
            </Button>
          )
        }
      >
        {open && (
          <div className="flex flex-col gap-3 text-body-md">
            <div>
              <p className="text-caption-md text-muted">About</p>
              <p>{open.bio}</p>
            </div>
            <div>
              <p className="text-caption-md text-muted">Qualifications</p>
              <p>{open.qualifications}</p>
            </div>
            {open.sampleUrl && (
              <p>
                <a href={open.sampleUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">
                  Sample link (opens a new tab)
                </a>
              </p>
            )}
            {open.status !== "Pending" ? (
              <p className="text-muted">
                {open.status} on {formatDate(open.decidedAt)}.{open.note ? ` Reason: ${open.note}` : ""}
              </p>
            ) : (
              <>
                {error && <Alert tone="danger">{error}</Alert>}
                <RadioCards
                  legend="Decision"
                  name="app-decision"
                  columns={1}
                  value={form.decision}
                  onChange={(decision) => setForm((f) => ({ ...f, decision }))}
                  options={[
                    { value: "Approve", label: "Approve", description: "Adds the Tutor role to their account." },
                    { value: "Reject", label: "Reject", description: "They can apply again later." },
                  ]}
                />
                {form.decision === "Reject" && <TextAreaField label="Reason for the applicant" required rows={3} maxLength={1000} value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />}
              </>
            )}
          </div>
        )}
      </Modal>
    </section>
  );
}
