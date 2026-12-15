"use client";

import { useState } from "react";
import { Flag, Play, Rocket, Undo2, UserRoundCog } from "lucide-react";
import { api } from "@/lib/api";
import { useSubmissions, useCatalog } from "@/lib/hooks";
import { formatDate } from "@/lib/format";
import { REVIEW_COMMENT_MAX, validateDecision } from "@/lib/validation";
import { Button } from "@/components/ui/Button";
import { RadioCards, SelectField, TextAreaField } from "@/components/ui/Field";
import { Modal, Tabs } from "@/components/ui/interactive";
import { Alert, Badge, PageHeader, StatusPill } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { SubmissionTitle } from "@/components/studio/SubmissionTitle";
import { FilterBar, matchesText } from "@/components/ui/FilterBar";
import { PreviewModal } from "@/components/watch/ContentPreview";
import { CHECKER_LIMIT, lessonCountOf, queueOrder, reviewProgressOf, reviewWeight, workLabel } from "@/lib/governance";
import { LessonChecklist } from "@/components/review/LessonChecklist";
import { ChangeSummary, changeHeadline } from "@/components/review/ChangeSummary";

const TABS = [
  { id: "Submitted", label: "Awaiting forwarding" },
  { id: "WithChecker", label: "With checker" },
  { id: "AwaitingAdmin", label: "Decision needed" },
  { id: "Published", label: "Published" },
  { id: "Rejected", label: "Declined" },
];

// New content and edits of published content are kept apart (owner's request, 2026-12-15). An approved edit replaces the live
// version and disappears, so edits have no Published stage.
const KINDS = [
  { id: "new", label: "New content" },
  { id: "edits", label: "Edit reviews" },
];
const ACTIVE = ["Submitted", "WithChecker", "AwaitingAdmin"];
const isEdit = (s) => Boolean(s.revisionOf);

const DECISIONS = {
  Publish: { label: "Approve and publish", description: "Make the content available to students.", icon: Rocket },
  Return: { label: "Decline", description: "Send it back to the Tutor with the reason: the Checker's remarks, or your own message.", icon: Undo2 },
  Reassign: { label: "Reassign", description: "Ask a Content Checker (another, or the same one again) for a fresh review.", icon: UserRoundCog },
};
const DIRECT_STAGES = ["Submitted", "WithChecker"];

const recommendationBadge = (s) =>
  s.recommendation ? <Badge tone={s.recommendation === "Approve" ? "success" : "danger"}>{s.recommendation}</Badge> : "-";

/**
 * Content approvals (K02, K03, K04): forward submissions to a Checker, then decide on the recommendation (M3-FE-2, M3-FE-5).
 * The Admin may also decide directly at any stage, without waiting for a Checker (D3 as revised 2026-12-12), and can play
 * the content first.
 */
export function ContentApprovals() {
  useCatalog(); // re-render when the live catalog loads or changes
  const submissions = useSubmissions();
  const checkers = api.review.listCheckers();
  // A Checker's limit is CHECKER_LIMIT points: a video takes 1, a course one per lesson up to all 5 (owner's decisions,
  // 2026-12-13 and 2026-12-15). A Checker without room for this item can't be chosen; the item itself is not counted twice.
  const workOf = (c) => (typeof c.load === "number" ? c : (api.team.checkerWork?.(c.id) ?? { load: api.team.checkerLoad?.(c.id) ?? 0 }));
  const fits = (c, item) => !item || workOf(c).load - (item.status === "WithChecker" && item.checkerId === c.id ? reviewWeight(item) : 0) + reviewWeight(item) <= CHECKER_LIMIT;
  const checkerOption = (c, item) => ({ value: c.id, label: `${c.name} (${workLabel(workOf(c))}${fits(c, item) ? "" : ", no room"})${item?.checkerId === c.id ? " · same Checker" : ""}`, disabled: !fits(c, item) });
  const needs = (item) => (item?.type === "Course" ? `This course has ${lessonCountOf(item)} lessons, so it needs ${reviewWeight(item)} of a Checker's ${CHECKER_LIMIT} places.` : `A video needs 1 of a Checker's ${CHECKER_LIMIT} places.`);
  const [kind, setKind] = useState("new");
  const ofKind = submissions.filter((s) => isEdit(s) === (kind === "edits"));
  const stages = kind === "edits" ? TABS.filter((t) => t.id !== "Published") : TABS;
  // Open on the stage that needs the Admin: a decision first, then forwarding.
  const [picked, setTab] = useState(() => (submissions.some((s) => s.status === "AwaitingAdmin" && !isEdit(s)) ? "AwaitingAdmin" : "Submitted"));
  const tab = stages.some((t) => t.id === picked) ? picked : "AwaitingAdmin";
  const [forwarding, setForwarding] = useState(null);
  const [pickedChecker, setCheckerId] = useState("");
  const checkerId = pickedChecker || checkers.find((c) => fits(c, forwarding))?.id || ""; // the list can still be loading when the API supplies it
  const [deciding, setDeciding] = useState(null);
  const [decision, setDecision] = useState({ decision: "", note: "", checkerId: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [previewing, setPreviewing] = useState(null);

  const count = (status) => ofKind.filter((s) => s.status === status).length;
  const inReview = (edits) => submissions.filter((s) => isEdit(s) === edits && ACTIVE.includes(s.status)).length;
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  // Stages still waiting are ordered urgent first, then oldest; the first one is suggested next (owner's request, 2026-12-15).
  const active = ACTIVE.includes(tab);
  const inTab = active ? ofKind.filter((s) => s.status === tab).toSorted(queueOrder) : ofKind.filter((s) => s.status === tab);
  const suggestedId = active ? inTab[0]?.id : null;
  const [flagging, setFlagging] = useState(null);
  const toggleUrgent = async (s) => {
    setFlagging(s.id);
    try {
      await api.review.setUrgent(s.id, !s.urgent);
      setNotice({ tone: "success", text: s.urgent ? `“${s.title}” is no longer urgent.` : `“${s.title}” is marked urgent and moves to the top${s.status === "WithChecker" ? " of the Checker's queue" : ""}.` });
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setFlagging(null);
    }
  };
  const rows = inTab.filter((s) => matchesText(query, s.title, api.catalog.getTutor(s.tutorId)?.name ?? s.tutorName) && (!type || s.type === type));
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
    setDecision({ decision: "", note: "", checkerId: checkers.find((c) => fits(c, submission))?.id ?? "" });
    setErrors({});
  };

  const confirmDecision = async () => {
    const found = validateDecision(decision, deciding, checkers);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await api.review.decide(deciding.id, { ...decision, submittedAt: deciding.submittedAt });
      const outcome = { Publish: "was approved and published", Return: "was declined and sent back to the Tutor", Reassign: `was reassigned to ${checkerName(decision.checkerId)}` };
      setNotice({ tone: "success", text: `“${deciding.title}” ${outcome[decision.decision]}.` });
      setDeciding(null);
    } catch (error) {
      setErrors({ form: error.message });
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    {
      key: "title",
      header: "Title",
      render: (s) => (
        <span className="flex flex-wrap items-center gap-2">
          <SubmissionTitle submission={s} />
          {s.minorEdit && <Badge tone="info">Minor edit</Badge>}
          {s.urgent && active && <Badge tone="danger">Urgent</Badge>}
          {s.id === suggestedId && <Badge tone="info">Suggested next</Badge>}
        </span>
      ),
    },
    {
      key: "type",
      header: "Type",
      render: (s) => {
        const progress = active ? reviewProgressOf(s) : null;
        return progress ? (
          <span>
            Course
            <span className="block text-caption-md text-muted">
              {progress.reviewed}/{progress.total} lessons reviewed
            </span>
          </span>
        ) : (
          s.type
        );
      },
    },
    { key: "tutor", header: "Tutor", render: (s) => api.catalog.getTutor(s.tutorId)?.name ?? s.tutorName },
    ...(kind === "edits" ? [{ key: "changes", header: "What changed", render: (s) => <span className="text-body">{changeHeadline(s.changes)}</span> }] : []),
    { key: "submittedAt", header: "Submitted", render: (s) => formatDate(s.submittedAt) },
    { key: "status", header: "Status", render: (s) => <StatusPill status={s.status} /> },
  ];
  if (tab !== "Submitted") columns.push({ key: "checker", header: "Checker", render: (s) => checkerName(s.checkerId) });
  if (["AwaitingAdmin", "Published", "Rejected"].includes(tab)) columns.push({ key: "recommendation", header: "Recommendation", render: recommendationBadge });
  if (tab === "Published" || tab === "Rejected") columns.push({ key: "decidedAt", header: "Decided", render: (s) => formatDate(s.decidedAt) });
  columns.push({
    key: "action",
    header: <span className="sr-only">Actions</span>,
    render: (s) => (
      <div className="flex flex-wrap justify-end gap-2">
        {active && (
          <Button size="sm" variant={s.urgent ? "danger" : "ghost"} loading={flagging === s.id} aria-pressed={Boolean(s.urgent)} onClick={() => toggleUrgent(s)} aria-label={`${s.urgent ? "Unmark" : "Mark"} ${s.title} as urgent`}>
            <Flag className="size-4" aria-hidden="true" /> {s.urgent ? "Urgent" : "Mark urgent"}
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => setPreviewing(s)} aria-label={`Play ${s.title}`}>
          <Play className="size-4" aria-hidden="true" /> Play
        </Button>
        {tab === "Submitted" && (
          <Button size="sm" variant="secondary" onClick={() => setForwarding(s)}>
            Forward to checker
          </Button>
        )}
        {["Submitted", "WithChecker", "AwaitingAdmin"].includes(tab) && (
          <Button size="sm" variant={tab === "AwaitingAdmin" ? "primary" : "secondary"} onClick={() => openDecision(s)}>
            {tab === "AwaitingAdmin" ? "Decide" : "Decide now"}
          </Button>
        )}
      </div>
    ),
  });

  // Reassigning needs a different Checker; content that is not with a Checker yet is forwarded instead.
  const decisionOptions = deciding
    ? Object.entries(DECISIONS)
        .filter(([value]) => value !== "Reassign" || deciding.status !== "Submitted")
        .map(([value, option]) => ({ value, ...option }))
    : [];
  const direct = deciding && (DIRECT_STAGES.includes(deciding.status) || (decision.decision === "Publish" && deciding.recommendation !== "Approve"));

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Content approvals" description="Forward new submissions to a Content Checker, or decide directly. Urgent items come first, then the longest waiting. Play any item before you decide." />
      {notice && (
        <Alert tone={notice.tone} className="mb-3">
          {notice.text}
        </Alert>
      )}
      <Tabs label="Kind of submission" value={kind} onChange={setKind} tabs={KINDS.map((k) => ({ ...k, count: inReview(k.id === "edits") }))} className="mb-3" />
      {kind === "edits" && <p className="mb-3 text-body-md text-muted">Changes to content that is already published. The live version stays until you publish the change. Minor edits (title, description or thumbnail only) come straight to Decision needed.</p>}
      <Tabs label="Approval stage" value={tab} onChange={setTab} tabs={stages.map((t) => ({ ...t, count: count(t.id) }))} className="mb-4" />
      <FilterBar search={{ value: query, onChange: setQuery, label: "Search submissions", placeholder: "Title or tutor" }} filters={[{ id: "type", label: "Type", value: type, onChange: setType, options: [{ value: "", label: "All types" }, { value: "Course", label: "Courses" }, { value: "Video", label: "Videos" }] }]} shown={rows.length} total={inTab.length} />
      <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
        <DataTable caption={kind === "edits" ? "Edit reviews" : "Content approvals"} rows={rows} columns={columns} empty="No submissions at this stage." />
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
        <SelectField label="Content Checker" value={checkerId} onChange={(e) => setCheckerId(e.target.value)} options={checkers.map((c) => checkerOption(c, forwarding))} hint={`${needs(forwarding)} A Checker reviews at most ${CHECKER_LIMIT} videos at a time; a course of ${CHECKER_LIMIT} or more lessons is their only task until they send it back.`} />
        {checkers.length > 0 && !checkers.some((c) => fits(c, forwarding)) && <Alert tone="warning" className="mt-3">No Content Checker has room for this right now. Decide directly, wait for a review to come back, or add a Checker on the Staff page.</Alert>}
      </Modal>

      <Modal
        open={Boolean(deciding)}
        onClose={() => setDeciding(null)}
        title="Publication decision"
        description={deciding ? (deciding.reviewedAt ? `“${deciding.title}”, reviewed by ${checkerName(deciding.checkerId)} on ${formatDate(deciding.reviewedAt)}.` : `“${deciding.title}”, not reviewed by a Content Checker yet.`) : undefined}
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
            {isEdit(deciding) && (
              <section aria-label="Changes in this edit" className="flex flex-col gap-2">
                <h3 className="text-body-lg font-semibold text-ink">What changed</h3>
                {deciding.minorEdit && <Alert tone="info">Minor edit: only the title, description or thumbnail changed, so it came straight to you without a Content Checker.</Alert>}
                <ChangeSummary changes={deciding.changes} />
              </section>
            )}
            {deciding.recommendation ? (
              <div className="rounded-control border border-line p-3">
                <p className="text-body-md">Checker recommendation: {recommendationBadge(deciding)}</p>
                <p className="mt-1 text-body-md text-body">{deciding.checkerComments}</p>
              </div>
            ) : (
              !deciding.minorEdit && <p className="rounded-control border border-line p-3 text-body-md text-muted">{deciding.status === "WithChecker" ? `${checkerName(deciding.checkerId)} is still reviewing this. Deciding now ends that review.` : "No Content Checker has reviewed this yet."}</p>
            )}
            {reviewProgressOf(deciding) && (
              <details className="rounded-control border border-line p-3">
                <summary className="cursor-pointer text-body-md font-medium">
                  {reviewProgressOf(deciding).reviewed}/{reviewProgressOf(deciding).total} lessons reviewed by {checkerName(deciding.checkerId)}
                </summary>
                <LessonChecklist submission={deciding} />
              </details>
            )}
            <Button variant="secondary" size="sm" className="self-start" onClick={() => setPreviewing(deciding)}>
              <Play className="size-4" aria-hidden="true" /> Play the content
            </Button>
            {direct && decision.decision && decision.decision !== "Reassign" && (
              <Alert tone="warning">
                {deciding.recommendation === "Reject" && decision.decision === "Publish" ? "The Content Checker recommended rejection. " : ""}This is a direct decision: it is final and is recorded in the activity log.
              </Alert>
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
            {decision.decision === "Return" && deciding.status === "AwaitingAdmin" && deciding.checkerComments && (
              <p className="text-body-md text-body">The Checker&apos;s remarks above are sent to the Tutor as the reason. Write your own message below only to replace them.</p>
            )}
            {decision.decision === "Return" && (
              <TextAreaField
                label={deciding.status === "AwaitingAdmin" && deciding.checkerComments ? "Your message instead (optional)" : "Reason for the tutor"}
                required={!(deciding.status === "AwaitingAdmin" && deciding.checkerComments)}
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
                options={[{ value: "", label: "Choose a Content Checker" }, ...checkers.map((c) => checkerOption(c, deciding))]}
                hint={needs(deciding)}
                error={errors.checkerId}
              />
            )}
          </div>
        )}
      </Modal>

      <PreviewModal submission={previewing} onClose={() => setPreviewing(null)} />
    </div>
  );
}
