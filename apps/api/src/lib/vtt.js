/** A small WebVTT reader for the AskTutor context. Returns cues as { start, end, text } in seconds. Unreadable blocks are skipped. */
const TIME = /(?:(\d+):)?(\d{1,2}):(\d{2})\.(\d{3})/;
const seconds = (text) => {
  const m = TIME.exec(text);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000 : null;
};

export function parseVtt(source) {
  const text = String(source ?? "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const cues = [];
  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split("\n");
    const at = lines.findIndex((l) => l.includes("-->"));
    if (at < 0) continue;
    const [from, to] = lines[at].split("-->");
    const start = seconds(from);
    const end = seconds(to);
    if (start === null || end === null || end < start) continue;
    const body = lines.slice(at + 1).join("\n").replace(/<[^>]+>/g, "").trim();
    if (body) cues.push({ start, end, text: body });
  }
  return cues;
}
