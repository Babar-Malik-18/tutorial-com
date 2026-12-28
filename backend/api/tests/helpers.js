/** A tiny but real MP4 header (an "ftyp" box), enough to pass the format check. */
export const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypmp42"), Buffer.alloc(32)]);
/** A tiny WebM (EBML) header. */
export const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(32)]);
export const VTT = "WEBVTT\n\n00:00.000 --> 00:02.000\nHello\n\n00:02.000 --> 00:04.000\nWorld\n";

/** Uploads a small video as `agent` (a test client with put) and returns the stored upload description. */
export async function uploadVideo(agent, { name = "clip.mp4", duration = 90, buffer = MP4, type = "video/mp4" } = {}) {
  const res = await agent.put("/uploads/video").set("Content-Type", type).set("x-file-name", encodeURIComponent(name)).set("x-duration-sec", String(duration)).send(buffer).expect(201);
  return res.body.data;
}

/** Gives a Video body, or every lesson of a Course body, a real uploaded file owned by `agent`. A body with `file: null` is left alone. */
export async function fill(agent, body) {
  if (body.type === "Video") return body.file === null ? body : { ...body, file: await uploadVideo(agent) };
  if (body.type !== "Course") return body;
  const sections = await Promise.all(
    (body.sections ?? []).map(async (s) => ({
      ...s,
      lessons: await Promise.all((s.lessons ?? []).map(async (l) => (l.file === undefined ? { ...l, file: await uploadVideo(agent, { name: `${l.title}.mp4`, duration: l.durationSec ?? 90 }) } : l))),
    })),
  );
  return { ...body, sections };
}

import os from "node:os";
import path from "node:path";
/** Where tests keep uploaded files (outside the repository). */
export const TEST_UPLOAD_DIR = path.join(os.tmpdir(), `tcom-test-uploads-${process.pid}`);

const OWN = { Urdu: "اردو میں ترجمہ: ", Hindi: "हिंदी में अनुवाद: ", Bengali: "বাংলায় অনুবাদ করা: ", "Simplified Chinese": "这是这一行字幕的简体中文翻译内容：" };
/** A stand-in translation: each line after a few words in the language the system prompt asks for. */
export const translated = ({ system, messages }) => {
  const [, language] = /into ([A-Z][A-Za-z ]+)\./.exec(system);
  return JSON.parse(messages[0].content).map((line) => `${OWN[language]}${line}`);
};
