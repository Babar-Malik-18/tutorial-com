"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MessageSquareText, Search, SendHorizontal, ThumbsDown, ThumbsUp } from "lucide-react";
import { api } from "@/lib/api";
import { usePlayerPrefs, useStoredValue } from "@/lib/hooks";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Alert, Card } from "@/components/ui/display";
import { Tabs } from "@/components/ui/interactive";
import { SmartPlayer } from "@/components/watch/SmartPlayer";

const ASK_LIMIT = 500;

/**
 * Watch experience (C01–C04, E01): the smart player, with a study panel beside it (on large screens) holding the
 * transcript, AskTutor and any page-specific tabs such as the course's lessons. With the real API the video streams
 * from the platform's storage and subtitles are the files the Tutor uploaded; in mock mode a clearly labelled demo
 * player is used instead.
 *
 * Props: `info` renders under the player (title, actions); `children` renders below that (engagement, navigation);
 * `sideTabs` are extra study-panel tabs [{ id, label, content }], shown first.
 */
export function WatchExperience(props) {
  return api.uploads.mock ? <DemoWatch {...props} /> : <LiveWatch {...props} />;
}

/** Demo playback (mock mode only): a clock stands in for a video, with fictional sample subtitles in five languages. */
function DemoWatch({ userId, lesson, ...rest }) {
  const languages = api.subtitles.listLanguages();
  const stored = useStoredValue(api.preferences.languageKey(userId), "en");
  const language = stored === "off" || languages.some((l) => l.code === stored) ? stored : "en";
  const tracks = useMemo(() => Object.fromEntries(languages.map((l) => [l.code, api.subtitles.getTrack(l.code, lesson.durationSec).cues])), [languages, lesson.durationSec]);
  return (
    <WatchLayout
      {...rest}
      userId={userId}
      lesson={lesson}
      offered={languages}
      language={language}
      cuesFor={(code) => tracks[code] ?? null}
      note="Sample subtitles in five languages show how switching works. Real subtitles come from the Tutor's files. Your choice is remembered."
    />
  );
}

/** The real player: streams the uploaded video, with the Tutor's subtitle files (M4-FE-1, M7-FE-1/5). */
function LiveWatch({ userId, lesson, ...rest }) {
  const languages = api.subtitles.listLanguages();
  const tracks = lesson.subtitleTracks ?? [];
  // An AI-translated track says so, so learners know it was not written by the Tutor (M7-FE-3).
  const offered = languages.filter((l) => tracks.some((t) => t.language === l.code)).map((l) => (tracks.find((t) => t.language === l.code)?.machineTranslated ? { ...l, label: `${l.label} (AI translated)` } : l));
  const stored = useStoredValue(api.preferences.languageKey(userId), "en");
  const language = stored === "off" ? "off" : offered.some((l) => l.code === stored) ? stored : ((offered.find((l) => l.code === "en") ?? offered[0])?.code ?? "off");
  const [loaded, setLoaded] = useState({}); // language -> cues, or null when the file could not be read
  const trackKey = tracks.map((t) => `${t.language}:${t.uploadId}`).join(",");

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      trackKey
        ? trackKey.split(",").map(async (pair) => {
            const [code, uploadId] = pair.split(":");
            try {
              return [code, (await api.uploads.readSubtitle(uploadId)).cues];
            } catch {
              return [code, null];
            }
          })
        : [],
    ).then((entries) => !cancelled && setLoaded(Object.fromEntries(entries)));
    return () => {
      cancelled = true;
    };
  }, [trackKey]);

  return (
    <WatchLayout
      {...rest}
      userId={userId}
      lesson={lesson}
      src={lesson.videoId ? api.uploads.mediaUrl(lesson.videoId) : null}
      emptyMessage={lesson.videoId ? null : "The Tutor has not uploaded a video for this lesson yet."}
      offered={offered}
      language={language}
      cuesFor={(code) => loaded[code] ?? null}
      loading={trackKey !== "" && Object.keys(loaded).length === 0}
      note={offered.length > 0 ? "Subtitles come from the Tutor; languages marked AI translated were translated automatically. Click words in a subtitle to ask AskTutor about them." : "The Tutor has not uploaded subtitles for this video."}
    />
  );
}

function WatchLayout({ userId, lesson, courseId, offered, language, cuesFor, src, emptyMessage, loading, note, info, children, sideTabs = [] }) {
  const [prefs, setPrefs] = usePlayerPrefs();
  const theater = prefs.theater;
  const controller = useRef(null);
  const [time, setTime] = useState(0);
  const [phrase, setPhrase] = useState(null);
  const transcriptLanguage = language !== "off" ? language : offered[0]?.code;
  const cues = (transcriptLanguage && cuesFor(transcriptLanguage)) || [];
  const [tab, setTab] = useState(sideTabs[0]?.id ?? (offered.length ? "transcript" : "asktutor"));
  const dir = offered.find((l) => l.code === transcriptLanguage)?.dir ?? "ltr";

  const askAbout = (text) => {
    setPhrase(text);
    setTab("asktutor");
    controller.current?.pause();
  };
  const setLanguage = (code) => api.preferences.setLanguage(userId, code);

  const tabs = [
    ...sideTabs,
    {
      id: "transcript",
      label: "Transcript",
      content:
        cues.length > 0 ? (
          <Transcript cues={cues} dir={dir} lang={transcriptLanguage} time={time} onSeek={(t) => controller.current?.seek(t)} onAsk={askAbout} />
        ) : (
          <p className="p-4 text-body-md text-muted">{loading ? "Loading the transcript…" : "No transcript: the Tutor has not uploaded subtitles for this lesson."}</p>
        ),
    },
    {
      id: "asktutor",
      label: "AskTutor",
      content: <AskTutorPanel userId={userId} lesson={lesson} courseId={courseId} phrase={phrase} onClearPhrase={() => setPhrase(null)} active={tab === "asktutor"} getTime={() => controller.current?.getTime()} />,
    },
  ];

  return (
    <section aria-label="Lesson video" className={cn("grid gap-x-6 gap-y-4 xl:grid-cols-[minmax(0,1fr)_380px] xl:grid-rows-[auto_auto_1fr] 2xl:grid-cols-[minmax(0,1fr)_420px]")}>
      <div className={cn("min-w-0", theater ? "xl:col-span-2" : "xl:col-start-1 xl:row-start-1")}>
        <SmartPlayer
          title={lesson.title}
          src={src}
          mediaId={lesson.videoId}
          emptyMessage={emptyMessage}
          durationHint={lesson.durationSec}
          languages={offered}
          language={language}
          onLanguage={setLanguage}
          cuesFor={cuesFor}
          onAsk={askAbout}
          onTime={setTime}
          controllerRef={controller}
          theater={theater}
          onTheater={(on) => setPrefs({ theater: on })}
        />
        <p className="mt-2 text-caption-md text-muted">{note}</p>
      </div>
      <div className="min-w-0 xl:col-start-1 xl:row-start-2">{info}</div>
      <div className={cn("min-w-0", theater ? "xl:col-start-2 xl:row-span-2 xl:row-start-2" : "xl:col-start-2 xl:row-span-3 xl:row-start-1")}>
        <StudyPanel tabs={tabs} tab={tab} onTab={setTab} />
      </div>
      <div className="min-w-0 xl:col-start-1 xl:row-start-3">{children}</div>
    </section>
  );
}

function StudyPanel({ tabs, tab, onTab }) {
  return (
    <Card className="flex h-[min(36rem,80vh)] flex-col overflow-hidden xl:sticky xl:top-[calc(var(--spacing-header)+1.5rem)] xl:h-[calc(100vh-var(--spacing-header)-3rem)]">
      <Tabs tabs={tabs} value={tab} onChange={onTab} label="Study panel" className="shrink-0 px-2" />
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={t.id !== tab} className="relative min-h-0 flex-1 flex-col data-[shown]:flex" data-shown={t.id === tab ? "" : undefined}>
          {t.content}
        </div>
      ))}
    </Card>
  );
}

/** Transcript (M7-FE-1, M6-FE-4): follows the video, searchable, click a line to jump to it, ask about a line or a selection. */
function Transcript({ cues, dir, lang, time, onSeek, onAsk }) {
  const [query, setQuery] = useState("");
  const [follow, setFollow] = useState(true);
  const [selection, setSelection] = useState("");
  const listRef = useRef(null);
  const activeIndex = cues.findIndex((c) => time >= c.start && time < c.end);
  const q = query.trim().toLowerCase();
  const shown = q ? cues.filter((c) => c.text.toLowerCase().includes(q)) : cues;

  // Keep the current line in view inside the panel only (never scroll the page while someone reads below the video).
  useEffect(() => {
    const list = listRef.current;
    if (!follow || q || activeIndex < 0 || !list) return;
    const item = list.querySelector('[aria-current="true"]');
    if (!item) return;
    const top = item.offsetTop - list.offsetTop;
    if (top < list.scrollTop || top + item.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTo({ top: top - list.clientHeight / 3, behavior: "smooth" });
  }, [activeIndex, follow, q]);

  const readSelection = () => {
    const sel = window.getSelection();
    const text = sel?.toString().trim() ?? "";
    setSelection(text && listRef.current?.contains(sel.anchorNode) ? text.slice(0, 200) : "");
  };

  return (
    <>
      <div className="flex shrink-0 items-center gap-2 border-b border-line p-3">
        <label className="relative flex-1">
          <span className="sr-only">Search transcript</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search transcript"
            className="h-9 w-full rounded-control border border-line bg-surface ps-8 pe-2 text-body-md focus:border-primary focus:ring-2 focus:ring-primary/30 focus:outline-none"
          />
        </label>
        <label className="flex items-center gap-1.5 text-caption-md text-muted">
          <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} className="accent-primary" />
          Follow
        </label>
      </div>
      <p className="shrink-0 px-3 pt-2 text-caption-md text-muted">Click a line to jump to it. Select words, or use “Ask”, to ask AskTutor.</p>
      {q && shown.length === 0 && <p className="px-3 py-4 text-body-md text-muted">No line contains “{query.trim()}”.</p>}
      <ol ref={listRef} onMouseUp={readSelection} onKeyUp={readSelection} dir={dir} lang={lang} className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2">
        {shown.map((cue) => {
          const current = cues[activeIndex]?.id === cue.id;
          return (
            <li key={cue.id} aria-current={current ? "true" : undefined} className={cn("group flex items-start justify-between gap-2 rounded-control px-2 py-1.5 text-body-md", current ? "bg-primary-soft text-ink" : "hover:bg-neutral-bg")}>
              <button type="button" onClick={() => onSeek(cue.start)} className="text-start" aria-label={`Jump to ${formatDuration(cue.start)}`}>
                <span className={cn("me-2 text-caption-md font-medium tabular-nums", current ? "text-primary" : "text-muted")} dir="ltr">
                  {formatDuration(cue.start)}
                </span>
                {cue.text}
              </button>
              <Button size="sm" variant="ghost" className="shrink-0 opacity-70 group-hover:opacity-100" onClick={() => onAsk(cue.text)} aria-label={`Ask AskTutor about: ${cue.text}`}>
                Ask
              </Button>
            </li>
          );
        })}
      </ol>
      {selection && (
        <div className="shrink-0 border-t border-line p-2">
          <Button size="sm" variant="ai" onClick={() => onAsk(selection)}>
            <MessageSquareText className="size-4" aria-hidden="true" /> Ask about “{selection.length > 40 ? `${selection.slice(0, 40)}…` : selection}”
          </Button>
        </div>
      )}
    </>
  );
}

/** AskTutor (M6-FE-1…9): questions about the lesson, optionally about a chosen phrase, answered in the chosen language. */
function AskTutorPanel({ userId, lesson, courseId, phrase, onClearPhrase, active, getTime }) {
  const history = useStoredValue(api.askTutor.chatKey(userId, lesson.id), []);
  const [question, setQuestion] = useState("");
  const languages = api.subtitles.listLanguages();
  const [replyLanguage, setReplyLanguage] = useState("en");
  const resources = api.askTutor.recommend(courseId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [available, setAvailable] = useState(api.askTutor.mock ? true : null);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  // With the real API: is an AI service configured, and the student's earlier conversation about this lesson.
  useEffect(() => {
    if (api.askTutor.mock || !active) return;
    let live = true;
    api.askTutor.status().then((s) => live && setAvailable(s.available));
    api.askTutor.load(userId, lesson.id).catch(() => {});
    return () => {
      live = false;
    };
  }, [active, userId, lesson.id]);

  // Newest message in view; focus the question box when a phrase is picked.
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [history.length, busy]);
  useEffect(() => {
    if (phrase && active) inputRef.current?.focus();
  }, [phrase, active]);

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
    <div id="asktutor" className="flex min-h-0 flex-1 flex-col">
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-3">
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
        <ul className="space-y-3" aria-live="polite" aria-label="Conversation">
          {history.length === 0 && (
            <li className="rounded-control bg-neutral-bg p-3 text-body-md text-muted">
              <p className="font-semibold text-ink">Ask about this lesson</p>
              <p className="mt-1">Type a question below, click words in the subtitles, or use “Ask” on a transcript line. AskTutor uses the moment you are watching as context.</p>
            </li>
          )}
          {history.map((m) => (
            <li key={m.id} className={cn("max-w-[92%] rounded-card px-3 py-2 text-body-md", m.role === "user" ? "ms-auto bg-primary-soft" : "border border-line bg-surface")}>
              <p className="text-caption-md font-semibold text-muted">{m.role === "user" ? "You" : "AskTutor"}</p>
              {m.phrase && <p className="text-caption-md text-muted">About: “{m.phrase}”</p>}
              <p className="whitespace-pre-line text-ink">{m.text}</p>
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
          {busy && <li className="w-fit rounded-card border border-line px-3 py-2 text-body-md text-muted">AskTutor is thinking…</li>}
        </ul>
        {resources.length > 0 && (
          <div className="mt-4" aria-label="Recommended resources" role="region">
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
      </div>
      <form onSubmit={send} className="flex shrink-0 flex-col gap-2 border-t border-line p-3">
        {phrase && (
          <p className="flex items-center justify-between gap-2 rounded-control bg-neutral-bg px-3 py-1.5 text-caption-md">
            <span className="truncate">About: “{phrase}”</span>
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
          ref={inputRef}
          id="asktutor-question"
          rows={2}
          maxLength={ASK_LIMIT}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !busy) {
              e.preventDefault();
              e.currentTarget.form.requestSubmit();
            }
          }}
          placeholder={phrase ? "What would you like to know about this phrase?" : "Ask about this lesson…"}
          className="w-full resize-none rounded-control border border-line bg-surface px-3 py-2 text-body-md focus:border-primary focus:ring-2 focus:ring-primary/30 focus:outline-none"
        />
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-1.5 text-caption-md text-muted">
            Reply in
            <select value={replyLanguage} onChange={(e) => setReplyLanguage(e.target.value)} className="rounded-control border border-line bg-surface px-2 py-1 text-ink">
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          <span className="ms-auto text-caption-md text-muted tabular-nums">
            {question.length}/{ASK_LIMIT}
          </span>
          <Button type="submit" variant="ai" size="sm" loading={busy} disabled={available === false}>
            <SendHorizontal className="size-4" aria-hidden="true" /> Ask
          </Button>
        </div>
      </form>
    </div>
  );
}
