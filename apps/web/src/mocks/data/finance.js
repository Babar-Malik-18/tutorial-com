/**
 * FICTIONAL sample transactions and withdrawal requests so the finance screens are not empty.
 * Clearly marked `sample: true`; the UI labels them as mock data. No real money is involved.
 */
const day = (d) => new Date(Date.UTC(2026, 10, d, 10, 0, 0)).toISOString();

export const SAMPLE_PAYMENTS = [
  { id: "pay-sample-1", userId: "sample", buyerName: "Sample buyer A", courseId: "complete-python-masterclass", amountMinor: 2499, currency: "USD", last4: "4242", createdAt: day(2), status: "Success", sample: true },
  { id: "pay-sample-2", userId: "sample", buyerName: "Sample buyer B", courseId: "complete-python-masterclass", amountMinor: 2499, currency: "USD", last4: "1111", createdAt: day(5), status: "Success", sample: true },
  { id: "pay-sample-3", userId: "sample", buyerName: "Sample buyer C", courseId: "python-data-analysis-pandas", amountMinor: 2799, currency: "USD", last4: "4242", createdAt: day(9), status: "Success", sample: true },
  { id: "pay-sample-4", userId: "sample", buyerName: "Sample buyer D", courseId: "complete-python-masterclass", amountMinor: 2499, currency: "USD", last4: "0002", createdAt: day(11), status: "Failed", sample: true },
  { id: "pay-sample-5", userId: "sample", buyerName: "Sample buyer E", courseId: "java-object-oriented-programming", amountMinor: 1999, currency: "USD", last4: "4242", createdAt: day(12), status: "Success", sample: true },
  // Enough confirmed sales on Dr. Smith's courses to demonstrate a withdrawal above the provisional minimum.
  ...Array.from({ length: 30 }, (_, i) => ({
    id: `pay-sample-b${i + 1}`,
    userId: "sample",
    buyerName: `Sample buyer ${i + 6}`,
    courseId: i % 2 ? "python-data-analysis-pandas" : "complete-python-masterclass",
    amountMinor: i % 2 ? 2799 : 2499,
    currency: "USD",
    last4: "4242",
    createdAt: day(1 + (i % 12)),
    status: "Success",
    sample: true,
  })),
];

export const SAMPLE_WITHDRAWALS = [
  {
    id: "wd-sample-1",
    reference: "WD-SAMPLE-0001",
    tutorId: "t-sara-khan",
    tutorName: "Sara Khan",
    amountMinor: 6000,
    currency: "USD",
    payoutReference: "Sample payout account (mock)",
    status: "Pending",
    requestedAt: day(10),
    decidedAt: null,
    note: null,
    sample: true,
  },
  {
    id: "wd-sample-2",
    reference: "WD-SAMPLE-0002",
    tutorId: "t-wei-zhang",
    tutorName: "Wei Zhang",
    amountMinor: 5500,
    currency: "USD",
    payoutReference: "Sample payout account (mock)",
    status: "Rejected",
    requestedAt: day(4),
    decidedAt: day(6),
    note: "Sample rejection: payout account reference was incomplete.",
    sample: true,
  },
];
