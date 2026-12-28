import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const uploads = { mock: false, readSubtitle: vi.fn(), autoCaptions: vi.fn() };
vi.mock("@/lib/api", () => ({
  api: {
    uploads,
    subtitles: { listLanguages: () => [["en", "English"], ["ur", "Urdu"], ["hi", "Hindi"], ["bn", "Bengali"], ["zh", "Chinese"]].map(([code, label]) => ({ code, label })) },
  },
}));
const saveTranscript = vi.fn();
vi.mock("@/lib/transcript", () => ({ saveTranscript: (...a) => saveTranscript(...a) }));
const { TranscriptDialog } = await import("@/components/watch/TranscriptDialog");

/** The transcript in the learner's choice of the five languages, also those the Tutor did not upload (owner's request, 2026-12-28; M7-FE-1). */
describe("transcript download in any language", () => {
  const cues = [{ start: 0, end: 1, text: "x" }];
  const lesson = { id: "l1", title: "Loops", subtitleTracks: [{ language: "en", uploadId: "up-en" }] };
  let onClose;
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal ??= function showModal() { this.open = true; };
    HTMLDialogElement.prototype.close ??= function close() { this.open = false; };
    vi.clearAllMocks();
    onClose = vi.fn();
    render(<TranscriptDialog open onClose={onClose} lesson={lesson} course={{ id: "c1", title: "Python" }} />);
  });
  const pick = (name) => fireEvent.click(screen.getByRole("button", { name }));

  it("offers all five languages and says which ones were made automatically", () => {
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getAllByText("Auto captions")).toHaveLength(4);
  });

  it("downloads the Tutor's own subtitles in their language", async () => {
    uploads.readSubtitle.mockResolvedValue({ cues });
    pick(/English/);
    await waitFor(() => expect(saveTranscript).toHaveBeenCalledWith({ title: "Loops", courseTitle: "Python", language: "English", cues }, "en"));
    expect(uploads.readSubtitle).toHaveBeenCalledWith("up-en");
    expect(onClose).toHaveBeenCalled();
  });

  it("makes a language the Tutor did not upload, then downloads it", async () => {
    uploads.autoCaptions.mockResolvedValue(cues);
    pick(/Chinese/);
    await waitFor(() => expect(saveTranscript).toHaveBeenCalledWith({ title: "Loops", courseTitle: "Python", language: "Chinese", cues }, "zh"));
    expect(uploads.autoCaptions).toHaveBeenCalledWith("c1", "l1", "zh");
  });

  it("says why when a language is not available, and stays open for another choice", async () => {
    uploads.autoCaptions.mockRejectedValue(new Error("Automatic captions are paused."));
    pick(/Urdu/);
    expect(await screen.findByText(/Automatic captions are paused/)).toBeInTheDocument();
    expect(saveTranscript).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /English/ })).toBeEnabled();
  });
});
