import { formatStamp } from "./chapters";

/** A file name from a title: letters and digits of any script, joined with dashes. */
const slug = (title) => String(title ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "lesson";

export const transcriptFileName = (title, language) => `${slug(title)}-transcript-${language}.txt`;

/** A transcript to read or print: what it belongs to, its language, then one line per subtitle with its time. */
export function transcriptText({ title, courseTitle = "", language, cues }) {
  const head = [title, courseTitle && courseTitle !== title ? `Course: ${courseTitle}` : null, `Transcript: ${language}`].filter(Boolean);
  return `${[...head, "", ...cues.map((c) => `[${formatStamp(c.start)}] ${c.text.replace(/\s*\n\s*/g, " ").trim()}`)].join("\r\n")}\r\n`;
}

/** Hands a file to the browser as a download. */
export function saveFile(blob, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** The mark at the start tells older Windows programs that the text is UTF-8, so Urdu, Hindi, Bengali and Chinese show correctly. */
export const saveTranscript = (details, code) => saveFile(new Blob(["\ufeff", transcriptText(details)], { type: "text/plain;charset=utf-8" }), transcriptFileName(details.title, code));
