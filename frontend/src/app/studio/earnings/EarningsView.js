"use client";

import Link from "next/link";
import { Banknote, Eye, TrendingUp, Wallet } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useMyWithdrawals, usePolicy, useTutorPayments, useCatalog } from "@/lib/hooks";
import { computeEarnings, isEligible } from "@/lib/monetization";
import { formatCount, formatDate, formatPrice } from "@/lib/format";
import { Alert, Badge, Card, KpiCard, PageHeader, ProgressBar } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { MockNotice } from "@/components/finance/MockNotice";

const money = (minor) => formatPrice(minor) === "Free" ? "$0.00" : formatPrice(minor);

/** Tutor monetization overview, earnings and payment history (I01, I02; M10-FE-5/6/7). Own records only. */
export function EarningsView() {
  useCatalog(); // re-render when the live catalog loads or changes
  const { user } = useSession();
  const policy = usePolicy();
  const payments = useTutorPayments(user.tutorId);
  const withdrawals = useMyWithdrawals(user.tutorId);
  const courses = api.catalog.listByTutor(user.tutorId);
  const totalViews = courses.reduce((sum, c) => sum + c.views, 0);
  const eligible = isEligible(totalViews);
  const earnings = computeEarnings({ payments, withdrawals, courses });
  const pct = (Math.min(totalViews, policy.thresholdViews) / policy.thresholdViews) * 100;
  const show = (minor) => (earnings.available ? money(minor) : "Unavailable");
  const courseTitle = (id) => api.catalog.getCourse(id)?.title ?? id;

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Earnings"
        description="Your monetization status, earnings and payment history."
        actions={
          <Button href="/studio/withdrawals">
            <Banknote className="size-4" aria-hidden="true" /> Withdrawals
          </Button>
        }
      />
      <MockNotice>Earnings count confirmed payments for your own courses, at your {policy.tutorShareBp / 100}% share.</MockNotice>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard icon={Eye} label="Total views" value={formatCount(totalViews)} />
        <KpiCard icon={TrendingUp} label="Total earned" value={show(earnings.earnedMinor)} hint={`Your ${policy.tutorShareBp / 100}% share of confirmed payments`} />
        <KpiCard icon={Banknote} label="Requested or paid out" value={show(earnings.reservedMinor)} hint="Pending and approved requests" />
        <KpiCard icon={Wallet} label="Available balance" value={show(earnings.availableMinor)} hint="Ready to withdraw" />
      </div>

      <Card className="mt-6 p-5 sm:p-6" id="monetization">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-headline-sm">
            Monetization eligibility <Badge tone={eligible ? "success" : "info"}>{eligible ? "Eligible" : "Not yet eligible"}</Badge>
          </h2>
          <span className="text-body-md text-muted">
            {formatCount(Math.min(totalViews, policy.thresholdViews))} / {formatCount(policy.thresholdViews)} views
          </span>
        </div>
        <ProgressBar className="mt-3" value={pct} label="Monetization eligibility" />
        <p className="mt-2 text-caption-md text-muted">
          {eligible ? "You meet the view threshold, so your courses earn." : "Reach the view threshold to start earning."}{" "}
          <Link href="/studio/monetization" className="font-medium text-primary hover:underline">
            See how monetization works
          </Link>
        </p>
      </Card>

      <h2 className="mt-8 mb-3 text-headline-sm">Payment history</h2>
      {!earnings.available && <Alert tone="warning" className="mb-3">Earnings are unavailable right now. This is not a zero balance.</Alert>}
      <DataTable
        caption="Payments on your courses"
        rows={payments.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))}
        empty="No payments on your courses yet."
        columns={[
          { key: "date", header: "Date", render: (p) => formatDate(p.createdAt) },
          { key: "course", header: "Course", render: (p) => <span className="font-medium text-ink">{courseTitle(p.courseId)}</span> },
          { key: "amount", header: "Payment", render: (p) => money(p.amountMinor) },
          { key: "share", header: "Your share", render: (p) => (p.status === "Success" ? money(Math.floor((p.amountMinor * policy.tutorShareBp) / 10000)) : "-") },
          { key: "status", header: "Status", render: (p) => <Badge tone={p.status === "Success" ? "success" : "danger"}>{p.status}</Badge> },
          { key: "sample", header: "Source", render: (p) => (p.sample ? <Badge>Sample data</Badge> : <Badge tone="info">Sandbox</Badge>) },
        ]}
      />
    </div>
  );
}
