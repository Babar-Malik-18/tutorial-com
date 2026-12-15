"use client";

import { ChaptersField } from "@/components/studio/ChaptersField";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, AudioLines, CheckCircle2, FileVideo, GripVertical, Library, LoaderCircle, Plus, Trash2, UploadCloud } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useIsClient, useSubmissions } from "@/lib/hooks";
import { formatPrice } from "@/lib/format";
import { LEVELS, VIDEO_MAX_BYTES, parsePriceToMinor, validateAttachment, validateCurriculum, validateSubmission, validateVideoFile } from "@/lib/validation";
import { Button } from "@/components/ui/Button";
import { ThumbnailPicker } from "@/components/studio/ThumbnailPicker";
import { SelectField, TextAreaField, TextField } from "@/components/ui/Field";
import { Alert, Badge, Card, EmptyState, PageHeader, ProgressBar } from "@/components/ui/display";
import { Stepper } from "@/components/ui/Stepper";
import { cn } from "@/lib/cn";
import { changesBetween, isMinorEdit } from "@/lib/changes";
import { ChangeSummary } from "@/components/review/ChangeSummary";

const STEPS = {
  Video: ["Video file", "Details", "Review and submit"],
  Course: ["Course details", "Curriculum", "Review and submit"],
};

const blank = (type) => ({ type, title: "", description: "", categoryId: "", level: "", priceText: "", file: null, thumbnail: null, subtitles: { mode: "none", fileName: null }, notes: null, sections: [{ title: "", lessons: [{ title: "" }] }] });

const withoutUiState = ({ attachErrors: _ignored, ...rest }) => rest;

function fromDraft(draft) {
  return {
    ...blank(draft.type),
    ...draft,
    level: draft.level ?? "",
    priceText: draft.priceMinor ? (draft.priceMinor / 100).toFixed(2) : "",
    file: draft.file ?? null,
    thumbnail: draft.thumbnail ?? null,
    subtitles: draft.subtitles ?? { mode: "none", fileName: null },
    notes: draft.notes ?? null,
    sections: draft.sections?.length ? draft.sections : blank(draft.type).sections,
  };
}

export function SubmissionWizard() {
  const params = useSearchParams();
  const draftId = params.get("draft");
  const type = { video: "Video", course: "Course" }[params.get("type")];
  const ready = useIsClient();
  const submissions = useSubmissions();
  const { user } = useSession();

  // Load each draft once, keyed by its id: Next keeps this page alive between visits (cacheComponents), so opening a second
  // item must never show the first one's data. After submitting, its status changes, but the wizard stays to show the result.
  const [seed, setSeed] = useState({ id: null, value: null });
  const found = draftId ? submissions.find((s) => s.id === draftId && s.tutorId === user.tutorId && ["Draft", "Rejected"].includes(s.status)) : null;
  if (found && seed.id !== draftId) setSeed({ id: draftId, value: fromDraft(found) });
  // A finished wizard ("Submitted for review") starts fresh the next time the page is opened.
  const [round, setRound] = useState(0);
  // The draft is read again too: a withdrawn edit comes back with the changes saved on the server.
  const restart = () => {
    setRound((r) => r + 1);
    setSeed({ id: null, value: null });
  };

  if (!ready) return null;
  if (draftId) {
    if (seed.id !== draftId) {
      const other = submissions.find((s) => s.id === draftId && s.tutorId === user.tutorId);
      const inReview = other && ["Submitted", "WithChecker", "AwaitingAdmin"].includes(other.status);
      return (
        <EmptyState
          icon={FileVideo}
          title={inReview ? "These changes are being reviewed" : "Draft not found"}
          description={inReview ? "You can edit them again once the review is finished. The published version stays live meanwhile." : "Only your own drafts and returned content can be edited."}
          action={<Button href="/studio/content">Back to content</Button>}
        />
      );
    }
    return <Wizard key={`${draftId}-${round}`} initial={seed.value} onFinished={restart} />;
  }
  if (!type) return <CreateMenu />;
  return <Wizard key={`${type}-${round}`} initial={blank(type)} onFinished={restart} />;
}

/** H01: choose what to create. */
function CreateMenu() {
  const options = [
    { href: "/studio/new?type=video", icon: UploadCloud, title: "Upload a video", text: "Submit a single recorded video with its details for review." },
    { href: "/studio/new?type=course", icon: Library, title: "Create a course", text: "Organize lessons into sections and submit the course for review." },
  ];
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Create content" description="Everything you submit is reviewed by a Content Checker and approved by an administrator before students can see it." />
      <div className="grid gap-4 sm:grid-cols-2">
        {options.map(({ href, icon: Icon, title, text }) => (
          <Card key={href} className="p-5">
            <Icon className="size-8 text-primary" aria-hidden="true" />
            <h2 className="mt-3 text-headline-sm">{title}</h2>
            <p className="mt-1 mb-4 text-body-md text-muted">{text}</p>
            <Button href={href}>Start</Button>
          </Card>
        ))}
      </div>
    </div>
  );
}

function Wizard({ initial, onFinished }) {
  const { user } = useSession();
  const [form, setForm] = useState(initial);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(null); // which upload is running: "video" or "lesson-<section>-<lesson>"
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(null);
  const [videoFile, setVideoFile] = useState(null); // the file chosen in this session, for thumbnail frames
  // Once submitted, leaving the page resets the wizard, so the next visit starts clean instead of on the old result.
  const finished = useRef(false);
  useEffect(() => {
    finished.current = Boolean(done);
  }, [done]);
  useEffect(() => () => finished.current && onFinished?.(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const steps = STEPS[form.type];
  const categories = api.catalog.listCategories();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const payload = () => ({ ...withoutUiState(form), priceMinor: parsePriceToMinor(form.priceText) ?? form.priceText, sections: form.type === "Course" ? form.sections : undefined });
  const needVideos = !api.uploads.mock; // with real storage every video and lesson must have its file
  // Editing published content: its video and the videos of its existing lessons stay (owner's decision, 2026-12-15).
  const submissions = useSubmissions();
  const original = form.revisionOf ? (submissions.find((s) => s.id === form.revisionOf) ?? null) : null;
  const lockedLessons = new Set((original?.sections ?? []).flatMap((s) => (s.lessons ?? []).map((l) => l.id)).filter(Boolean));

  const chooseFile = async (file) => {
    if (!file) return;
    const problems = validateVideoFile(file);
    setMessage(null);
    if (Object.keys(problems).length) return setErrors({ file: problems.file });
    setErrors({});
    setUploading("video");
    setProgress(0);
    try {
      set({ file: await api.uploads.upload(file, { onProgress: setProgress }) });
      setVideoFile(file);
    } catch (error) {
      setErrors({ file: error.message });
    } finally {
      setUploading(null);
    }
  };

  /** Uploads the video for one lesson of the curriculum. */
  const chooseLessonFile = async (i, k, file) => {
    if (!file) return;
    const problems = validateVideoFile(file);
    setMessage(null);
    if (Object.keys(problems).length) return setErrors({ sections: problems.file });
    setErrors({});
    setUploading(`lesson-${i}-${k}`);
    setProgress(0);
    try {
      const uploaded = await api.uploads.upload(file, { onProgress: setProgress });
      setForm((f) => ({ ...f, sections: f.sections.map((sec, a) => (a !== i ? sec : { ...sec, lessons: sec.lessons.map((l, b) => (b === k ? { ...l, file: uploaded, durationSec: uploaded.durationSec } : l)) })) }));
    } catch (error) {
      setErrors({ sections: error.message });
    } finally {
      setUploading(null);
    }
  };

  const save = async (submit) => {
    setBusy(true);
    setMessage(null);
    try {
      const record = await api.review.saveSubmission(user.tutorId, payload(), { submit });
      if (submit) setDone(record);
      else {
        set({ id: record.id });
        setMessage({ tone: "success", text: "Draft saved. You can continue later from your dashboard." });
      }
    } catch (error) {
      setErrors(error.details ?? {});
      setMessage({ tone: "danger", text: error.message });
    } finally {
      setBusy(false);
    }
  };

  const stepErrors = () => {
    const all = validateSubmission(payload(), undefined, { requireVideos: needVideos });
    const fields = form.type === "Video" ? [["file"], ["title", "description", "categoryId", "subtitles"]] : [["title", "description", "categoryId", "level", "priceMinor"], ["sections"]];
    return Object.fromEntries(Object.entries(all).filter(([key]) => (fields[step] ?? []).includes(key)));
  };

  const next = () => {
    const found = stepErrors();
    setErrors(found);
    setMessage(null);
    if (Object.keys(found).length === 0) setStep((s) => s + 1);
  };

  if (done) {
    return (
      <div className="mx-auto max-w-xl">
        <EmptyState
          icon={CheckCircle2}
          title="Submitted for review"
          description={done.minorEdit ? `Your changes to “${done.title}” are a minor edit, so they go straight to an administrator. The published version stays live until they publish them.` : done.revisionOf ? `Your changes to “${done.title}” are waiting for review. The published version stays live until an administrator publishes them.` : `“${done.title}” is now waiting for an administrator to forward it to a Content Checker. You'll see feedback on your dashboard.`}
          action={<Button href="/studio">Back to dashboard</Button>}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={form.revisionOf || form.id ? (form.type === "Video" ? "Edit video" : "Edit course") : form.type === "Video" ? "Upload a video" : "Create a course"} description={form.revisionOf ? "Editing published content. It stays live while your changes are reviewed, and is updated once an administrator publishes them." : form.id ? "Editing a saved draft." : undefined} />
      {form.status === "Rejected" && (
        <Alert tone="warning" title="Returned with feedback" className="mb-4">
          {form.adminNote}
          {form.checkerComments && <span className="mt-1 block text-muted">Content Checker: {form.checkerComments}</span>}
          <span className="mt-1 block">Fix the points above, then submit again. It will be reviewed again.</span>
        </Alert>
      )}
      <Stepper steps={steps} current={step} className="mb-6" />
      {message && (
        <Alert tone={message.tone} className="mb-4">
          {message.text}
        </Alert>
      )}
      <Card className="p-5">
        {form.type === "Video" && step === 0 && <FileStep form={form} locked={Boolean(form.revisionOf)} errors={errors} uploading={uploading === "video"} progress={progress} onFile={chooseFile} onRemove={() => { set({ file: null }); setVideoFile(null); }} />}
        {((form.type === "Video" && step === 1) || (form.type === "Course" && step === 0)) && <DetailsStep form={form} errors={errors} set={set} categories={categories} videoFile={videoFile} />}
        {form.type === "Course" && step === 1 && <CurriculumStep sections={form.sections} error={errors.sections} onChange={(sections) => set({ sections })} withFiles={needVideos} locked={lockedLessons} uploading={uploading} progress={progress} onUpload={chooseLessonFile} />}
        {step === 2 && <ReviewStep form={form} original={original} categories={categories} errors={errors} />}
      </Card>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" disabled={step === 0 || busy} onClick={() => setStep((s) => s - 1)}>
          Back
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" loading={busy} disabled={Boolean(uploading)} onClick={() => save(false)}>
            Save draft
          </Button>
          {step < 2 ? (
            <Button disabled={Boolean(uploading)} onClick={next}>
              Continue
            </Button>
          ) : (
            <Button loading={busy} onClick={() => save(true)}>
              Submit for review
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function FileStep({ form, locked, errors, uploading, progress, onFile, onRemove }) {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-headline-sm">Video file</h2>
      {api.uploads.mock ? (
        <Alert tone="warning" title="Mock upload">
          This demo does not store videos. Only the file&apos;s name, size and type are recorded; the video itself is not stored or playable.
        </Alert>
      ) : (
        <p className="text-body-md text-muted">Your video is uploaded to this platform&apos;s own storage. Only you, the assigned Content Checker and administrators can watch it until it is published.</p>
      )}
      {locked && <Alert tone="info">This video is published, so the video itself can&apos;t be replaced. You can change its title, description, thumbnail, chapters, subtitles and notes. To use a different video, upload it as new content.</Alert>}
      {form.file ? (
        <div className="flex items-center justify-between gap-3 rounded-control border border-line p-3">
          <span className="flex items-center gap-2 text-body-md">
            <FileVideo className="size-5 text-primary" aria-hidden="true" />
            <span className="font-medium text-ink">{form.file.name}</span>
            <span className="text-muted">({(form.file.sizeBytes / 1048576).toFixed(1)} MB)</span>
          </span>
          {locked ? (
            <Badge tone="neutral">Published video</Badge>
          ) : (
          <span className="flex items-center gap-1">
            <label className={cn("inline-flex cursor-pointer items-center gap-1 rounded-control px-3 py-1.5 text-caption-md font-medium text-primary hover:bg-primary-soft", uploading && "pointer-events-none opacity-50")}>
              Replace video
              <input type="file" accept="video/mp4,video/webm" className="sr-only" disabled={uploading} aria-label="Replace the video file" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            <Button variant="ghost" size="sm" onClick={onRemove} disabled={uploading}>
              Remove
            </Button>
          </span>
          )}
        </div>
      ) : (
        <div>
          <label htmlFor="video-file" className="mb-1.5 block text-body-md font-medium text-ink">
            Choose a video <span className="text-danger">*</span>
          </label>
          <input
            id="video-file"
            type="file"
            accept="video/mp4,video/webm"
            disabled={uploading}
            aria-invalid={Boolean(errors.file) || undefined}
            aria-describedby="video-file-hint"
            onChange={(e) => onFile(e.target.files?.[0])}
            className="block w-full text-body-md file:mr-3 file:rounded-control file:border-0 file:bg-primary file:px-4 file:py-2 file:font-medium file:text-white"
          />
          <p id="video-file-hint" className="mt-1.5 text-caption-md text-muted">
            MP4 or WebM, up to {VIDEO_MAX_BYTES / 1048576} MB.
          </p>
          {uploading && (api.uploads.mock ? <p className="mt-2 text-body-md text-muted">Uploading (mock)…</p> : <ProgressBar className="mt-3" value={progress} label={`Uploading… ${progress}%`} />)}
        </div>
      )}
      {form.file && uploading && (api.uploads.mock ? <p className="text-body-md text-muted">Uploading (mock)…</p> : <ProgressBar value={progress} label={`Uploading the new video… ${progress}%`} />)}
      {errors.file && (
        <p className="text-caption-md font-medium text-danger-fg" role="alert">
          {errors.file}
        </p>
      )}
    </div>
  );
}

function DetailsStep({ form, errors, set, categories, videoFile }) {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-headline-sm">Details</h2>
      <TextField label="Title" required maxLength={100} value={form.title} onChange={(e) => set({ title: e.target.value })} error={errors.title} />
      <TextAreaField label="Description" required maxLength={2000} value={form.description} onChange={(e) => set({ description: e.target.value })} error={errors.description} />
      <SelectField
        label="Programming language"
        required
        value={form.categoryId}
        onChange={(e) => set({ categoryId: e.target.value })}
        options={[{ value: "", label: "Select a language" }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
        error={errors.categoryId}
      />
      <ThumbnailPicker
        videoFile={form.type === "Video" ? videoFile : null}
        sourceUpload={form.type === "Video" ? form.file : (form.sections ?? []).flatMap((s) => s.lessons ?? []).find((l) => l.file)?.file}
        value={form.thumbnail}
        onChange={(thumbnail) => set({ thumbnail })}
        error={errors.thumbnail}
      />
      {form.type === "Video" && <ChaptersField value={form.chapters ?? []} lengthSec={form.file?.durationSec ?? 0} onChange={(chapters) => set({ chapters })} />}
      {form.type === "Video" && <SubtitlesAndNotes form={form} errors={errors} set={set} />}
      {form.type === "Course" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Level"
            required
            value={form.level}
            onChange={(e) => set({ level: e.target.value })}
            options={[{ value: "", label: "Select a level" }, ...LEVELS.map((l) => ({ value: l, label: l }))]}
            error={errors.level}
          />
          <TextField
            label="Price (USD)"
            inputMode="decimal"
            placeholder="0.00"
            hint="Leave empty for a free course."
            value={form.priceText}
            onChange={(e) => set({ priceText: e.target.value })}
            error={errors.priceMinor}
          />
        </div>
      )}
    </div>
  );
}

/** Moves one item of a list to another position. */
const moveItem = (list, from, to) => {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

/**
 * H07 curriculum builder (M3-FE-9): sections and lessons, reordered by drag and drop or with the move buttons (keyboard and
 * screen reader friendly). With real storage each lesson gets its video and, optionally, subtitles: generated from the audio,
 * uploaded, or translated by AI, exactly as for a single video (M7-FE-4).
 */
function CurriculumStep({ sections, error, onChange, withFiles, locked = new Set(), uploading, progress, onUpload }) {
  const [drag, setDrag] = useState(null); // { kind: "section", i } or { kind: "lesson", i, k }
  const [over, setOver] = useState(null);
  const [announce, setAnnounce] = useState("");
  const updateSection = (i, patch) => onChange(sections.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const updateLesson = (i, k, patch) => updateSection(i, { lessons: sections[i].lessons.map((l, m) => (m === k ? { ...l, ...patch } : l)) });
  const moveSection = (from, to) => {
    if (to < 0 || to >= sections.length || from === to) return;
    onChange(moveItem(sections, from, to));
    setAnnounce(`Section ${from + 1} moved to position ${to + 1}.`);
  };
  /** Moves a lesson within its section or into another section (by drag and drop). */
  const moveLesson = (i, k, toSection, toIndex) => {
    if (toSection === i) {
      if (toIndex < 0 || toIndex >= sections[i].lessons.length || toIndex === k) return;
      updateSection(i, { lessons: moveItem(sections[i].lessons, k, toIndex) });
      setAnnounce(`Lesson ${k + 1} moved to position ${toIndex + 1} in section ${i + 1}.`);
      return;
    }
    if (sections[i].lessons.length === 1) return setAnnounce("A section needs at least one lesson.");
    const lesson = sections[i].lessons[k];
    onChange(
      sections.map((s, j) => {
        if (j === i) return { ...s, lessons: s.lessons.filter((_, m) => m !== k) };
        if (j === toSection) return { ...s, lessons: [...s.lessons.slice(0, toIndex), lesson, ...s.lessons.slice(toIndex)] };
        return s;
      }),
    );
    setAnnounce(`Lesson moved to section ${toSection + 1}, position ${toIndex + 1}.`);
  };
  const endDrag = () => {
    setDrag(null);
    setOver(null);
  };
  const dropOnSection = (j) => (e) => {
    e.preventDefault();
    if (drag?.kind === "section") moveSection(drag.i, j);
    else if (drag?.kind === "lesson" && drag.i !== j) moveLesson(drag.i, drag.k, j, sections[j].lessons.length);
    endDrag();
  };
  const dropOnLesson = (j, m) => (e) => {
    if (drag?.kind !== "lesson") return;
    e.preventDefault();
    e.stopPropagation();
    moveLesson(drag.i, drag.k, j, m);
    endDrag();
  };
  const allowDrop = (key) => (e) => {
    if (!drag) return;
    e.preventDefault();
    if (over !== key) setOver(key);
  };

  return (
    <div className="flex flex-col gap-5">
      <h2 className="text-headline-sm">Curriculum</h2>
      <p className="-mt-3 text-caption-md text-muted">Drag sections and lessons by the handle to reorder them, or use the arrow buttons. A lesson can also be dragged into another section.</p>
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>
      {error && (
        <p className="text-caption-md font-medium text-danger-fg" role="alert">
          {error}
        </p>
      )}
      {sections.map((section, i) => (
        <fieldset
          key={i}
          onDragOver={allowDrop(`s-${i}`)}
          onDrop={dropOnSection(i)}
          className={`rounded-control border p-4 transition-colors ${over === `s-${i}` && drag ? "border-primary bg-primary/5" : "border-line"} ${drag?.kind === "section" && drag.i === i ? "opacity-60" : ""}`}
        >
          <legend className="px-1 text-body-md font-semibold">Section {i + 1}</legend>
          <div className="flex items-end gap-2">
            <span
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", `section-${i}`);
                setDrag({ kind: "section", i });
              }}
              onDragEnd={endDrag}
              className="mb-2 cursor-grab text-muted active:cursor-grabbing"
              title="Drag to reorder this section"
              aria-hidden="true"
              data-testid={`drag-section-${i + 1}`}
            >
              <GripVertical className="size-5" />
            </span>
            <TextField label="Section title" className="flex-1" value={section.title} onChange={(e) => updateSection(i, { title: e.target.value })} />
            <Button variant="ghost" size="sm" aria-label={`Move section ${i + 1} up`} disabled={i === 0} onClick={() => moveSection(i, i - 1)}>
              <ArrowUp className="size-4" aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="sm" aria-label={`Move section ${i + 1} down`} disabled={i === sections.length - 1} onClick={() => moveSection(i, i + 1)}>
              <ArrowDown className="size-4" aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="sm" aria-label={`Remove section ${i + 1}`} disabled={sections.length === 1} onClick={() => onChange(sections.filter((_, j) => j !== i))}>
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </div>
          <div className="mt-3 flex flex-col gap-2">
            {section.lessons.map((lesson, k) => (
              <div
                key={k}
                onDragOver={drag?.kind === "lesson" ? allowDrop(`l-${i}-${k}`) : undefined}
                onDrop={dropOnLesson(i, k)}
                className={`flex flex-col gap-1.5 rounded-control p-1 ${over === `l-${i}-${k}` && drag?.kind === "lesson" ? "outline-2 outline-primary outline-dashed" : ""} ${drag?.kind === "lesson" && drag.i === i && drag.k === k ? "opacity-60" : ""}`}
              >
                <div className="flex items-end gap-2">
                  <span
                    draggable
                    onDragStart={(e) => {
                      e.stopPropagation();
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", `lesson-${i}-${k}`);
                      setDrag({ kind: "lesson", i, k });
                    }}
                    onDragEnd={endDrag}
                    className="mb-2 cursor-grab text-muted active:cursor-grabbing"
                    title="Drag to reorder this lesson"
                    aria-hidden="true"
                    data-testid={`drag-lesson-${i + 1}-${k + 1}`}
                  >
                    <GripVertical className="size-4" />
                  </span>
                  <TextField label={`Lesson ${k + 1} title`} className="flex-1" value={lesson.title} onChange={(e) => updateLesson(i, k, { title: e.target.value })} />
                  <Button variant="ghost" size="sm" aria-label={`Move lesson ${k + 1} of section ${i + 1} up`} disabled={k === 0} onClick={() => moveLesson(i, k, i, k - 1)}>
                    <ArrowUp className="size-4" aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" size="sm" aria-label={`Move lesson ${k + 1} of section ${i + 1} down`} disabled={k === section.lessons.length - 1} onClick={() => moveLesson(i, k, i, k + 1)}>
                    <ArrowDown className="size-4" aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" size="sm" aria-label={`Remove lesson ${k + 1} from section ${i + 1}`} disabled={section.lessons.length === 1} onClick={() => updateSection(i, { lessons: section.lessons.filter((_, m) => m !== k) })}>
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
                {withFiles && (
                  <div className="text-body-md">
                    {lesson.file ? (
                      <span className="flex items-center gap-2 text-muted">
                        <FileVideo className="size-4 text-primary" aria-hidden="true" /> {lesson.file.name} ({(lesson.file.sizeBytes / 1048576).toFixed(1)} MB)
                        {lesson.id && locked.has(lesson.id) ? (
                          <Badge tone="neutral">Published video, can&apos;t be replaced</Badge>
                        ) : uploading === `lesson-${i}-${k}` ? (
                          <span className="text-caption-md">Uploading {progress}%…</span>
                        ) : (
                          <label className={cn("inline-flex cursor-pointer items-center rounded-control px-3 py-1.5 text-caption-md font-medium text-primary hover:bg-primary-soft", uploading && "pointer-events-none opacity-50")}>
                            Replace video
                            <input type="file" accept="video/mp4,video/webm" className="sr-only" disabled={Boolean(uploading)} aria-label={`Replace the video for lesson ${k + 1} of section ${i + 1}`} onChange={(e) => { onUpload(i, k, e.target.files?.[0]); e.target.value = ""; }} />
                          </label>
                        )}
                        {!(lesson.id && locked.has(lesson.id)) && (
                          <Button variant="ghost" size="sm" disabled={Boolean(uploading)} onClick={() => updateLesson(i, k, { file: null, durationSec: 0, subtitles: null })}>
                            Remove video
                          </Button>
                        )}
                      </span>
                    ) : uploading === `lesson-${i}-${k}` ? (
                      <ProgressBar value={progress} label={`Uploading lesson ${k + 1}… ${progress}%`} />
                    ) : (
                      <label className="flex flex-wrap items-center gap-2 text-muted">
                        <span>Video for lesson {k + 1} (MP4 or WebM)</span>
                        <input type="file" accept="video/mp4,video/webm" disabled={Boolean(uploading)} aria-label={`Video file for lesson ${k + 1} of section ${i + 1}`} onChange={(e) => onUpload(i, k, e.target.files?.[0])} className="max-w-full text-caption-md" />
                      </label>
                    )}
                    {lesson.file && <LessonSubtitles lesson={lesson} label={`lesson ${k + 1} of section ${i + 1}`} onChange={(subtitles) => updateLesson(i, k, { subtitles })} />}
                    {lesson.file && (
                      <details className="mt-2" open={Boolean(lesson.chapters?.length)}>
                        <summary className="cursor-pointer text-caption-md font-medium text-primary">Chapters for lesson {k + 1} (optional)</summary>
                        <ChaptersField label={`Chapters for lesson ${k + 1} of section ${i + 1}`} value={lesson.chapters ?? []} lengthSec={lesson.durationSec ?? lesson.file?.durationSec ?? 0} onChange={(chapters) => updateLesson(i, k, { chapters })} />
                      </details>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => updateSection(i, { lessons: [...section.lessons, { title: "" }] })}>
            <Plus className="size-4" aria-hidden="true" /> Add lesson
          </Button>
        </fieldset>
      ))}
      <Button variant="secondary" className="self-start" onClick={() => onChange([...sections, { title: "", lessons: [{ title: "" }] }])}>
        <Plus className="size-4" aria-hidden="true" /> Add section
      </Button>
    </div>
  );
}

/** Subtitles for one lesson, folded away until opened: the same tools as for a single video (generate, upload, translate). */
function LessonSubtitles({ lesson, label, onChange }) {
  const subtitles = lesson.subtitles ?? { mode: "none", fileName: null, tracks: [] };
  const count = subtitles.tracks?.length ?? 0;
  return (
    <details className="mt-2 rounded-control border border-line px-3 py-2">
      <summary className="cursor-pointer text-body-md font-medium text-ink">
        Subtitles for {label} {count ? <Badge tone="success">{count} language{count === 1 ? "" : "s"}</Badge> : <span className="text-caption-md font-normal text-muted">(optional)</span>}
      </summary>
      <div className="mt-2">
        <LiveSubtitles form={{ file: lesson.file, subtitles }} errors={{}} set={(patch) => onChange(patch.subtitles)} />
      </div>
    </details>
  );
}

const SUBTITLE_OPTIONS = [
  { value: "none", label: "No subtitles" },
  { value: "auto", label: "Generate automatically (demo)" },
  { value: "upload", label: "Upload a WebVTT (.vtt) file" },
];

/** Optional subtitles and study notes (M7-FE-4, M4-FE-5). Automatic generation needs a speech-to-text service that is not configured. */
function SubtitlesAndNotes({ form, errors, set }) {
  if (!api.uploads.mock) {
    return (
      <>
        <LiveSubtitles form={form} errors={errors} set={set} />
        <LiveNotes form={form} set={set} />
      </>
    );
  }
  const onFile = (kind) => (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const problem = validateAttachment(kind, file);
    if (problem) {
      set({ attachErrors: { ...form.attachErrors, [kind]: problem } });
      event.target.value = "";
      return;
    }
    set(kind === "subtitles" ? { subtitles: { mode: "upload", fileName: file.name }, attachErrors: { ...form.attachErrors, subtitles: null } } : { notes: { fileName: file.name }, attachErrors: { ...form.attachErrors, notes: null } });
  };
  return (
    <fieldset className="flex flex-col gap-4 rounded-card border border-line p-4">
      <legend className="px-1 text-body-md font-semibold text-ink">Subtitles and notes (optional)</legend>
      <SelectField
        label="Subtitles"
        value={form.subtitles.mode}
        onChange={(e) => set({ subtitles: { mode: e.target.value, fileName: e.target.value === "upload" ? form.subtitles.fileName : null } })}
        options={SUBTITLE_OPTIONS}
        error={form.attachErrors?.subtitles ?? (form.subtitles.mode === "upload" && !form.subtitles.fileName ? errors.subtitles : undefined)}
      />
      {form.subtitles.mode === "auto" && (
        <Alert tone="info">Automatic subtitles need the speech-to-text service, which is not configured yet. In this demo, sample subtitles are shown instead. Nothing is sent to an external service.</Alert>
      )}
      {form.subtitles.mode === "upload" && (
        <div>
          <label htmlFor="subtitle-file" className="mb-1 block text-body-md font-medium text-ink">
            Subtitle file (.vtt)
          </label>
          <input id="subtitle-file" type="file" accept=".vtt,text/vtt" onChange={onFile("subtitles")} className="block w-full text-body-md" />
          {form.subtitles.fileName && <p className="mt-1 text-caption-md text-muted">Selected: {form.subtitles.fileName}</p>}
        </div>
      )}
      <div>
        <label htmlFor="notes-file" className="mb-1 block text-body-md font-medium text-ink">
          Study notes (PDF, TXT or Markdown)
        </label>
        <input id="notes-file" type="file" accept=".pdf,.txt,.md" onChange={onFile("notes")} className="block w-full text-body-md" />
        {form.attachErrors?.notes && <p className="mt-1 text-caption-md text-danger-fg">{form.attachErrors.notes}</p>}
        {form.notes?.fileName && (
          <p className="mt-1 text-caption-md text-muted">
            Selected: {form.notes.fileName}{" "}
            <button type="button" className="text-primary hover:underline" onClick={() => set({ notes: null })}>
              Remove
            </button>
          </p>
        )}
      </div>
    </fieldset>
  );
}

/** Subtitles with real storage: one WebVTT file per language, shown to learners as the Tutor uploaded it (M7-FE-4, M7-FE-1). */
function LiveSubtitles({ form, errors, set }) {
  const languages = api.subtitles.listLanguages();
  const tracks = form.subtitles.tracks ?? [];
  const [busy, setBusy] = useState(null);
  const [problem, setProblem] = useState(null);
  const update = (next) => set({ subtitles: { mode: next.length ? "upload" : "none", fileName: null, tracks: next } });
  const upload = async (language, file) => {
    if (!file) return;
    const invalid = validateAttachment("subtitles", file);
    if (invalid) return setProblem(invalid);
    setProblem(null);
    setBusy({ code: language, label: "Uploading…" });
    try {
      const saved = await api.uploads.uploadSubtitle(file, language);
      update([...tracks.filter((t) => t.language !== language), { language, uploadId: saved.uploadId, name: saved.name }]);
    } catch (error) {
      setProblem(error.message);
    } finally {
      setBusy(null);
    }
  };
  // Machine translation from an uploaded track (M7-FE-3): English when there is one, otherwise the first track.
  const source = tracks.find((t) => t.language === "en") ?? tracks[0];
  const sourceLabel = source ? (languages.find((l) => l.code === source.language)?.label ?? source.language) : null;
  const canTranslate = Boolean(source && api.uploads.translateSubtitle);
  const translate = async (language) => {
    setProblem(null);
    setBusy({ code: language, label: "Translating… this can take up to a minute" });
    try {
      const saved = await api.uploads.translateSubtitle(source.uploadId, language);
      update([...tracks.filter((t) => t.language !== language), { language, uploadId: saved.uploadId, name: saved.name, machineTranslated: true }]);
    } catch (error) {
      setProblem(error.message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <fieldset className="flex flex-col gap-3 rounded-card border border-line p-4">
      <legend className="px-1 text-body-md font-semibold text-ink">Subtitles (optional)</legend>
      <AutoSubtitles videoUploadId={form.file?.uploadId} onDone={(track) => update([...tracks.filter((t) => t.language !== track.language), track])} />
      <p className="text-caption-md text-muted">Or upload a WebVTT (.vtt) file for each language you can provide. Learners can switch between the languages you add. Once one language is there, the others can be translated automatically by AI, keeping your timings; check them before you submit.</p>
      {languages.map((l) => {
        const track = tracks.find((t) => t.language === l.code);
        return (
          <div key={l.code} className="flex flex-wrap items-center justify-between gap-2 text-body-md">
            <span className="font-medium text-ink">{l.label}</span>
            {track ? (
              <span className="flex items-center gap-2 text-muted">
                {track.name}
                {track.machineTranslated && <Badge tone="info">AI translated</Badge>}
                {track.autoGenerated && <Badge tone="info">Auto-generated</Badge>}
                <Button variant="ghost" size="sm" aria-label={`Remove the ${l.label} subtitles`} onClick={() => update(tracks.filter((t) => t.language !== l.code))}>
                  Remove
                </Button>
              </span>
            ) : busy?.code === l.code ? (
              <span className="text-muted" role="status">
                {busy.label}
              </span>
            ) : (
              <span className="flex flex-wrap items-center gap-2">
                {canTranslate && (
                  <Button variant="secondary" size="sm" disabled={Boolean(busy)} onClick={() => translate(l.code)}>
                    Translate from {sourceLabel}
                  </Button>
                )}
                <input type="file" accept=".vtt,text/vtt" disabled={Boolean(busy)} aria-label={`Subtitle file for ${l.label}`} onChange={(e) => upload(l.code, e.target.files?.[0])} className="max-w-64 text-caption-md" />
              </span>
            )}
          </div>
        );
      })}
      {(problem || errors.subtitles) && (
        <p className="text-caption-md font-medium text-danger-fg" role="alert">
          {problem ?? errors.subtitles}
        </p>
      )}
    </fieldset>
  );
}

/** Study notes with real storage (M4-FE-5): one PDF, TXT or Markdown file that learners download from the video page. */
function LiveNotes({ form, set }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const upload = async (file) => {
    if (!file) return;
    const invalid = validateAttachment("notes", file);
    if (invalid) return setProblem(invalid);
    setProblem(null);
    setBusy(true);
    try {
      const saved = await api.uploads.uploadNotes(file);
      set({ notes: { uploadId: saved.uploadId, fileName: saved.name } });
    } catch (error) {
      setProblem(error.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <fieldset className="flex flex-col gap-2 rounded-card border border-line p-4">
      <legend className="px-1 text-body-md font-semibold text-ink">Study notes (optional)</legend>
      <p className="text-caption-md text-muted">Attach notes learners can download under the video: a PDF, TXT or Markdown file up to 5 MB.</p>
      {form.notes?.uploadId ? (
        <p className="flex flex-wrap items-center gap-2 text-body-md text-ink">
          {form.notes.fileName}
          <Button variant="ghost" size="sm" onClick={() => set({ notes: null })} aria-label="Remove the study notes">
            Remove
          </Button>
        </p>
      ) : busy ? (
        <p className="text-body-md text-muted" role="status">
          Uploading…
        </p>
      ) : (
        <input type="file" accept=".pdf,.txt,.md" aria-label="Study notes file" onChange={(e) => upload(e.target.files?.[0])} className="max-w-80 text-caption-md" />
      )}
      {problem && (
        <p className="text-caption-md font-medium text-danger-fg" role="alert">
          {problem}
        </p>
      )}
    </fieldset>
  );
}

const autoJobs = new Map(); // video upload id -> running job id, so the wizard picks the job up again after changing steps
const LISTEN_POLL_MS = 3000;
const WAKE_POLL_MS = 8000;
const WAKE_LIMIT_MS = 3 * 60_000;

/** Subtitles generated from the video's speech by the language service (M7-FE-4, D10). */
function AutoSubtitles({ videoUploadId, onDone }) {
  const auto = api.uploads.autoSubtitles;
  const languages = api.subtitles.listLanguages();
  const [available, setAvailable] = useState(null);
  const [spoken, setSpoken] = useState("auto");
  const [job, setJob] = useState(null);
  const [problem, setProblem] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const started = useRef(0);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });

  // The service sleeps when idle on free hosting: while it is configured but not answering, keep asking (that also wakes it)
  // for up to three minutes before saying it is unavailable.
  const [service, setService] = useState({ configured: true, waking: false, gaveUp: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    const startedAt = Date.now();
    let timer;
    const check = async () => {
      let status = { available: false, configured: false };
      try {
        status = auto?.status ? await auto.status() : { available: auto ? await auto.available() : false, configured: Boolean(auto) };
      } catch {
        status = { available: false, configured: true };
      }
      if (!live) return;
      setAvailable(status.available);
      const waiting = status.configured && !status.available && Date.now() - startedAt < WAKE_LIMIT_MS;
      setService({ configured: status.configured, waking: waiting, gaveUp: status.configured && !status.available && !waiting });
      if (waiting) timer = setTimeout(check, WAKE_POLL_MS);
    };
    check();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [auto, attempt]);

  // Follow a running job until it finishes; resume one started before switching steps.
  const jobId = job?.jobId ?? (videoUploadId ? autoJobs.get(videoUploadId) : null);
  const running = Boolean(jobId) && (!job || job.status === "queued" || job.status === "running");
  useEffect(() => {
    if (!running || !auto) return undefined;
    if (!started.current) started.current = Date.now();
    let live = true;
    const tick = async () => {
      try {
        const next = await auto.job(jobId);
        if (!live) return;
        setJob(next);
        if (next.status === "done" && next.upload) {
          autoJobs.delete(videoUploadId);
          doneRef.current({ language: next.upload.language, uploadId: next.upload.uploadId, name: next.upload.name, autoGenerated: true });
        } else if (next.status === "failed") {
          autoJobs.delete(videoUploadId);
          setProblem(next.error);
        }
      } catch (error) {
        if (live) setProblem(error.message);
      }
    };
    const poll = setInterval(tick, LISTEN_POLL_MS);
    const clock = setInterval(() => setElapsed(Math.round((Date.now() - started.current) / 1000)), 1000);
    tick();
    return () => {
      live = false;
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [running, jobId, auto, videoUploadId]);

  if (available === null) return null;
  if (!available) {
    if (service.waking) {
      return (
        <p className="rounded-control bg-primary-soft px-3 py-2 text-caption-md text-ink" role="status">
          Starting the automatic subtitle service… This can take up to a minute. You can upload subtitle files meanwhile.
        </p>
      );
    }
    if (service.gaveUp) {
      return (
        <p className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-neutral-bg px-3 py-2 text-caption-md text-muted">
          Automatic subtitles are not responding right now. Upload subtitle files below, or try again in a moment.
          <Button variant="secondary" size="sm" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </Button>
        </p>
      );
    }
    return <p className="rounded-control bg-neutral-bg px-3 py-2 text-caption-md text-muted">Automatic subtitles from the audio are not switched on for this site. Upload a subtitle file for each language below.</p>;
  }
  if (!videoUploadId) return <p className="rounded-control bg-neutral-bg px-3 py-2 text-caption-md text-muted">Upload the video first to generate subtitles from its audio.</p>;

  const generate = async () => {
    setProblem(null);
    started.current = Date.now();
    setElapsed(0);
    try {
      const next = await auto.start(videoUploadId, spoken);
      setJob(next);
      if (next.status === "done" && next.upload) doneRef.current({ language: next.upload.language, uploadId: next.upload.uploadId, name: next.upload.name, autoGenerated: true });
      else autoJobs.set(videoUploadId, next.jobId);
    } catch (error) {
      setProblem(error.message);
    }
  };
  const label = (code) => languages.find((l) => l.code === code)?.label ?? code;

  return (
    <div className="rounded-card border border-primary/30 bg-primary-soft/40 p-3">
      <p className="flex items-center gap-2 text-body-md font-semibold text-ink">
        <AudioLines className="size-4 text-primary" aria-hidden="true" /> Generate subtitles from the audio
      </p>
      <p className="mt-0.5 text-caption-md text-muted">Speech recognition writes timed subtitles from what is said in your video. It runs on Tutorial.com&apos;s own language service; read them through before you submit.</p>
      {running ? (
        <p className="mt-2 flex items-center gap-2 text-body-md text-ink" role="status">
          <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden="true" />
          {job?.status === "running" ? "Listening to the audio and writing subtitles…" : "Waiting to start…"} {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
          <span className="text-caption-md text-muted">About a minute per 5–10 minutes of video. You can keep filling in the form.</span>
        </p>
      ) : (
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-caption-md text-muted">
            Spoken language
            <select value={spoken} onChange={(e) => setSpoken(e.target.value)} className="h-9 rounded-control border border-line bg-surface px-2 text-body-md text-ink">
              <option value="auto">Detect automatically</option>
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          <Button size="sm" onClick={generate}>
            Generate subtitles
          </Button>
        </div>
      )}
      {job?.status === "done" && job.upload && !running && (
        <p className="mt-2 text-caption-md text-success-fg" role="status">
          Done: {job.cues} subtitle lines in {label(job.upload.language)}{job.reused ? " (made earlier for this video)" : ""}. They are added below.
        </p>
      )}
      {problem && (
        <p className="mt-2 text-caption-md font-medium text-danger-fg" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}

function ReviewStep({ form, original, categories, errors }) {
  const price = parsePriceToMinor(form.priceText);
  const changes = original ? changesBetween(original, { ...form, priceMinor: price ?? 0 }) : null;
  const rows = [
    ["Title", form.title],
    ["Description", form.description],
    ["Language", categories.find((c) => c.id === form.categoryId)?.name],
    ...(form.type === "Video"
      ? [
          ["Video file", form.file ? `${form.file.name}${api.uploads.mock ? " (mock upload)" : ""}` : null],
          ["Subtitles", form.subtitles.tracks?.length ? form.subtitles.tracks.map((t) => api.subtitles.listLanguages().find((l) => l.code === t.language)?.label ?? t.language).join(", ") : { none: "None", auto: "Generated automatically (demo: sample subtitles)", upload: form.subtitles.fileName ?? null }[form.subtitles.mode]],
          ["Study notes", form.notes?.fileName ?? "None"],
        ]
      : [
          ["Level", form.level],
          ["Price", price === null ? null : price === 0 ? "Free" : formatPrice(price)],
          ["Curriculum", validateCurriculum(form.sections) ? null : form.sections.map((s) => `${s.title.trim()} (${s.lessons.length})`).join(", ")],
        ]),
  ];
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-headline-sm">Review and submit</h2>
      {Object.keys(errors).length > 0 && <Alert tone="danger">Some details are missing or invalid. Go back to fix: {Object.values(errors).join(" ")}</Alert>}
      <dl className="grid gap-3">
        {rows.map(([term, detail]) => (
          <div key={term}>
            <dt className="text-caption-md text-muted">{term}</dt>
            <dd className={detail ? "text-body-md text-ink" : "text-body-md text-danger-fg"}>{detail || "Missing"}</dd>
          </div>
        ))}
      </dl>
      {changes && (
        <section aria-label="Your changes" className="flex flex-col gap-2">
          <h3 className="text-body-lg font-semibold text-ink">What you changed</h3>
          <ChangeSummary changes={changes} />
          {isMinorEdit(changes) && <Alert tone="info">Minor edit: only the title, description or thumbnail changed, so it goes straight to an administrator without a Content Checker.</Alert>}
        </section>
      )}
      <p className="text-caption-md text-muted">{changes ? "Reviewers see exactly what you changed. You can withdraw the changes from Content while they are in review." : "After you submit, an administrator forwards the content to a Content Checker. You can't edit it while it's under review."}</p>
    </div>
  );
}
