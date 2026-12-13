"use client";

import { useState } from "react";
import { Check, Copy, Mail, Share2 } from "lucide-react";
import { withBasePath } from "@/lib/basePath";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/interactive";

/**
 * Share a video or course (M4-FE-2): copy the link, the device's own share sheet where the browser has one, or a share
 * page on a social network or by email. Nothing is sent anywhere until the learner picks an option, and only the public
 * page link and title are shared (NFR-16).
 */
const TARGETS = [
  { id: "whatsapp", label: "WhatsApp", color: "#25D366", href: (u, t) => `https://wa.me/?text=${encodeURIComponent(`${t} ${u}`)}` },
  { id: "facebook", label: "Facebook", color: "#1877F2", href: (u) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u)}` },
  { id: "x", label: "X", color: "#000000", href: (u, t) => `https://twitter.com/intent/tweet?url=${encodeURIComponent(u)}&text=${encodeURIComponent(t)}` },
  { id: "linkedin", label: "LinkedIn", color: "#0A66C2", href: (u) => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(u)}` },
  { id: "telegram", label: "Telegram", color: "#229ED9", href: (u, t) => `https://t.me/share/url?url=${encodeURIComponent(u)}&text=${encodeURIComponent(t)}` },
  { id: "reddit", label: "Reddit", color: "#FF4500", href: (u, t) => `https://www.reddit.com/submit?url=${encodeURIComponent(u)}&title=${encodeURIComponent(t)}` },
];

export function ShareDialog({ open, onClose, path, title }) {
  return (
    <Modal open={open} onClose={onClose} title="Share" description={title}>
      {open && <ShareOptions path={path} title={title} />}
    </Modal>
  );
}

/** Mounted each time the dialog opens, so "Copied" starts fresh. Only rendered in the browser (the dialog opens on a click). */
function ShareOptions({ path, title }) {
  const url = `${window.location.origin}${withBasePath(path)}`;
  const canNativeShare = typeof navigator.share === "function";
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      document.getElementById("share-link")?.select();
    }
  };
  const nativeShare = async () => {
    try {
      await navigator.share({ title, url });
    } catch {
      // the learner closed the share sheet
    }
  };
  const text = `${title} on Tutorial.com`;

  return (
    <>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4" aria-label="Share to">
        {TARGETS.map((t) => (
          <li key={t.id}>
            <a href={t.href(url, text)} target="_blank" rel="noopener noreferrer" className="flex flex-col items-center gap-1.5 rounded-control p-2 text-caption-md font-medium text-ink hover:bg-neutral-bg focus-visible:bg-neutral-bg focus-visible:outline-none">
              <span className="grid size-12 place-items-center rounded-full text-body-lg font-bold text-white" style={{ backgroundColor: t.color }} aria-hidden="true">
                {t.label[0]}
              </span>
              {t.label}
            </a>
          </li>
        ))}
        <li>
          <a href={`mailto:?subject=${encodeURIComponent(text)}&body=${encodeURIComponent(`${text}\n${url}`)}`} className="flex flex-col items-center gap-1.5 rounded-control p-2 text-caption-md font-medium text-ink hover:bg-neutral-bg focus-visible:bg-neutral-bg focus-visible:outline-none">
            <span className="grid size-12 place-items-center rounded-full bg-neutral-bg text-ink" aria-hidden="true">
              <Mail className="size-5" />
            </span>
            Email
          </a>
        </li>
        {canNativeShare && (
          <li>
            <button type="button" onClick={nativeShare} className="flex w-full flex-col items-center gap-1.5 rounded-control p-2 text-caption-md font-medium text-ink hover:bg-neutral-bg focus-visible:bg-neutral-bg focus-visible:outline-none">
              <span className="grid size-12 place-items-center rounded-full bg-primary-soft text-primary" aria-hidden="true">
                <Share2 className="size-5" />
              </span>
              More apps
            </button>
          </li>
        )}
      </ul>
      <div className="mt-4 flex gap-2">
        <label htmlFor="share-link" className="sr-only">
          Link
        </label>
        <input id="share-link" readOnly value={url} onFocus={(e) => e.target.select()} className="h-10 min-w-0 flex-1 rounded-control border border-line bg-neutral-bg px-3 text-body-md text-ink" />
        <Button onClick={copy} variant={copied ? "secondary" : "primary"}>
          {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />} {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p className="mt-2 text-caption-md text-muted" role="status">
        {copied ? "Link copied to your clipboard." : "Anyone with the link can see the public page."}
      </p>
    </>
  );
}
