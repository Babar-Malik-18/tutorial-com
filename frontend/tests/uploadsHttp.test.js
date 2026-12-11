// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseVtt } from "@/lib/vtt";
import { validateSubmission } from "@/lib/validation";

/** Uploads over a fake XMLHttpRequest (M3-FE-1, M4-FE-1, M7-FE-4), the WebVTT reader, and the "every lesson needs a video" rule. */
let requests;
class FakeXhr {
  constructor() {
    this.headers = {};
    this.upload = {};
    requests.push(this);
  }
  open(method, url) {
    Object.assign(this, { method, url });
  }
  setRequestHeader(name, value) {
    this.headers[name.toLowerCase()] = value;
  }
  send(body) {
    this.body = body;
    this.upload.onprogress?.({ lengthComputable: true, loaded: 5, total: 10 });
    const answer = this.answers.shift();
    this.status = answer.status;
    this.responseText = JSON.stringify(answer.body);
    queueMicrotask(() => this.onload());
  }
}

let httpUploads;
beforeEach(async () => {
  vi.resetModules();
  requests = [];
  FakeXhr.prototype.answers = [];
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
  document.cookie = "csrf=tok123";
  URL.createObjectURL = undefined; // no object URLs here, so the browser-side length reading is skipped
  ({ httpUploads } = await import("@/lib/api/http/uploads"));
});
const realCreateObjectURL = URL.createObjectURL;
afterEach(() => {
  vi.unstubAllGlobals();
  URL.createObjectURL = realCreateObjectURL;
});

const file = (name, type, size = 4) => new File([new Uint8Array(size)], name, { type });

describe("http uploads", () => {
  it("sends the raw file with the type, name, csrf token and progress, and returns the stored description", async () => {
    const stored = { uploadId: "u1", name: "a.mp4", durationSec: 0 };
    FakeXhr.prototype.answers.push({ status: 201, body: { success: true, data: stored } });
    const progress = [];
    const result = await httpUploads.upload(file("my clip.mp4", "video/mp4"), { onProgress: (p) => progress.push(p) });
    expect(result).toEqual(stored);
    const [req] = requests;
    expect(req.method).toBe("PUT");
    expect(req.url).toMatch(/\/uploads\/video$/);
    expect(req.headers).toMatchObject({ "content-type": "video/mp4", "x-csrf-token": "tok123", "x-file-name": "my%20clip.mp4", "x-duration-sec": "0" });
    expect(req.withCredentials).toBe(true);
    expect(progress).toEqual([50]);
  });

  it("turns a server refusal into an error with the server's message", async () => {
    FakeXhr.prototype.answers.push({ status: 413, body: { success: false, error: { code: "FILE_TOO_LARGE", message: "That file is larger than the 500 MB limit." } } });
    await expect(httpUploads.upload(file("big.mp4", "video/mp4"))).rejects.toMatchObject({ code: "FILE_TOO_LARGE", message: "That file is larger than the 500 MB limit." });
  });

  it("uploads a subtitle with its language and builds the media address", async () => {
    FakeXhr.prototype.answers.push({ status: 201, body: { success: true, data: { uploadId: "s1", language: "ur" } } });
    await httpUploads.uploadSubtitle(file("ur.vtt", "text/vtt"), "ur");
    expect(requests[0].url).toMatch(/\/uploads\/subtitle\?language=ur$/);
    expect(httpUploads.mediaUrl("abc")).toMatch(/\/media\/abc$/);
    expect(httpUploads.mock).toBe(false);
  });
});

describe("WebVTT reader", () => {
  it("reads cues with and without hours, ignores styling tags and bad blocks", () => {
    const cues = parseVtt("\uFEFFWEBVTT\r\n\r\nNOTE a comment\r\n\r\n1\r\n00:01.500 --> 00:03.000\r\nHello <b>world</b>\r\n\r\n01:00:00.000 --> 01:00:02.250\r\nLine one\r\nLine two\r\n\r\nbroken --> block\r\ntext\r\n\r\n00:05.000 --> 00:04.000\r\nends before it starts\r\n");
    expect(cues).toEqual([
      { id: "c0", start: 1.5, end: 3, text: "Hello world" },
      { id: "c1", start: 3600, end: 3602.25, text: "Line one\nLine two" },
    ]);
    expect(parseVtt("")).toEqual([]);
  });
});

describe("submission rule for real storage", () => {
  const course = (lessonFile) => ({ type: "Course", title: "Python basics", description: "Learn the basics of Python.", categoryId: "python", level: "Beginner", priceMinor: 0, sections: [{ title: "Start", lessons: [{ title: "Hello", file: lessonFile }] }] });
  it("asks for a video on every lesson only when uploads are real", () => {
    expect(validateSubmission(course(null)).sections).toBeUndefined();
    expect(validateSubmission(course(null), undefined, { requireVideos: true }).sections).toMatch(/Upload a video for the lesson “Hello”/);
    expect(validateSubmission(course({ uploadId: "u1" }), undefined, { requireVideos: true }).sections).toBeUndefined();
  });
});
