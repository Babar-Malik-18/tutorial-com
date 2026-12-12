"use client";

import { useState } from "react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useAllWithdrawals } from "@/lib/hooks";
import { formatDate, formatPrice } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { RadioCards, TextAreaField } from "@/components/ui/Field";
import { Modal } from "@/components/ui/interactive";
import { Alert, Badge, PageHeader } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { MockNotice } from "@/components/finance/MockNotice";
import { WithdrawalBadge } from "@/components/finance/WithdrawalBadge";
import { FilterBar, matchesText } from "@/components/ui/FilterBar";

/** Admin withdrawal queue and decisions (K09, UC-11, M10-FE-9). Approval does not prove funds were sent. */
export function WithdrawalQueue() {
  const { user } = useSession();
  const requests = useAllWithdrawals(user);
  const [open, setOpen] = useState(null);
  const [form, setForm] = useState({ decision: "", note: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const pending = requests.filter((r) => r.status === "Pending").length;
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const rows = requests.filter((r) => matchesText(query, r.reference, r.tutorName) && (!status || r.status === status));
  const current = open ? (requests.find((r) => r.id === open) ?? null) : null;

  const confirm = async () => {
    if (!form.decision) return setError("Choose a decision.");
    setBusy(true);
    setError(null);
    try {
      await api.withdrawals.decide(user, current.id, form);
      setNotice(`${current.reference} was ${form.decision === "Approve" ? "approved" : "rejected"}. The decision is recorded; no payout was made.`);
      setOpen(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Withdrawals" description={pending ? `${pending} request${pending === 1 ? "" : "s"} waiting for a decision.` : "No requests are waiting."} />
      <MockNotice>Approving records your decision only. It does not transfer funds.</MockNotice>
      {notice && (
        <Alert tone="success" className="mb-3">
          {notice}
        </Alert>
      )}
      <FilterBar search={{ value: query, onChange: setQuery, label: "Search requests", placeholder: "Reference or tutor" }} filters={[{ id: "status", label: "Status", value: status, onChange: setStatus, options: [{ value: "", label: "Any status" }, { value: "Pending", label: "Pending" }, { value: "Approved", label: "Approved" }, { value: "Rejected", label: "Rejected" }] }]} shown={rows.length} total={requests.length} />
      <DataTable
        caption="Withdrawal requests"
        rows={rows}
        empty="No withdrawal requests yet."
        columns={[
          { key: "reference", header: "Reference", render: (r) => <span className="font-medium text-ink">{r.reference}</span> },
          { key: "tutor", header: "Tutor", render: (r) => r.tutorName },
          { key: "amount", header: "Amount", render: (r) => formatPrice(r.amountMinor) },
          { key: "requestedAt", header: "Requested", render: (r) => formatDate(r.requestedAt) },
          { key: "status", header: "Status", render: (r) => <WithdrawalBadge status={r.status} /> },
          { key: "sample", header: "Source", render: (r) => (r.sample ? <Badge>Sample data</Badge> : <Badge tone="info">Demo</Badge>) },
          {
            key: "action",
            header: <span className="sr-only">Action</span>,
            render: (r) => (
              <Button
                size="sm"
                variant={r.status === "Pending" ? "primary" : "ghost"}
                onClick={() => {
                  setOpen(r.id);
                  setForm({ decision: "", note: "" });
                  setError(null);
                }}
              >
                {r.status === "Pending" ? "Review" : "View"}
              </Button>
            ),
          },
        ]}
      />
      <Modal
        open={Boolean(current)}
        onClose={() => setOpen(null)}
        title={current ? `Withdrawal ${current.reference}` : "Withdrawal"}
        description={current ? `${current.tutorName} · ${formatPrice(current.amountMinor)}` : undefined}
        footer={
          current?.status === "Pending" ? (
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
        {current && (
          <div className="flex flex-col gap-3 text-body-md">
            <p>
              <span className="text-caption-md text-muted">Payout reference</span>
              <br />
              {current.payoutReference}
            </p>
            {current.status !== "Pending" ? (
              <p className="text-muted">
                {current.status} on {formatDate(current.decidedAt)}.{current.note ? ` Note: ${current.note}` : ""}
              </p>
            ) : (
              <>
                {error && <Alert tone="danger">{error}</Alert>}
                <RadioCards
                  legend="Decision"
                  name="withdrawal-decision"
                  columns={1}
                  value={form.decision}
                  onChange={(decision) => setForm((f) => ({ ...f, decision }))}
                  options={[
                    { value: "Approve", label: "Approve", description: "Records approval. No funds are sent by this demo." },
                    { value: "Reject", label: "Reject", description: "Releases the amount back to the Tutor's balance." },
                  ]}
                />
                {form.decision === "Reject" && <TextAreaField label="Reason for the Tutor" required rows={3} maxLength={1000} value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />}
              </>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
