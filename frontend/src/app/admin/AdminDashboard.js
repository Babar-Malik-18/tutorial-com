"use client";

import Link from "next/link";
import { ArrowRight, Banknote, BookOpen, ClipboardList, Gavel, GraduationCap, Inbox, Settings, ShieldCheck, Users } from "lucide-react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session/SessionProvider";
import { useAllUsers, useAllWithdrawals, useCatalog, useStoredValue, useSubmissions } from "@/lib/hooks";
import { formatCount, formatDate } from "@/lib/format";
import { Card, KpiCard, PageHeader, StatusPill } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { SubmissionTitle } from "@/components/studio/SubmissionTitle";
import { cn } from "@/lib/cn";

const NONE = [];

/** One task waiting for the Admin, with a count and a link to the page where it is done. */
function Task({ href, icon: Icon, title, count, text }) {
  const waiting = count > 0;
  return (
    <Link href={href} className="group block rounded-card focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none">
      <Card className="flex h-full items-start gap-4 p-5 transition-shadow group-hover:shadow-card-hover">
        <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-control", waiting ? "bg-warning-bg text-warning-fg" : "bg-neutral-bg text-muted")}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-body-lg font-semibold text-ink">{title}</p>
          <p className="mt-0.5 text-body-md text-muted">{waiting ? text : "All caught up."}</p>
        </div>
        <span className="flex items-center gap-1 text-headline-sm text-ink">
          {count}
          <ArrowRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </Card>
    </Link>
  );
}

/** Admin dashboard (K01, M9-FE-4): platform figures and the work waiting for a decision. Each task opens its own page. */
export function AdminDashboard() {
  useCatalog(); // re-render when the live catalog loads or changes
  const { user } = useSession();
  const submissions = useSubmissions();
  const applications = useStoredValue(api.tutorApplications.key, NONE);
  const users = useAllUsers(user);
  const withdrawals = useAllWithdrawals(user);
  const count = (status) => submissions.filter((s) => s.status === status).length;
  const pendingApplications = applications.filter((a) => a.status === "Pending").length;
  const pendingWithdrawals = withdrawals.filter((w) => w.status === "Pending").length;
  const recent = submissions
    .filter((s) => s.status !== "Draft")
    .slice()
    .sort((a, b) => String(b.decidedAt ?? b.reviewedAt ?? b.submittedAt ?? "").localeCompare(String(a.decidedAt ?? a.reviewedAt ?? a.submittedAt ?? "")));

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Admin dashboard" description={`Welcome back, ${user.name}. Here is what needs your attention.`} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard icon={BookOpen} label="Published content" value={formatCount(count("Published"))} />
        <KpiCard icon={ClipboardList} label="In review" value={formatCount(count("Submitted") + count("WithChecker") + count("AwaitingAdmin"))} hint="Waiting for a checker or a decision" />
        <KpiCard icon={Users} label="Accounts" value={users.length ? formatCount(users.length) : "—"} />
        <KpiCard icon={GraduationCap} label="Tutors" value={users.length ? formatCount(users.filter((u) => u.roles?.includes("tutor")).length) : "—"} />
      </div>

      <h2 className="mt-8 mb-3 text-headline-sm">Needs your attention</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <Task href="/admin/approvals" icon={Gavel} title="Publication decisions" count={count("AwaitingAdmin")} text="Reviewed by a checker and waiting for you to publish, return or reassign." />
        <Task href="/admin/approvals" icon={Inbox} title="New submissions" count={count("Submitted")} text="Forward each one to a Content Checker." />
        <Task href="/admin/applications" icon={ShieldCheck} title="Tutor applications" count={pendingApplications} text="Students waiting to become tutors." />
        <Task href="/admin/withdrawals" icon={Banknote} title="Withdrawal requests" count={pendingWithdrawals} text="Tutor withdrawal requests waiting for a decision." />
      </div>

      <div className="mt-8 mb-3 flex items-center justify-between gap-3">
        <h2 className="text-headline-sm">Recent review activity</h2>
        <Link href="/admin/content" className="text-body-md font-medium text-primary hover:underline">
          All content
        </Link>
      </div>
      <DataTable
        caption="Recent review activity"
        rows={recent}
        pageSize={5}
        empty="No submissions yet."
        columns={[
          { key: "title", header: "Title", render: (s) => <SubmissionTitle submission={s} /> },
          { key: "type", header: "Type" },
          { key: "tutor", header: "Tutor", render: (s) => api.catalog.getTutor(s.tutorId)?.name ?? s.tutorName ?? "—" },
          { key: "updated", header: "Last update", render: (s) => formatDate(s.decidedAt ?? s.reviewedAt ?? s.submittedAt) },
          { key: "status", header: "Status", render: (s) => <StatusPill status={s.status} /> },
        ]}
      />

      <Card className="mt-8 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-body-lg font-semibold text-ink">Platform settings</p>
          <p className="text-body-md text-muted">Monetization terms that apply to every tutor.</p>
        </div>
        <Link href="/admin/settings" className="inline-flex items-center gap-2 text-body-md font-medium text-primary hover:underline">
          <Settings className="size-4" aria-hidden="true" /> Open system settings
        </Link>
      </Card>
    </div>
  );
}
