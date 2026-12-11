import { describe, expect, it } from "vitest";
import { parseVtt } from "../src/lib/vtt.js";

describe("parseVtt (AskTutor context)", () => {
  it("reads cues and strips formatting tags", () => {
    const cues = parseVtt("WEBVTT\n\n00:00:01.000 --> 00:00:03.500\n<b>Hello</b> <c.x>world</c>\n\n00:01:00.000 --> 00:01:02.000\nSecond");
    expect(cues).toEqual([
      { start: 1, end: 3.5, text: "Hello world" },
      { start: 60, end: 62, text: "Second" },
    ]);
  });

  it("stays fast on a hostile file full of unclosed tags", () => {
    const hostile = `WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${"<".repeat(500_000)}`;
    const started = Date.now();
    parseVtt(hostile);
    const longTiming = `WEBVTT\n\n${"1".repeat(400_000)} --> 00:00:02.000\nText`;
    expect(parseVtt(longTiming)).toEqual([]); // an over-long timing line is skipped, not matched
    expect(Date.now() - started).toBeLessThan(500);
  });
});
