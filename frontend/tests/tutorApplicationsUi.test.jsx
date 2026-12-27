import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { tutorApplications } from "@/lib/api/mock";
import { TutorApplications } from "@/app/admin/applications/TutorApplications";

// jsdom has no <dialog> modal support.
HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };

const APPS_KEY = "tutorial-com:mock-tutor-apps";
const base = { bio: "I have taught Python to undergraduates for five years.", languages: ["python"], qualifications: "MSc Computer Science", sampleUrl: null, decidedAt: "2026-12-20T10:00:00.000Z", note: null, criteriaMet: [] };
const seed = (apps) => window.localStorage.setItem(APPS_KEY, JSON.stringify(apps));

describe("Admin Tutor applications page (M1-FE-4, D4)", () => {
  it("names an applicant whose account is gone instead of leaving the cell blank", async () => {
    seed([{ ...base, id: "app-gone", userId: "u-gone", applicantName: "", email: "", accountDeleted: true, status: "Approved", submittedAt: "2026-12-15T10:00:00.000Z" }]);
    const user = userEvent.setup();
    render(<TutorApplications />);
    await user.click(screen.getByRole("tab", { name: /All/ }));
    expect(screen.getByText("Deleted account")).toBeInTheDocument();
  });

  it("approves directly when the admin ticks no criteria", async () => {
    seed([{ ...base, id: "app-p", userId: "u-student", applicantName: "Demo Student", email: "student@demo.tutorial.com", status: "Pending", decidedAt: null, submittedAt: "2026-12-27T10:00:00.000Z" }]);
    const user = userEvent.setup();
    render(<TutorApplications />);
    await user.click(screen.getByRole("button", { name: "Review Demo Student's application" }));
    expect(screen.getByText("Approval criteria (optional, only you see these)")).toBeInTheDocument();
    await user.click(screen.getByLabelText(/^Approve/));
    await user.click(screen.getByRole("button", { name: "Confirm decision" }));
    expect(await screen.findByText(/application was approved/)).toBeInTheDocument();
    expect(tutorApplications.listAll()[0]).toMatchObject({ status: "Approved", criteriaMet: [] });
  });

  it("deletes an application after the admin confirms", async () => {
    seed([
      { ...base, id: "app-1", userId: "u-1", applicantName: "Ahmed Zaidi", email: "a@example.com", status: "Approved", submittedAt: "2026-12-12T10:00:00.000Z" },
      { ...base, id: "app-2", userId: "u-1", applicantName: "Ahmed Zaidi", email: "a@example.com", status: "Approved", submittedAt: "2026-12-20T10:00:00.000Z" },
    ]);
    const user = userEvent.setup();
    render(<TutorApplications />);
    await user.click(screen.getByRole("tab", { name: /Approved/ }));
    await user.click(screen.getAllByRole("button", { name: "Delete Ahmed Zaidi's application" })[0]);
    const dialog = screen.getByRole("dialog", { name: "Delete this application?" });
    expect(within(dialog).getByText(/does not take away their Tutor role/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(tutorApplications.listAll()).toHaveLength(2);
    await user.click(screen.getAllByRole("button", { name: "Delete Ahmed Zaidi's application" })[0]);
    await user.click(screen.getByRole("button", { name: "Delete application" }));
    expect(await screen.findByText("Ahmed Zaidi's application was deleted.")).toBeInTheDocument();
    expect(tutorApplications.listAll()).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Delete Ahmed Zaidi's application" })).toHaveLength(1);
  });
});
