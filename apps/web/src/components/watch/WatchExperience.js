"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Captions, MessageSquareText, Pause, Play, RotateCcw, SendHorizontal, ThumbsDown, ThumbsUp } from "lucide-react";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Alert, Card } from "@/components/ui/display";

const SPEEDS = [1, 2, 4, 8];
const ASK_LIMIT = 500;

/**
 * Watch experience (C01–C04): player with subtitles and language menu, a transcript
 * for choosing phrases, and the AskTutor panel. With the real API the video streams from
 * the platform's storage and subtitles are the files the Tutor uploaded; in mock mode a
 * clearly labelled demo player is used instead.
 */
export function WatchExperience(props) {
  return api.uploads.mock ? <DemoWatch {...props} /> : <LiveWatch {...props} />;
}

/** Demo playback (mock mode only): a timer stands in for a video, with fictional sample subtitles. */
function DemoWatch({ userId, lesson, courseId, children }) {
  const languages = api.subtitles.listLanguages();
  const stored = useStoredValue(api.preferences.languageKey(userId), "en");
  const language = stored === "off" || languages.some((l) => l.code === stored) ? stored : "en";
  const track = useMemo(() => (language === "off" ? null : api.subtitles.getTrack(language, lesson.durationSec)), [language, lesson.durationSec]);
  const cues = useMemo(() => api.subtitles.getTrack("en", lesson.durationSec).cues, [lesson.durationSec]);

  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [phrase, setPhrase] = useState(null);
  const [panelOpen, setPanelOpen] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setTime((t) => {
        const next = t + 0.25 * speed;
        if (next >= lesson.durationSec) {
          setPlaying(false);
          return lesson.durationSec;
        }
        return next;
      });
    }, 250);
    return () => clearInterval(timer);
  }, [playing, speed, lesson.durationSec]);

  const activeIndex = Math.min(cues.length - 1, Math.floor((time / lesson.durationSec) * cues.length));
  const ended = time >= lesson.durationSec;
  const activeCue = track?.cues[activeIndex];

  const askAbout = (text) => {
    setPhrase(text);
    setPanelOpen(true);
    setPlaying(false);
  };

  return (
    <section aria-label="Lesson video">
      <div className="overflow-hidden rounded-card bg-ink text-white">
        <div className="relative flex aspect-video flex-col items-center justify-center gap-2 px-6 text-center">
          <p className="rounded-full bg-white/10 px-3 py-1 text-caption-md text-white/80">Demo playback: no video file is connected yet (TBD-04)</p>
          <p className="text-headline-sm">{lesson.title}</p>
          {activeCue && (
            <p dir={track.language.dir} lang={language} data-testid="subtitle" className="absolute inset-x-4 bottom-4 mx-auto max-w-2xl rounded-control bg-black/70 px-3 py-2 text-body-lg">
              {activeCue.text}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 bg-black/40 px-4 py-3">
          <button
            type="button"
            onClick={() => (ended ? (setTime(0), setPlaying(true)) : setPlaying((p) => !p))}
            className="flex size-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            aria-label={ended ? "Replay" : playing ? "Pause" : "Play"}
          >
            {ended ? <RotateCcw className="size-4" aria-hidden="true" /> : playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
          </button>
          <input
            type="range"
            min={0}
            max={lesson.durationSec}
            step={1}
            value={Math.floor(time)}
            onChange={(e) => setTime(Number(e.target.value))}
            aria-label="Seek"
            aria-valuetext={`${formatDuration(time)} of ${formatDuration(lesson.durationSec)}`}
            className="min-w-32 flex-1 accent-primary"
          />
          <span className="text-caption-md tabular-nums">
            {formatDuration(time)} / {formatDuration(lesson.durationSec)}
          </span>
          <label className="flex items-center gap-1.5 text-caption-md">
            <span className="sr-only sm:not-sr-only">Speed</span>
            <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="rounded-control bg-white/15 px-1.5 py-1 text-white">
              {SPEEDS.map((s) => (
                <option key={s} value={s} className="text-ink">
                  {s}x
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-caption-md">
            <Captions className="size-4" aria-hidden="true" />
            <span className="sr-only">Subtitles</span>
            <select
              value={language}
              onChange={(e) => api.preferences.setLanguage(userId, e.target.value)}
              className="max-w-40 rounded-control bg-white/15 px-1.5 py-1 text-white"
            >
              <option value="off" className="text-ink">
                Subtitles off
              </option>
              {languages.map((l) => (
                <option key={l.code} value={l.code} className="text-ink">
                  {l.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <p className="mt-2 text-caption-md text-muted">Sample subtitles in five languages show how switching works. Real subtitles come from the language service later (M7). Your choice is remembered.</p>

      {children}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Transcript cues={track?.cues ?? cues} dir={track?.language.dir ?? "ltr"} lang={track ? language : "en"} activeIndex={activeIndex} onSeek={setTime} onAsk={askAbout} />
        <AskTutorPanel userId={userId} lesson={lesson} courseId={courseId} phrase={phrase} onClearPhrase={() => setPhrase(null)} open={panelOpen} onToggle={() => setPanelOpen((o) => !o)} />
      </div>
    </section>
  );
}

/** The real player: streams the uploaded video, with the Tutor's subtitle files as native text tracks (M4-FE-1, M7-FE-1/5). */
function LiveWatch({ userId, lesson, courseId, children }) {
  const languages = api.subtitles.listLanguages();
  const tracks = lesson.subtitleTracks ?? [];
  // An AI-translated track says so, so learners know it was not written by the Tutor (M7-FE-3).
  const offered = languages.filter((l) => tracks.some((t) => t.language === l.code)).map((l) => (tracks.find((t) => t.language === l.code)?.machineTranslated ? { ...l, label: `${l.label} (AI translated)` } : l));
  const stored = useStoredValue(api.preferences.languageKey(userId), "en");
  const language = stored === "off" ? "off" : offered.some((l) => l.code === stored) ? stored : ((offered.find((l) => l.code === "en") ?? offered[0])?.code ?? "off");
  const videoRef = useRef(null);
  const [loaded, setLoaded] = useState({}); // language -> { url, cues } or { error }
  const [time, setTime] = useState(0);
  const [failed, setFailed] = useState(false);
  const [phrase, setPhrase] = useState(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const trackKey = tracks.map((t) => `${t.language}:${t.uploadId}`).join(",");

  useEffect(() => {
    let cancelled = false;
    const urls = [];
    Promise.all(
      trackKey
        ? trackKey.split(",").map(async (pair) => {
            const [code, uploadId] = pair.split(":");
            try {
              const { text, cues } = await api.uploads.readSubtitle(uploadId);
              const url = URL.createObjectURL(new Blob([text], { type: "text/vtt" }));
              urls.push(url);
              return [code, { url, cues }];
            } catch {
              return [code, { error: true }];
            }
          })
        : [],
    ).then((entries) => !cancelled && setLoaded(Object.fromEntries(entries)));
    return () => {
      cancelled = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [trackKey]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    for (const t of video.textTracks) t.mode = t.language === language ? "showing" : "disabled";
  }, [language, loaded]);

  const cues = loaded[language]?.cues ?? [];
  const activeIndex = cues.findIndex((c) => time >= c.start && time < c.end);
  const dir = languages.find((l) => l.code === language)?.dir ?? "ltr";
  const askAbout = (text) => {
    setPhrase(text);
    setPanelOpen(true);
    videoRef.current?.pause();
  };

  return (
    <section aria-label="Lesson video">
      <div className="overflow-hidden rounded-card bg-ink text-white">
        {lesson.videoId ? (
          <video
            ref={videoRef}
            src={api.uploads.mediaUrl(lesson.videoId)}
            controls
            playsInline
            preload="metadata"
            aria-label={lesson.title}
            className="aspect-video w-full bg-black"
            onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
            onError={() => setFailed(true)}
          >
            {offered.map((l) => loaded[l.code]?.url && <track key={l.code} kind="subtitles" srcLang={l.code} label={l.label} src={loaded[l.code].url} />)}
          </video>
        ) : (
          <div className="flex aspect-video items-center justify-center px-6 text-center text-body-md text-white/80">The Tutor has not uploaded a video for this lesson yet.</div>
        )}
        {failed && (
          <p role="alert" className="bg-danger-bg px-4 py-2 text-body-md text-danger-fg">
            This video could not be loaded. Check that you are signed in and, for a course lesson, enrolled.
          </p>
        )}
        {offered.length > 0 && (
          <div className="flex items-center gap-2 bg-black/40 px-4 py-2">
            <label className="flex items-center gap-1.5 text-caption-md">
              <Captions className="size-4" aria-hidden="true" />
              <span className="sr-only">Subtitles</span>
              <select value={language} onChange={(e) => api.preferences.setLanguage(userId, e.target.value)} className="max-w-48 rounded-control bg-white/15 px-1.5 py-1 text-white">
                <option value="off" className="text-ink">
                  Subtitles off
                </option>
                {offered.map((l) => (
                  <option key={l.code} value={l.code} className="text-ink">
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>
      <p className="mt-2 text-caption-md text-muted">
        {offered.length > 0 ? "Subtitles come from the Tutor; languages marked AI translated were translated automatically and reviewed with the lesson. Your choice is remembered." : "The Tutor has not uploaded subtitles for this video."}
      </p>

      {children}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {cues.length > 0 ? (
          <Transcript cues={cues} dir={dir} lang={language} activeIndex={activeIndex} onSeek={(t) => videoRef.current && (videoRef.current.currentTime = t)} onAsk={askAbout} />
        ) : (
          <Card className="p-4">
            <h2 className="text-headline-sm">Transcript</h2>
            <p className="mt-1 text-body-md text-muted">{offered.length > 0 && language !== "off" ? "Loading the transcript…" : "A transcript appears here when the Tutor has uploaded subtitles and they are switched on."}</p>
          </Card>
        )}
        <AskTutorPanel userId={userId} lesson={lesson} courseId={courseId} phrase={phrase} onClearPhrase={() => setPhrase(null)} open={panelOpen} onToggle={() => setPanelOpen((o) => !o)} getTime={() => videoRef.current?.currentTime} />
      </div>
    </section>
  );
}

function Transcript({ cues, dir, lang, activeIndex, onSeek, onAsk }) {
  const [selection, setSelection] = useState("");
  const ref = useRef(null);
  const readSelection = () => {
    const sel = window.getSelection();
    const text = sel?.toString().trim() ?? "";
    setSelection(text && ref.current?.contains(sel.anchorNode) ? text.slice(0, 200) : "");
  };
  return (
    <Card className="p-4">
      <h2 className="text-headline-sm">Transcript</h2>
      <p className="mt-0.5 mb-3 text-caption-md text-muted">Select a phrase, or use “Ask” on a line, to ask AskTutor about it.</p>
      <ol ref={ref} onMouseUp={readSelection} onKeyUp={readSelection} dir={dir} lang={lang} className="max-h-64 space-y-1 overflow-y-auto">
        {cues.map((cue, i) => (
          <li key={cue.id} aria-current={i === activeIndex ? "true" : undefined} className={cn("flex items-start justify-between gap-2 rounded-control px-2 py-1.5 text-body-md", i === activeIndex && "bg-primary-soft")}>
            <button type="button" onClick={() => onSeek(cue.start)} className="text-start hover:underline" aria-label={`Jump to ${formatDuration(cue.start)}`}>
              <span className={cn("me-2 text-caption-md tabular-nums", i === activeIndex ? "text-body" : "text-muted")} dir="ltr">
                {formatDuration(cue.start)}
              </span>
              {cue.text}
            </button>
            <Button size="sm" variant="ghost" className="shrink-0" onClick={() => onAsk(cue.text)} aria-label={`Ask AskTutor about: ${cue.text}`}>
              Ask
            </Button>
          </li>
        ))}
      </ol>
      {selection && (
        <Button size="sm" variant="ai" className="mt-3" onClick={() => onAsk(selection)}>
          <MessageSquareText className="size-4" aria-hidden="true" /> Ask about “{selection.length > 40 ? `${selection.slice(0, 40)}…` : selection}”
        </Button>
      )}
    </Card>
  );
}

function AskTutorPanel({ userId, lesson, courseId, phrase, onClearPhrase, open, onToggle, getTime }) {
  const history = useStoredValue(api.askTutor.chatKey(userId, lesson.id), []);
  const [question, setQuestion] = useState("");
  const languages = api.subtitles.listLanguages();
  const [replyLanguage, setReplyLanguage] = useState("en");
  const resources = api.askTutor.recommend(courseId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [available, setAvailable] = useState(api.askTutor.mock ? true : null);

  // With the real API: is an AI service configured, and the student's earlier conversation about this lesson.
  useEffect(() => {
    if (api.askTutor.mock || !open) return;
    let live = true;
    api.askTutor.status().then((s) => live && setAvailable(s.available));
    api.askTutor.load(userId, lesson.id).catch(() => {});
    return () => {
      live = false;
    };
  }, [open, userId, lesson.id]);

  const send = async (event) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.askTutor.ask(userId, lesson, { question, phrase, language: replyLanguage, courseId, time: getTime?.() });
      setQuestion("");
      onClearPhrase();
    } catch (e) {
      setError(e.message || "AskTutor could not answer right now. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const rate = async (id, rating) => {
    try {
      await api.askTutor.rate(userId, lesson.id, id, rating);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <Card id="asktutor" className="p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-headline-sm">
          <MessageSquareText className="size-5 text-primary" aria-hidden="true" /> AskTutor
        </h2>
        <Button size="sm" variant="secondary" onClick={onToggle} aria-expanded={open} aria-controls="asktutor-body">
          {open ? "Hide" : history.length ? `Show chat (${history.length / 2})` : "Open"}
        </Button>
      </div>
      {open && (
        <div id="asktutor-body" className="mt-3">
          {api.askTutor.mock && (
            <Alert tone="warning" className="mb-3">
              Mock assistant: replies are samples. No AI service is connected in this demo.
            </Alert>
          )}
          {available === false && (
            <Alert tone="warning" className="mb-3">
              AskTutor is not set up on this server yet: no AI service key is configured, so questions can&apos;t be answered.
            </Alert>
          )}
          {!api.askTutor.mock && available && <p className="mb-2 text-caption-md text-muted">Answers are written by an AI model using this lesson&apos;s details and subtitles. Check important points against the lesson.</p>}
          <ul className="max-h-64 space-y-3 overflow-y-auto" aria-live="polite" aria-label="Conversation">
            {history.length === 0 && <li className="text-body-md text-muted">Ask a question about this lesson, or pick a phrase from the transcript.</li>}
            {history.map((m) => (
              <li key={m.id} className={cn("rounded-control px-3 py-2 text-body-md", m.role === "user" ? "bg-primary-soft" : "border border-line")}>
                <p className="text-caption-md font-semibold text-muted">{m.role === "user" ? "You" : "AskTutor"}</p>
                {m.phrase && <p className="text-caption-md text-muted">About: “{m.phrase}”</p>}
                <p>{m.text}</p>
                {m.role === "assistant" && (
                  <div className="mt-1.5 flex items-center gap-1" role="group" aria-label="Rate this response">
                    <Button size="sm" variant={m.rating === "helpful" ? "primary" : "ghost"} aria-pressed={m.rating === "helpful"} onClick={() => rate(m.id, "helpful")}>
                      <ThumbsUp className="size-4" aria-hidden="true" /> Helpful
                    </Button>
                    <Button size="sm" variant={m.rating === "not-helpful" ? "primary" : "ghost"} aria-pressed={m.rating === "not-helpful"} onClick={() => rate(m.id, "not-helpful")}>
                      <ThumbsDown className="size-4" aria-hidden="true" /> Not helpful
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {resources.length > 0 && (
            <div className="mt-3" aria-label="Recommended resources" role="region">
              <p className="text-caption-md font-semibold text-muted">Recommended resources</p>
              <ul className="mt-1 space-y-1">
                {resources.map((c) => (
                  <li key={c.id}>
                    <a href={`/courses/${c.id}`} className="text-body-md font-medium text-primary hover:underline">
                      {c.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <form onSubmit={send} className="mt-3 flex flex-col gap-2">
            {phrase && (
              <p className="flex items-center justify-between gap-2 rounded-control bg-neutral-bg px-3 py-1.5 text-caption-md">
                <span>About: “{phrase}”</span>
                <button type="button" onClick={onClearPhrase} className="font-medium text-primary hover:underline">
                  Clear
                </button>
              </p>
            )}
            {error && <Alert tone="danger">{error}</Alert>}
            <label htmlFor="asktutor-question" className="sr-only">
              Your question
            </label>
            <textarea
              id="asktutor-question"
              rows={2}
              maxLength={ASK_LIMIT}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={phrase ? "What would you like to know about this phrase?" : "Ask about this lesson…"}
              className="w-full rounded-control border border-line bg-surface px-3 py-2 text-body-md focus:border-primary focus:ring-2 focus:ring-primary/30 focus:outline-none"
            />
            <label className="flex items-center gap-2 text-caption-md text-muted">
              Reply in
              <select value={replyLanguage} onChange={(e) => setReplyLanguage(e.target.value)} className="rounded-control border border-line bg-surface px-2 py-1 text-ink">
                {languages.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center justify-between">
              <span className="text-caption-md text-muted">
                {question.length}/{ASK_LIMIT}
              </span>
              <Button type="submit" variant="ai" size="sm" loading={busy} disabled={available === false}>
                <SendHorizontal className="size-4" aria-hidden="true" /> Ask
              </Button>
            </div>
          </form>
        </div>
      )}
    </Card>
  );
}
