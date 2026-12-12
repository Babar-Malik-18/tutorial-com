import { Fragment } from "react";
import Link from "next/link";

/** Only the platform's own pages become links: a link to anywhere else is shown as its text (M6-FE-5). */
const INTERNAL = /^\/(courses|videos|tutors)\/[A-Za-z0-9_-]+(\/learn\/[A-Za-z0-9_-]+)?$/;
const INLINE = /(\[[^\]\n]{1,200}\]\([^)\s]{1,300}\)|`[^`\n]+`|\*\*[^*\n]+\*\*)/g;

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
    if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={key}>{part.slice(2, -2)}</strong>;
    return <Fragment key={key}>{part}</Fragment>;
  });
}

/**
 * An AskTutor answer: paragraphs and line breaks, ```code blocks```, `inline code`, **bold**, and links to platform
 * courses, videos and tutors. Everything is rendered as text by React; no HTML from the answer is ever inserted.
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
          block.trim() && (
            <p key={i} className="whitespace-pre-line">
              {inline(block.trim(), i)}
            </p>
          )
        ),
      )}
    </div>
  );
}
