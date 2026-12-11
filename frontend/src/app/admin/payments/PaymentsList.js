"use client";

import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useAllPayments, useCatalog } from "@/lib/hooks";
import { formatDate, formatPrice } from "@/lib/format";
import { Alert, Badge, PageHeader } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";

/** Admin payments list, read-only (K08, M10-FE-2). Refunds and other actions are not defined, so none are offered. */
export function PaymentsList() {
  useCatalog(); // re-render when the live catalogue loads or changes
  const { user } = useSession();
  const payments = useAllPayments(user);
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Payments" description="Recorded course payment transactions and their status." />
      {api.payments.available === false ? (
        <Alert tone="info" title="Payments are not connected yet" className="mb-6">
          No payment provider is configured, so no payment has been made and none is listed. Nothing here is sample data. Refunds, cancellations and the provider are undecided (SRS TBD-03).
        </Alert>
      ) : (
        <Alert tone="warning" title="Demo feature, read-only" className="mb-6">
          Sandbox card payments from this browser plus labelled sample rows. No real payments. Refunds, cancellations and the payment provider are undecided (SRS TBD-03), so there are no actions here.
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
