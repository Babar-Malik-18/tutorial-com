import { afterEach, describe, expect, it, vi } from "vitest";
import { requestedLanguage } from "@/lib/replyLanguage";
import { httpUploads } from "@/lib/api/http/uploads";

afterEach(() => vi.unstubAllGlobals());

describe("reply language asked for in the chat (M6-FE-9)", () => {
  it.each([
    ["Please reply in English", "en"],
    ["explain this loop in simple words, answer in Hindi", "hi"],
    ["Urdu mein batao", "ur"],
    ["In Chinese please", "zh"],
    ["switch to Bangla", "bn"],
    ["اسے ہندی میں سمجھائیں", "hi"],
    ["इसे उर्दू में समझाओ", "ur"],
    ["请用中文回答", "zh"],
  ])("%s", (question, code) => expect(requestedLanguage(question)).toBe(code));

  it.each(["How do I print Urdu text in Python?", "What is a closure?", "Which encoding do Chinese characters use in Java?", ""])("does not switch for: %s", (question) => expect(requestedLanguage(question)).toBeNull());
});

describe("automatic captions from the API (M7-FE-1)", () => {
  it("asks for one lesson and language, and gives every cue its own id", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ success: true, data: { language: "ur", cues: [{ start: 0, end: 2, text: "a" }, { start: 2, end: 4, text: "b" }] } }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const cues = await httpUploads.autoCaptions("c1", "l1", "ur");
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/captions\/c1\?language=ur&lessonId=l1$/);
    expect(cues.map((c) => c.id)).toEqual(["c0", "c1"]);
    await httpUploads.autoCaptions("c1", "l1", "ur", { savedOnly: true });
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/&saved=1$/); // loading a page never starts a translation
  });
});
