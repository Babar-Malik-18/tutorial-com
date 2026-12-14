"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { SelectField } from "@/components/ui/Field";
import { Modal } from "@/components/ui/interactive";
import { SmartPlayer } from "@/components/watch/SmartPlayer";

const NONE = [];

/** Everything that can be played in a submission: the video itself, or each course lesson that has a file, with its subtitles. */
export function playableItems(submission) {
  if (!submission) return NONE;
  if (submission.type !== "Course") {
    return submission.file?.uploadId || api.uploads.mock ? [{ id: submission.file?.uploadId ?? submission.id, label: submission.title, tracks: submission.subtitles?.tracks ?? NONE, durationSec: submission.durationSec }] : NONE;
  }
  return (submission.sections ?? []).flatMap((section, s) =>
    (section.lessons ?? [])
      .filter((l) => l.file?.uploadId || api.uploads.mock)
      .map((l, i) => ({ id: l.file?.uploadId ?? l.id ?? `${s}-${i}`, label: `${s + 1}.${i + 1} ${l.title || "Untitled lesson"}`, tracks: l.subtitles?.tracks ?? NONE, durationSec: l.durationSec })),
  );
}

/**
 * Plays submitted or published content for the people who handle it (M3-FE-4, M4-FE-1): the Tutor who owns it, the assigned
 * Checker and the Admin. With the real API the file streams from storage with its subtitles, exactly as students would
 * see it; the API decides who may play it. In the demo, a labeled sample player with sample subtitles stands in.
 */
export function ContentPreview({ submission }) {
  const items = playableItems(submission);
  const [picked, setPicked] = useState(items[0]?.id ?? "");
  const current = items.find((i) => i.id === picked) ?? items[0];
  const mock = api.uploads.mock;
  const allLanguages = api.subtitles.listLanguages();
  const offered = mock ? allLanguages : allLanguages.filter((l) => current?.tracks?.some((t) => t.language === l.code));
  const [language, setLanguage] = useState("en");
  const [cues, setCues] = useState({});
  const trackKey = (current?.tracks ?? NONE).map((t) => `${t.language}:${t.uploadId}`).join(",");

  useEffect(() => {
    if (mock || !trackKey) return undefined;
    let live = true;
    Promise.all(
      trackKey.split(",").map(async (pair) => {
        const [code, uploadId] = pair.split(":");
        try {
          return [code, (await api.uploads.readSubtitle(uploadId)).cues];
        } catch {
          return [code, null];
        }
      }),
    ).then((entries) => live && setCues(Object.fromEntries(entries)));
    return () => {
      live = false;
    };
  }, [mock, trackKey]);

  const shownLanguage = language === "off" || offered.some((l) => l.code === language) ? language : (offered[0]?.code ?? "off");
  const cuesFor = (code) => (mock ? api.subtitles.getTrack(code, current?.durationSec || 600).cues : (cues[code] ?? null));

  return (
    <div className="flex flex-col gap-3">
      {items.length > 1 && <SelectField label="Lesson to play" value={current.id} onChange={(e) => setPicked(e.target.value)} options={items.map((i) => ({ value: i.id, label: i.label }))} />}
      <SmartPlayer
        key={current?.id ?? "none"}
        title={current?.label ?? submission.title}
        src={!mock && current ? api.uploads.mediaUrl(current.id) : null}
        mediaId={mock ? undefined : current?.id}
        durationHint={current?.durationSec || 600}
        languages={offered}
        language={shownLanguage}
        onLanguage={setLanguage}
        cuesFor={cuesFor}
        poster={api.uploads.thumbnailSrc?.(submission) ?? undefined}
        emptyMessage={mock ? null : items.length ? null : "No video file is attached to this content."}
      />
      {!mock && current && offered.length === 0 && <p className="text-caption-md text-muted">No subtitles are attached to this video.</p>}
    </div>
  );
}

/** The preview in a dialog, for tables of content (Admin approvals and all content, the Tutor's content list). */
export function PreviewModal({ submission, onClose }) {
  return (
    <Modal size="xl" open={Boolean(submission)} onClose={onClose} title={submission ? `Preview: ${submission.title}` : "Preview"} description={submission?.type === "Course" ? "Choose a lesson to play." : undefined}>
      {submission && <ContentPreview submission={submission} />}
    </Modal>
  );
}
