"use client";

import { useState } from "react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useMyWithdrawals, usePolicy, useTutorPayments, useCatalog } from "@/lib/hooks";
import { computeEarnings, isEligible } from "@/lib/monetization";
import { formatDate, formatPrice } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Alert, Card, PageHeader } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { MockNotice } from "@/components/finance/MockNotice";
import { WithdrawalBadge } from "@/components/finance/WithdrawalBadge";

/** Tutor withdrawal request form and status list (I03, I04; M10-FE-8). No money moves. */
export function WithdrawalsView() {
  useCatalog(); // re-render when the live catalog loads or changes
  const { user } = useSession();
  const policy = usePolicy();
  const payments = useTutorPayments(user.tutorId);
  const withdrawals = useMyWithdrawals(user.tutorId);
  const courses = api.catalog.listByTutor(user.tutorId);
  const earnings = computeEarnings({ payments, withdrawals, courses });
  const eligible = isEligible(courses.reduce((sum, c) => sum + c.views, 0));

  const [form, setForm] = useState({ amount: "", payoutReference: "" });
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const dollars = Number(form.amount);
    const amountMinor = Number.isFinite(dollars) && form.amount.trim() !== "" ? Math.round(dollars * 100) : NaN;
    setBusy(true);
    setNotice(null);
    setErrors({});
    try {
      const request = await api.withdrawals.request(user, { amountMinor, payoutReference: form.payoutReference });
      setNotice({ tone: "success", text: `Request ${request.reference} was submitted and is Pending. An Administrator will review it.` });
      setForm({ amount: "", payoutReference: "" });
    } catch (error) {
      setErrors(error.code === "VALIDATION_ERROR" ? (error.details ?? {}) : {});
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setBusy(false);
    }
  };

  const min = formatPrice(policy.minWithdrawalMinor);
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Withdrawals" description="Request a withdrawal and follow its status." />
      <MockNotice>An administrator reviews each request. Approval records the decision; the payout itself is made outside the platform.</MockNotice>

      <Card className="p-5 sm:p-6">
        <h2 className="text-headline-sm">Request a withdrawal</h2>
        <p className="mt-1 text-body-md text-muted">
          Available balance: <strong className="text-ink">{earnings.available ? (earnings.availableMinor ? formatPrice(earnings.availableMinor) : "$0.00") : "Unavailable"}</strong>. Minimum {min}.
        </p>
        {!eligible && <Alert tone="warning" className="mt-3">Withdrawals open once you reach the monetization view threshold. See your progress on the Monetization page.</Alert>}
        {notice && (
          <Alert tone={notice.tone} className="mt-3">
            {notice.text}
          </Alert>
        )}
        <form onSubmit={submit} noValidate className="mt-4 grid gap-4 sm:grid-cols-2">
          <TextField label="Amount (USD)" required inputMode="decimal" value={form.amount} error={errors.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} disabled={!eligible} />
          <TextField
            label="Payout reference"
            required
            hint="A note identifying where you want to be paid. Payout account rules are not decided yet."
            value={form.payoutReference}
            error={errors.payoutReference}
            maxLength={100}
            onChange={(e) => setForm((f) => ({ ...f, payoutReference: e.target.value }))}
            disabled={!eligible}
          />
          <div className="sm:col-span-2">
            <Button type="submit" loading={busy} disabled={!eligible}>
              Submit request
            </Button>
          </div>
        </form>
      </Card>

      <h2 className="mt-8 mb-3 text-headline-sm">Your requests</h2>
      <DataTable
        caption="Your withdrawal requests"
        rows={withdrawals}
        empty="You have not requested a withdrawal yet."
        columns={[
          { key: "reference", header: "Reference", render: (w) => <span className="font-medium text-ink">{w.reference}</span> },
          { key: "amount", header: "Amount", render: (w) => formatPrice(w.amountMinor) },
          { key: "requestedAt", header: "Requested", render: (w) => formatDate(w.requestedAt) },
          { key: "status", header: "Status", render: (w) => <WithdrawalBadge status={w.status} /> },
          { key: "note", header: "Decision note", render: (w) => w.note ?? (w.status === "Approved" ? "Approved. Payout is handled outside this demo." : "-") },
        ]}
      />
    </div>
  );
}
