/** A small WebVTT reader for the AskTutor context. Returns cues as { start, end, text } in seconds. Unreadable blocks are skipped. */
// Anchored and bounded, so matching stays linear on hostile input.
const TIME = /^\s*(?:(\d{1,4}):)?(\d{1,2}):(\d{2})\.(\d{3})(?:\s|$)/;
const TIMING_LINE_MAX = 200;
const seconds = (text) => {
  const m = TIME.exec(text);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000 : null;
};

const CUE_MAX = 1000;

export function parseVtt(source) {
  const text = String(source ?? "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const cues = [];
  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split("\n");
    const at = lines.findIndex((l) => l.includes("-->"));
    if (at < 0 || lines[at].length > TIMING_LINE_MAX) continue;
    const [from, to] = lines[at].split("-->");
    const start = seconds(from);
    const end = seconds(to);
    if (start === null || end === null || end < start) continue;
    // Capped before the tag strip, and the pattern stops at the next "<", so a hostile file cannot make it slow.
    const body = lines.slice(at + 1).join("\n").slice(0, CUE_MAX).replace(/<[^<>]*>/g, "").trim();
    if (body) cues.push({ start, end, text: body });
  }
  return cues;
}

export const stamp = (sec) => {
  const ms = Math.round(sec * 1000);
  const pad = (n, w = 2) => String(n).padStart(w, "0");
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}.${pad(ms % 1000, 3)}`;
};
/** A translated line must not end the cue early or fake a timing line. */
export const cueText = (text) =>
  String(text)
    .replace(/-->/g, "→")
    .split(/\r?\n|\r/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, 1000);

/** Writes cues as a WebVTT file. Text is cleaned so a line cannot end a cue early or fake a timing line. */
export const formatVtt = (cues) => `WEBVTT\n\n${cues.map((c) => `${stamp(c.start)} --> ${stamp(c.end)}\n${cueText(c.text) || "…"}`).join("\n\n")}\n`;
