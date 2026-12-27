"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Checkbox, RadioCards, TextAreaField } from "@/components/ui/Field";
import { TUTOR_CRITERIA } from "@/lib/tutorCriteria";
import { Modal, Tabs } from "@/components/ui/interactive";
import { Alert, Badge, PageHeader } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";

const NONE = [];
const TONES = { Pending: "warning", Approved: "success", Rejected: "danger" };
/** An applicant who has since deleted their account has no name; say so instead of leaving the cell blank. */
const nameOf = (a) => (a.accountDeleted || !a.applicantName ? "Deleted account" : a.applicantName);

/** Admin review of Tutor applications (K05, working assumption D4). Approval adds the Tutor role. */
export function TutorApplications() {
  const applications = useStoredValue(api.tutorApplications.key, NONE);
  const categories = api.catalog.listCategories();
  const [open, setOpen] = useState(null);
  const [form, setForm] = useState({ decision: "", note: "", criteriaMet: [] });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [tab, setTab] = useState("Pending");
  const [removing, setRemoving] = useState(null);
  const [removeError, setRemoveError] = useState(null);
  const countOf = (status) => applications.filter((a) => status === "All" || a.status === status).length;
  const shown = applications.filter((a) => tab === "All" || a.status === tab);

  const confirm = async () => {
    if (!form.decision) return setError("Choose a decision.");
    setBusy(true);
    setError(null);
    try {
      await api.tutorApplications.decide(open.id, form);
      setNotice(`${nameOf(open)}'s application was ${form.decision === "Approve" ? "approved. They now have the Tutor role" : "rejected"}.`);
      setOpen(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setRemoveError(null);
    try {
      await api.tutorApplications.remove(removing.id);
      setNotice(`${nameOf(removing)}'s application was deleted.`);
      setRemoving(null);
    } catch (e) {
      setRemoveError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Tutor applications" description="Students who want to teach. Approving an application gives them the Tutor role and access to the Tutor Studio." />
      {notice && (
        <Alert tone="success" className="mb-3">
          {notice}
        </Alert>
      )}
      <Tabs label="Application status" value={tab} onChange={setTab} tabs={["Pending", "Approved", "Rejected", "All"].map((id) => ({ id, label: id, count: countOf(id) }))} className="mb-4" />
      <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
        <DataTable
          caption="Tutor applications"
          rows={shown}
          empty={tab === "Pending" ? "No applications are waiting for a decision." : "No applications here."}
          columns={[
            { key: "name", header: "Applicant", render: (a) => (a.accountDeleted || !a.applicantName ? <span className="italic text-muted">Deleted account</span> : <span className="font-medium text-ink">{a.applicantName}</span>) },
            { key: "languages", header: "Teaches", render: (a) => a.languages.map((id) => categories.find((c) => c.id === id)?.name).join(", ") },
            { key: "submittedAt", header: "Applied", render: (a) => formatDate(a.submittedAt) },
            { key: "status", header: "Status", render: (a) => <Badge tone={TONES[a.status]}>{a.status}</Badge> },
            {
              key: "action",
              header: <span className="sr-only">Action</span>,
              render: (a) => (
                <div className="flex justify-end gap-1">
                  <Button
                    size="sm"
                    variant={a.status === "Pending" ? "primary" : "ghost"}
                    aria-label={`${a.status === "Pending" ? "Review" : "View"} ${nameOf(a)}'s application`}
                    onClick={() => {
                      setOpen(a);
                      setForm({ decision: "", note: "", criteriaMet: [] });
                      setError(null);
                    }}
                  >
                    {a.status === "Pending" ? "Review" : "View"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-danger-fg hover:bg-danger/10 hover:text-danger-fg"
                    aria-label={`Delete ${nameOf(a)}'s application`}
                    onClick={() => {
                      setRemoving(a);
                      setRemoveError(null);
                    }}
                  >
                    Delete
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </div>
      <Modal
        open={Boolean(open)}
        onClose={() => setOpen(null)}
        title="Tutor application"
        description={open ? (open.email ? `${nameOf(open)} (${open.email})` : nameOf(open)) : undefined}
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
              <>
                <p className="text-muted">
                  {open.status} on {formatDate(open.decidedAt)}.{open.note ? ` Reason: ${open.note}` : ""}
                </p>
                {open.status === "Approved" && open.criteriaMet?.length === 0 && <p className="text-body-sm text-muted">Approved directly, without the checklist.</p>}
                {open.criteriaMet?.length > 0 && (
                  <ul className="flex flex-col gap-1 text-body-sm" aria-label="Approval criteria recorded">
                    {TUTOR_CRITERIA.map((c) => (
                      <li key={c.id} className={open.criteriaMet.includes(c.id) ? "text-ink" : "text-muted line-through"}>
                        {open.criteriaMet.includes(c.id) ? "✓ " : "✗ "}
                        {c.label}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <>
                {error && <Alert tone="danger">{error}</Alert>}
                <fieldset className="rounded-control border border-line p-3">
                  <legend className="px-1 text-body-md font-semibold">Approval criteria (optional, only you see these)</legend>
                  <p className="mb-2 text-caption-md text-muted">Tick the criteria the applicant meets, as a record. You can also approve without ticking any.</p>
                  <div className="flex flex-col gap-2">
                    {TUTOR_CRITERIA.map((c) => (
                      <Checkbox
                        key={c.id}
                        label={c.label}
                        checked={form.criteriaMet.includes(c.id)}
                        onChange={(e) => setForm((f) => ({ ...f, criteriaMet: e.target.checked ? [...f.criteriaMet, c.id] : f.criteriaMet.filter((id) => id !== c.id) }))}
                      />
                    ))}
                  </div>
                </fieldset>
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
      <Modal
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        title="Delete this application?"
        description={removing ? `${nameOf(removing)}, applied on ${formatDate(removing.submittedAt)}` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={busy} onClick={remove}>
              Delete application
            </Button>
          </>
        }
      >
        {removing && (
          <div className="flex flex-col gap-3 text-body-md">
            {removeError && <Alert tone="danger">{removeError}</Alert>}
            <p>The application record is removed for good.</p>
            {removing.status === "Approved" && <p className="text-muted">Deleting it does not take away their Tutor role.</p>}
            {removing.status === "Pending" && <p className="text-muted">The applicant gets no decision and can apply again.</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
