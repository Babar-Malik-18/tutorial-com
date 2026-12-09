"use client";

import { useState } from "react";
import { BookOpen, ClipboardList, Gavel, Inbox } from "lucide-react";
import { api } from "@/lib/api";
import { useSubmissions } from "@/lib/hooks";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { SelectField } from "@/components/ui/Field";
import { Modal, Tabs } from "@/components/ui/interactive";
import { Alert, Badge, KpiCard, PageHeader, StatusPill } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";

const TABS = [
  { id: "Submitted", label: "Awaiting forwarding" },
  { id: "WithChecker", label: "With checker" },
  { id: "AwaitingAdmin", label: "Decision needed" },
];

export function AdminDashboard() {
  const submissions = useSubmissions();
  const checkers = api.review.listCheckers();
  const [tab, setTab] = useState("Submitted");
  const [forwarding, setForwarding] = useState(null);
  const [checkerId, setCheckerId] = useState(checkers[0].id);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const count = (status) => submissions.filter((s) => s.status === status).length;
  const rows = submissions.filter((s) => s.status === tab);
  const checkerName = (id) => checkers.find((c) => c.id === id)?.name ?? "-";

  const confirmForward = async () => {
    setBusy(true);
    await api.review.forwardToChecker(forwarding.id, checkerId);
    setNotice(`“${forwarding.title}” was forwarded to ${checkerName(checkerId)}.`);
    setBusy(false);
    setForwarding(null);
  };

  const columns = [
    { key: "title", header: "Title", render: (s) => <span className="font-medium text-ink">{s.title}</span> },
    { key: "type", header: "Type" },
    { key: "tutor", header: "Tutor", render: (s) => api.catalog.getTutor(s.tutorId)?.name },
    { key: "submittedAt", header: "Submitted", render: (s) => formatDate(s.submittedAt) },
    { key: "status", header: "Status", render: (s) => <StatusPill status={s.status} /> },
  ];
  if (tab !== "Submitted") columns.push({ key: "checker", header: "Checker", render: (s) => checkerName(s.checkerId) });
  if (tab === "AwaitingAdmin") {
    columns.push({
      key: "recommendation",
      header: "Recommendation",
      render: (s) => <Badge tone={s.recommendation === "Approve" ? "success" : "danger"}>{s.recommendation}</Badge>,
    });
  }
  columns.push({
    key: "action",
    header: <span className="sr-only">Action</span>,
    render: (s) =>
      tab === "Submitted" ? (
        <Button size="sm" onClick={() => setForwarding(s)}>
          Forward to checker
        </Button>
      ) : tab === "AwaitingAdmin" ? (
        <Button size="sm" variant="secondary" disabled title="The publish/return decision screen arrives in Phase 2 (SRS M3-FE-5)">
          Decide (soon)
        </Button>
      ) : null,
  });

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Admin dashboard" description="Manage the content review workflow across the platform." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard icon={BookOpen} label="Published courses" value={api.catalog.listCourseIds().length} />
        <KpiCard icon={Inbox} label="Awaiting forwarding" value={count("Submitted")} />
        <KpiCard icon={ClipboardList} label="With checkers" value={count("WithChecker")} />
        <KpiCard icon={Gavel} label="Decisions needed" value={count("AwaitingAdmin")} />
      </div>

      <h2 id="approvals" className="mt-8 mb-3 scroll-mt-24 text-headline-sm">
        Content approvals
      </h2>
      {notice && (
        <Alert tone="success" className="mb-3">
          {notice}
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
    </div>
  );
}
