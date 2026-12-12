"use client";

import { useState } from "react";
import { BookOpen, ClipboardList, Gavel, Inbox, Rocket, Undo2, UserRoundCog } from "lucide-react";
import { api } from "@/lib/api";
import { useSubmissions, useCatalog } from "@/lib/hooks";
import { formatDate } from "@/lib/format";
import { REVIEW_COMMENT_MAX, validateDecision } from "@/lib/validation";
import { Button } from "@/components/ui/Button";
import { RadioCards, SelectField, TextAreaField } from "@/components/ui/Field";
import { Modal, Tabs } from "@/components/ui/interactive";
import { Alert, Badge, KpiCard, PageHeader, StatusPill } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { TutorApplications } from "./TutorApplications";
import { SubmissionTitle } from "@/components/studio/SubmissionTitle";

const TABS = [
  { id: "Submitted", label: "Awaiting forwarding" },
  { id: "WithChecker", label: "With checker" },
  { id: "AwaitingAdmin", label: "Decision needed" },
  { id: "Published", label: "Published" },
  { id: "Rejected", label: "Returned" },
];

const DECISIONS = {
  Publish: { label: "Publish", description: "Make the content available to students.", icon: Rocket },
  Return: { label: "Return to tutor", description: "Send it back with a note explaining what to change.", icon: Undo2 },
  Reassign: { label: "Reassign", description: "Ask a different Content Checker for a fresh review.", icon: UserRoundCog },
};

const recommendationBadge = (s) =>
  s.recommendation ? <Badge tone={s.recommendation === "Approve" ? "success" : "danger"}>{s.recommendation}</Badge> : "-";

export function AdminDashboard() {
  useCatalog(); // re-render when the live catalogue loads or changes
  const submissions = useSubmissions();
  const checkers = api.review.listCheckers();
  const [tab, setTab] = useState("Submitted");
  const [forwarding, setForwarding] = useState(null);
  const [pickedChecker, setCheckerId] = useState("");
  const checkerId = pickedChecker || checkers[0]?.id || ""; // the list can still be loading when the API supplies it
  const [deciding, setDeciding] = useState(null);
  const [decision, setDecision] = useState({ decision: "", note: "", checkerId: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const count = (status) => submissions.filter((s) => s.status === status).length;
  const rows = submissions.filter((s) => s.status === tab);
  const checkerName = (id) => checkers.find((c) => c.id === id)?.name ?? "-";

  const confirmForward = async () => {
    setBusy(true);
    try {
      await api.review.forwardToChecker(forwarding.id, checkerId);
      setNotice({ tone: "success", text: `“${forwarding.title}” was forwarded to ${checkerName(checkerId)}.` });
      setForwarding(null);
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setBusy(false);
    }
  };

  const openDecision = (submission) => {
    setDeciding(submission);
    setDecision({ decision: "", note: "", checkerId: checkers.find((c) => c.id !== submission.checkerId)?.id ?? "" });
    setErrors({});
  };

  const confirmDecision = async () => {
    const found = validateDecision(decision, deciding, checkers);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await api.review.decide(deciding.id, decision);
      const outcome = { Publish: "was published", Return: "was returned to the tutor", Reassign: `was reassigned to ${checkerName(decision.checkerId)}` };
      setNotice({ tone: "success", text: `“${deciding.title}” ${outcome[decision.decision]}.` });
      setDeciding(null);
    } catch (error) {
      setErrors({ form: error.message });
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: "title", header: "Title", render: (s) => <SubmissionTitle submission={s} /> },
    { key: "type", header: "Type" },
    { key: "tutor", header: "Tutor", render: (s) => api.catalog.getTutor(s.tutorId)?.name ?? s.tutorName },
    { key: "submittedAt", header: "Submitted", render: (s) => formatDate(s.submittedAt) },
    { key: "status", header: "Status", render: (s) => <StatusPill status={s.status} /> },
  ];
  if (tab !== "Submitted") columns.push({ key: "checker", header: "Checker", render: (s) => checkerName(s.checkerId) });
  if (["AwaitingAdmin", "Published", "Rejected"].includes(tab)) columns.push({ key: "recommendation", header: "Recommendation", render: recommendationBadge });
  if (tab === "Published" || tab === "Rejected") columns.push({ key: "decidedAt", header: "Decided", render: (s) => formatDate(s.decidedAt) });
  if (tab === "Submitted" || tab === "AwaitingAdmin") {
    columns.push({
      key: "action",
      header: <span className="sr-only">Action</span>,
      render: (s) =>
        tab === "Submitted" ? (
          <Button size="sm" onClick={() => setForwarding(s)}>
            Forward to checker
          </Button>
        ) : (
          <Button size="sm" onClick={() => openDecision(s)}>
            Decide
          </Button>
        ),
    });
  }

  // Publish is offered only after a Checker "Approve" (working assumption D3, M3-FE-5).
  const decisionOptions = deciding
    ? Object.entries(DECISIONS)
        .filter(([value]) => value !== "Publish" || deciding.recommendation === "Approve")
        .map(([value, option]) => ({ value, ...option }))
    : [];

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Admin dashboard" description="Manage the content review workflow across the platform." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard icon={BookOpen} label="Published content" value={count("Published")} />
        <KpiCard icon={Inbox} label="Awaiting forwarding" value={count("Submitted")} />
        <KpiCard icon={ClipboardList} label="With checkers" value={count("WithChecker")} />
        <KpiCard icon={Gavel} label="Decisions needed" value={count("AwaitingAdmin")} />
      </div>

      <h2 id="approvals" className="mt-8 mb-3 scroll-mt-24 text-headline-sm">
        Content approvals
      </h2>
      {notice && (
        <Alert tone={notice.tone} className="mb-3">
          {notice.text}
        </Alert>
      )}
      <Tabs label="Approval stage" value={tab} onChange={setTab} tabs={TABS.map((t) => ({ ...t, count: count(t.id) }))} className="mb-4" />
      <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
        <DataTable caption="Content approvals" rows={rows} columns={columns} empty="No submissions at this stage." />
      </div>

      <Modal
        open={Boolean(forwarding)}
        onClose={() => setForwarding(null)}
        title="Forward to Content Checker"
        description={forwarding ? `Choose a Content Checker to review “${forwarding.title}”.` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setForwarding(null)}>
              Cancel
            </Button>
            <Button loading={busy} onClick={confirmForward}>
              Forward
            </Button>
          </>
        }
      >
        <SelectField label="Content Checker" value={checkerId} onChange={(e) => setCheckerId(e.target.value)} options={checkers.map((c) => ({ value: c.id, label: c.name }))} />
      </Modal>

      <Modal
        open={Boolean(deciding)}
        onClose={() => setDeciding(null)}
        title="Publication decision"
        description={deciding ? `“${deciding.title}”, reviewed by ${checkerName(deciding.checkerId)} on ${formatDate(deciding.reviewedAt)}.` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeciding(null)}>
              Cancel
            </Button>
            <Button loading={busy} onClick={confirmDecision}>
              Confirm decision
            </Button>
          </>
        }
      >
        {deciding && (
          <div className="flex flex-col gap-4">
            {errors.form && <Alert tone="danger">{errors.form}</Alert>}
            <div className="rounded-control border border-line p-3">
              <p className="text-body-md">Checker recommendation: {recommendationBadge(deciding)}</p>
              <p className="mt-1 text-body-md text-body">{deciding.checkerComments}</p>
            </div>
            {deciding.recommendation !== "Approve" && (
              <Alert tone="warning">Publishing is not available because the Content Checker recommended rejection.</Alert>
            )}
            <RadioCards
              legend="Decision"
              name="decision"
              columns={1}
              value={decision.decision}
              onChange={(value) => setDecision((d) => ({ ...d, decision: value }))}
              options={decisionOptions}
              error={errors.decision}
            />
            {decision.decision === "Return" && (
              <TextAreaField
                label="Note for the tutor"
                required
                rows={3}
                maxLength={REVIEW_COMMENT_MAX}
                value={decision.note}
                onChange={(e) => setDecision((d) => ({ ...d, note: e.target.value }))}
                error={errors.note}
              />
            )}
            {decision.decision === "Reassign" && (
              <SelectField
                label="New Content Checker"
                value={decision.checkerId}
                onChange={(e) => setDecision((d) => ({ ...d, checkerId: e.target.value }))}
                options={checkers.filter((c) => c.id !== deciding.checkerId).map((c) => ({ value: c.id, label: c.name }))}
                error={errors.checkerId}
              />
            )}
          </div>
        )}
      </Modal>

      <TutorApplications />
    </div>
  );
}
