import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatusPill } from "@/components/ui/display";
import { submittedText } from "@/components/studio/submittedText";

/** A submission's subtitles are made before the Admin gets it (owner's request, 2026-12-28; M3-FE-2, M7-FE-1). */
describe("a submission that is being prepared", () => {
  it("shows what is happening instead of waiting for an administrator", () => {
    const { rerender } = render(<StatusPill status="Submitted" preparing />);
    expect(screen.getByText("Preparing subtitles")).toBeTruthy();
    rerender(<StatusPill status="Submitted" preparing={false} />);
    expect(screen.getByText("Pending forwarding")).toBeTruthy();
  });

  it("tells the Tutor that it goes to an administrator by itself", () => {
    expect(submittedText({ title: "Closures", preparing: true })).toMatch(/“Closures” is saved\. Its subtitles are being made .* goes to an administrator by itself/);
    expect(submittedText({ title: "Closures", revisionOf: "c-1", preparing: true })).toMatch(/published version stays live.*Missing subtitles are being made first/);
    expect(submittedText({ title: "Closures", preparing: false })).toMatch(/is now waiting for an administrator to forward it/);
    expect(submittedText({ title: "Closures", revisionOf: "c-1", minorEdit: true })).toMatch(/minor edit, so they go straight/);
  });
});
