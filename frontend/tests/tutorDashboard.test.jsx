import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const session = { user: { id: "u-tutor", name: "Dr. Alan Smith", roles: ["student", "tutor"], tutorId: "t-alan-smith" }, activeMode: "tutor", switchMode: () => {} };
vi.mock("@/lib/session/SessionProvider", () => ({ useSession: () => session }));

import { api } from "@/lib/api";
import { TutorDashboard } from "@/app/studio/TutorDashboard";

afterEach(() => vi.restoreAllMocks());

describe("Tutor analytics dashboard (M9-FE-2)", () => {
  it("shows the server's figures per item, and an unrecorded figure is not shown as zero", async () => {
    vi.spyOn(api.analytics, "tutor").mockResolvedValue({
      items: [
        { id: "c1", type: "Course", title: "Python Basics", lessonCount: 3, views: 1200, enrollments: 4, completions: 1, averageProgress: 50, likes: 7, comments: 2, askTutorQuestions: 5 },
        { id: "v1", type: "Video", title: "Loops in 5 minutes", lessonCount: 1, views: 30, likes: null, comments: 0, askTutorQuestions: 0 },
      ],
      totals: { published: 2, views: 1230, enrollments: 4, completions: null, likes: 7, comments: 2, askTutorQuestions: 5 },
    });
    render(<TutorDashboard />);
    expect(await screen.findByText("Python Basics")).toBeInTheDocument();
    expect(screen.getAllByText("1.2K")).toHaveLength(2); // the total and the course row
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByText("Not recorded")).toBeInTheDocument(); // completions total is null
    expect(screen.getByRole("link", { name: "Loops in 5 minutes" })).toHaveAttribute("href", "/studio/analytics?id=v1"); // the item's own analytics
    expect(screen.getAllByRole("link", { name: "View public page" }).map((a) => a.getAttribute("href"))).toContain("/videos/v1");
  });

  it("says the analytics are unavailable when they fail to load, instead of showing zeros", async () => {
    vi.spyOn(api.analytics, "tutor").mockRejectedValue(new Error("network"));
    render(<TutorDashboard />);
    expect(await screen.findByText(/could not be loaded/)).toBeInTheDocument();
    expect(screen.getAllByText("Unavailable")).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
