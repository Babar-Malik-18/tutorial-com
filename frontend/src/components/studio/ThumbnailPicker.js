"use client";

import { useEffect, useId, useState } from "react";
import { Check, ImagePlus, LoaderCircle, X } from "lucide-react";
import { api } from "@/lib/api";
import { THUMBNAIL_TYPES, THUMBNAIL_UPLOAD_MAX_BYTES, canMakeThumbnails, captureFrames, imageToJpeg } from "@/lib/image";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

/**
 * Thumbnail choice, like YouTube Studio (M3-FE-1): three frames taken from the video just chosen, or an uploaded picture.
 * The chosen image is saved straight away; `value` is `{ uploadId, url? }` (url only in the browser-only demo).
 */
export function ThumbnailPicker({ videoFile = null, value, onChange, error }) {
  const id = useId();
  const supported = canMakeThumbnails();
  const [captured, setCaptured] = useState({ file: null, frames: [], error: null }); // frames belong to the file they came from
  const [saving, setSaving] = useState(null); // index of the frame being saved, or "custom"
  const [chosen, setChosen] = useState(null);
  const [preview, setPreview] = useState(null); // a local preview of what was just saved
  const [problem, setProblem] = useState(null);

  useEffect(() => {
    if (!supported || !videoFile) return undefined;
    let cancelled = false;
    let made = [];
    captureFrames(videoFile)
      .then((blobs) => {
        made = blobs.map((blob) => ({ blob, src: URL.createObjectURL(blob) }));
        if (cancelled) made.forEach((f) => URL.revokeObjectURL(f.src));
        else setCaptured({ file: videoFile, frames: made, error: null });
      })
      .catch((e) => !cancelled && setCaptured({ file: videoFile, frames: [], error: `${e.message} You can still upload a picture.` }));
    return () => {
      cancelled = true;
      made.forEach((f) => URL.revokeObjectURL(f.src));
    };
  }, [videoFile, supported]);
  const framesReady = captured.file === videoFile;
  const reading = Boolean(supported && videoFile && !framesReady);
  const frames = videoFile && framesReady ? captured.frames : [];

  const save = async (blob, name, which, localSrc) => {
    setSaving(which);
    setProblem(null);
    try {
      const saved = await api.uploads.uploadThumbnail(blob, name);
      setChosen(which);
      setPreview(localSrc ?? null);
      onChange({ uploadId: saved.uploadId, ...(saved.url ? { url: saved.url } : {}) });
    } catch (e) {
      setProblem(e.message);
    } finally {
      setSaving(null);
    }
  };

  const onPicture = async (file) => {
    if (!file) return;
    if (!THUMBNAIL_TYPES.includes(file.type)) return setProblem("Choose a JPG, PNG or WebP picture.");
    if (file.size > THUMBNAIL_UPLOAD_MAX_BYTES) return setProblem("That picture is larger than 10 MB. Choose a smaller one.");
    try {
      const blob = await imageToJpeg(file);
      await save(blob, file.name.replace(/\.[^.]+$/, "") + ".jpg", "custom", URL.createObjectURL(blob));
    } catch (e) {
      setProblem(e.message);
    }
  };

  const current = preview ?? api.uploads.thumbnailSrc({ thumbnail: value, status: "Draft" });
  const message = problem ?? (videoFile && framesReady ? captured.error : null) ?? error;

  return (
    <fieldset className="flex flex-col gap-3" aria-describedby={`${id}-hint`}>
      <legend className="text-body-md font-medium text-ink">Thumbnail</legend>
      <p id={`${id}-hint`} className="-mt-1 text-caption-md text-muted">
        {videoFile ? "Pick a frame from your video or upload a picture. " : "Upload a picture. "}A 16:9 image looks best (1280×720); it is cropped to fit.
      </p>
      {!supported ? (
        <p className="text-body-md text-muted">This browser cannot prepare thumbnails. Try a current version of Chrome, Edge or Firefox.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {reading && [0, 1, 2].map((n) => <div key={n} className="flex aspect-video items-center justify-center rounded-thumb bg-neutral-bg"><LoaderCircle className="size-5 animate-spin text-muted" aria-label="Reading frames" /></div>)}
          {!reading &&
            frames.map((frame, i) => (
              <button
                key={frame.src}
                type="button"
                aria-pressed={chosen === i}
                aria-label={`Use frame ${i + 1} as the thumbnail`}
                disabled={saving !== null}
                onClick={() => save(frame.blob, `frame-${i + 1}.jpg`, i, frame.src)}
                className={cn("relative aspect-video overflow-hidden rounded-thumb border-2 bg-black", chosen === i ? "border-primary" : "border-transparent hover:border-primary/50")}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- a local blob preview */}
                <img src={frame.src} alt="" className="size-full object-cover" />
                {saving === i && <LoaderCircle className="absolute inset-0 m-auto size-6 animate-spin text-white" aria-hidden="true" />}
                {chosen === i && saving === null && <Check className="absolute top-1.5 right-1.5 size-5 rounded-full bg-primary p-0.5 text-white" aria-hidden="true" />}
              </button>
            ))}
          <label className={cn("flex aspect-video cursor-pointer flex-col items-center justify-center gap-1 rounded-thumb border-2 border-dashed text-caption-md font-medium text-muted hover:border-primary hover:text-primary", chosen === "custom" ? "border-primary" : "border-line")}>
            {saving === "custom" ? <LoaderCircle className="size-5 animate-spin" aria-hidden="true" /> : <ImagePlus className="size-5" aria-hidden="true" />}
            Upload thumbnail
            <input type="file" accept={THUMBNAIL_TYPES.join(",")} className="sr-only" disabled={saving !== null} onChange={(e) => { onPicture(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        </div>
      )}
      {current && (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- served by the API or a local preview */}
          <img src={current} alt="Chosen thumbnail" className="aspect-video w-40 rounded-thumb border border-line object-cover" />
          <Button variant="ghost" size="sm" onClick={() => { setChosen(null); setPreview(null); onChange(null); }}>
            <X className="size-4" aria-hidden="true" /> Remove thumbnail
          </Button>
        </div>
      )}
      {message && (
        <p role="alert" className="text-caption-md font-medium text-danger-fg">
          {message}
        </p>
      )}
    </fieldset>
  );
}
