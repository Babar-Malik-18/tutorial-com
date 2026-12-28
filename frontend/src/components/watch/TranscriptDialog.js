"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { api } from "@/lib/api";
import { saveTranscript } from "@/lib/transcript";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/display";
import { Modal } from "@/components/ui/interactive";

/** One language of a lesson's transcript: the Tutor's track, or automatic captions, which are made now if nobody asked before. */
async function cuesIn(code, course, lesson) {
  if (api.uploads.mock) return api.subtitles.getTrack(code, lesson.durationSec).cues;
  const track = lesson.subtitleTracks?.find((t) => t.language === code);
  return track ? (await api.uploads.readSubtitle(track.uploadId)).cues : api.uploads.autoCaptions(course.id, lesson.id, code);
}

/** The transcript as a text file in the learner's choice of the five languages, also those the Tutor did not upload (owner's request, 2026-12-28; M7-FE-1). */
export function TranscriptDialog({ open, onClose, lesson, course }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const made = (code) => !api.uploads.mock && !lesson.subtitleTracks?.some((t) => t.language === code);
  const close = () => {
    setError(null);
    onClose();
  };

  const download = async ({ code, label }) => {
    setBusy(code);
    setError(null);
    try {
      const cues = await cuesIn(code, course, lesson);
      saveTranscript({ title: lesson.title, courseTitle: course.title, language: label, cues }, code);
      close();
    } catch (e) {
      setError(`${label}: ${e.message}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal open={open} onClose={close} title="Download the transcript" description="Choose a language. You get a text file with the time of each line.">
      {error && (
        <Alert tone="danger" className="mb-3">
          {error}
        </Alert>
      )}
      <ul className="divide-y divide-line rounded-control border border-line">
        {api.subtitles.listLanguages().map((l) => (
          <li key={l.code} className="flex items-center gap-3 px-3 py-2">
            <span className="min-w-0 flex-1 text-body-md font-medium text-ink">{l.label}</span>
            {made(l.code) && <span className="text-caption-md text-muted">Auto captions</span>}
            <Button size="sm" variant="secondary" loading={busy === l.code} disabled={Boolean(busy)} onClick={() => download(l)} aria-label={`Download in ${l.label}`}>
              <Download className="size-4" aria-hidden="true" /> Download
            </Button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
