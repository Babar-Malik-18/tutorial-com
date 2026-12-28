import { describe, expect, it } from "vitest";
import { transcriptFileName, transcriptText } from "@/lib/transcript";

describe("transcript download (M4-FE-5, M7-FE-1)", () => {
  const cues = [
    { start: 0.4, end: 2, text: "Welcome to the lesson" },
    { start: 65, end: 70, text: "Two lines\n of one subtitle" },
  ];

  it("says what it belongs to, then gives each line with its time", () => {
    expect(transcriptText({ title: "Loops", courseTitle: "Python Basics", language: "English", cues }).split("\r\n")).toEqual([
      "Loops",
      "Course: Python Basics",
      "Transcript: English",
      "",
      "[0:00] Welcome to the lesson",
      "[1:05] Two lines of one subtitle",
      "",
    ]);
  });

  it("does not repeat the title of a standalone video", () => {
    expect(transcriptText({ title: "Loops", courseTitle: "Loops", language: "English", cues: [] })).not.toContain("Course:");
  });

  it("makes a safe file name from a title in any script", () => {
    expect(transcriptFileName("C++: References / Pointers?", "en")).toBe("c-references-pointers-transcript-en.txt");
    expect(transcriptFileName("پائتھن کا تعارف", "ur")).toBe("پائتھن-کا-تعارف-transcript-ur.txt");
    expect(transcriptFileName("???", "en")).toBe("lesson-transcript-en.txt");
  });
});
