"use client";

import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useAllPayments, useCatalog } from "@/lib/hooks";
import { formatDate, formatPrice } from "@/lib/format";
import { Alert, Badge, PageHeader } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";

/** Admin payments list, read-only (K08, M10-FE-2). Refunds and other actions are not defined, so none are offered. */
export function PaymentsList() {
  useCatalog(); // re-render when the live catalog loads or changes
  const { user } = useSession();
  const payments = useAllPayments(user);
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Payments" description="Recorded course payment transactions and their status." />
      {api.payments.available === false ? (
        <Alert tone="info" title="Card payments are not switched on yet" className="mb-6">
          No payment provider is connected, so no payments have been taken. Course payments appear here as soon as payments are switched on.
        </Alert>
      ) : (
        <Alert tone="info" title="Demo payments" className="mb-6">
          Sandbox card payments made in this demo plus labeled sample rows. No real money moves.
        </Alert>
      )}
      <DataTable
        caption="Payment transactions"
        rows={payments}
        empty="No payments recorded yet."
        columns={[
          { key: "date", header: "Date", render: (p) => formatDate(p.createdAt) },
          { key: "buyer", header: "Student", render: (p) => <span className="font-medium text-ink">{p.buyerName}</span> },
          { key: "course", header: "Course", render: (p) => api.catalog.getCourse(p.courseId)?.title ?? p.courseId },
          { key: "amount", header: "Amount", render: (p) => formatPrice(p.amountMinor) },
          { key: "card", header: "Card", render: (p) => `•••• ${p.last4}` },
          { key: "status", header: "Status", render: (p) => <Badge tone={p.status === "Success" ? "success" : "danger"}>{p.status}</Badge> },
          { key: "sample", header: "Source", render: (p) => (p.sample ? <Badge>Sample data</Badge> : <Badge tone="info">Sandbox</Badge>) },
        ]}
      />
    </div>
  );
}
