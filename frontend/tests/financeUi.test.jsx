import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// jsdom has no <dialog> modal support.
HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };

const session = { user: null };
vi.mock("@/lib/session/SessionProvider", () => ({ useSession: () => session }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => {} }), useSearchParams: () => new URLSearchParams() }));

import { WithdrawalQueue } from "@/app/admin/withdrawals/WithdrawalQueue";
import { PaymentsList } from "@/app/admin/payments/PaymentsList";
import { UsersList } from "@/app/admin/users/UsersList";
import { WithdrawalsView } from "@/app/studio/withdrawals/WithdrawalsView";
import { EarningsView } from "@/app/studio/earnings/EarningsView";

const admin = { id: "u-admin", name: "Admin", roles: ["admin"] };
const tutor = { id: "u-tutor", name: "Dr. Alan Smith", roles: ["student", "tutor"], tutorId: "t-alan-smith" };

describe("finance screens are labeled mock features", () => {
  it("Admin queue: approving records a decision and never claims funds were sent", async () => {
    session.user = admin;
    const user = userEvent.setup();
    render(<WithdrawalQueue />);
    expect(screen.getByText("Demo payments")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Review" })[0]);
    await user.click(screen.getByRole("button", { name: "Confirm decision" }));
    expect(await screen.findByText("Choose a decision.")).toBeInTheDocument();
    await user.click(screen.getByLabelText(/^Approve/));
    await user.click(screen.getByRole("button", { name: "Confirm decision" }));
    expect(await screen.findByText(/no payout was made/)).toBeInTheDocument();
  });

  it("Admin queue shows nothing to a non-Admin", () => {
    session.user = tutor;
    render(<WithdrawalQueue />);
    expect(screen.getByText("No withdrawal requests yet.")).toBeInTheDocument();
  });

  it("read-only Admin payments and users lists offer no actions", () => {
    session.user = admin;
    render(<PaymentsList />);
    render(<UsersList />);
    expect(screen.getAllByText("Sample data").length).toBeGreaterThan(0);
    expect(screen.getByText("Demo Student")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /refund|suspend|remove/i })).toBeNull();
  });

  it("Tutor submits a withdrawal and sees it Pending, with the minimum shown", async () => {
    session.user = tutor;
    const user = userEvent.setup();
    render(<WithdrawalsView />);
    expect(screen.getByText(/Minimum \$50\.00\./)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Amount/), "10");
    await user.type(screen.getByLabelText(/Payout reference/), "Demo account");
    await user.click(screen.getByRole("button", { name: "Submit request" }));
    expect(await screen.findByText(/below the minimum/)).toBeInTheDocument();
    await user.clear(screen.getByLabelText(/Amount/));
    await user.type(screen.getByLabelText(/Amount/), "60");
    await user.click(screen.getByRole("button", { name: "Submit request" }));
    await waitFor(() => expect(screen.getByText(/is Pending/)).toBeInTheDocument());
  });

  it("Tutor earnings show only their own payments and their eligibility status", () => {
    session.user = tutor;
    render(<EarningsView />);
    expect(screen.getAllByText(/^(Eligible|Not yet eligible)$/).length).toBeGreaterThan(0);
    expect(screen.getByText("Payments on your courses", { selector: "caption" })).toBeInTheDocument();
  });
});
