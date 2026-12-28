import { Fragment } from "react";
import Link from "next/link";

/** Only the platform's own pages become links: a link to anywhere else is shown as its text (M6-FE-5). */
const INTERNAL = /^\/(courses|videos|tutors)\/[A-Za-z0-9_-]+(\/learn\/[A-Za-z0-9_-]+)?$/;
// A link, `code`, **bold** or *italic*. The marks must touch the words, so "2 * 3 * 4" and "*args" stay as they are.
const INLINE = /(\[[^\]\n]{1,200}\]\([^)\s]{1,300}\)|`[^`\n]+`|\*\*(?=[^\s*])[^\n]+?(?<=[^\s*])\*\*|(?<![\w*])\*(?=[^\s*])[^*\n]+(?<=[^\s*])\*(?![\w*]))/g;
const BULLET = /^(\s*)[*•-]\s+(.+)$/;
const HEADING = /^\s*#{1,6}\s+(.+?)\s*#*$/;

function inline(text, keyPrefix) {
  return text.split(INLINE).map((part, i) => {
    const key = `${keyPrefix}-${i}`;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      return INTERNAL.test(link[2]) ? (
        <Link key={key} href={link[2]} className="font-medium text-primary underline-offset-2 hover:underline">
          {link[1]}
        </Link>
      ) : (
        <Fragment key={key}>{link[1]}</Fragment>
      );
    }
    if (/^`[^`]+`$/.test(part)) return <code key={key} className="rounded bg-neutral-bg px-1 py-0.5 font-mono text-[0.9em]">{part.slice(1, -1)}</code>;
    if (i % 2 === 1 && part.startsWith("**")) return <strong key={key}>{inline(part.slice(2, -2), key)}</strong>;
    if (i % 2 === 1 && part.startsWith("*")) return <em key={key}>{part.slice(1, -1)}</em>;
    return <Fragment key={key}>{part}</Fragment>;
  });
}

/** The text between code blocks: headings, bullet lists, and paragraphs that keep their line breaks. */
function prose(text, keyPrefix) {
  const parts = [];
  for (const line of text.split("\n")) {
    const heading = line.match(HEADING);
    const bullet = line.match(BULLET);
    const type = heading ? "heading" : bullet ? "list" : "text";
    const last = parts.at(-1);
    const item = heading ? heading[1].replace(/^\*\*(.+)\*\*$/, "$1") : bullet ? { text: bullet[2], nested: bullet[1].length > 1 } : line;
    if (last?.type === type && type !== "heading") last.items.push(item);
    else parts.push({ type, items: [item] });
  }
  return parts.map(({ type, items }, i) => {
    const key = `${keyPrefix}-${i}`;
    if (type === "heading") return <p key={key} className="font-semibold">{inline(items[0], key)}</p>;
    if (type === "list") {
      return (
        <ul key={key} className="list-disc space-y-1 ps-5">
          {items.map((item, n) => (
            <li key={n} className={item.nested ? "ms-5" : undefined}>{inline(item.text, `${key}-${n}`)}</li>
          ))}
        </ul>
      );
    }
    const paragraph = items.join("\n").trim();
    return paragraph && <p key={key} className="whitespace-pre-line">{inline(paragraph, key)}</p>;
  });
}

/**
 * An AskTutor answer: headings, bullet lists, paragraphs and line breaks, ```code blocks```, `inline code`, **bold**,
 * *italic*, and links to platform courses, videos and tutors. Everything is rendered as text by React; no HTML from the answer is ever inserted.
 */
export function ChatText({ text }) {
  const blocks = String(text).split(/```[a-zA-Z0-9+#-]*\n?/);
  return (
    <div className="space-y-2 text-ink">
      {blocks.map((block, i) =>
        i % 2 === 1 ? (
          <pre key={i} className="overflow-x-auto rounded-control bg-ink px-3 py-2 font-mono text-caption-md text-white">
            <code>{block.replace(/\n$/, "")}</code>
          </pre>
        ) : (
          <Fragment key={i}>{prose(block, i)}</Fragment>
        ),
      )}
    </div>
  );
}
