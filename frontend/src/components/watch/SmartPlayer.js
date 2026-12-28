"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  Captions,
  Check,
  ChevronLeft,
  ChevronRight,
  Gauge,
  Keyboard,
  Languages,
  Repeat,
  SlidersHorizontal,
  Type,
  Minimize2,
  SkipForward,
  LoaderCircle,
  Maximize,
  MessageSquareText,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RectangleHorizontal,
  RotateCcw,
  RotateCw,
  Settings,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { usePlayerPrefs } from "@/lib/hooks";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/cn";
import { subtitleWords, trimPhrase } from "@/lib/subtitleWords";
import { chapterAt } from "@/lib/chapters";
import { miniPlayer } from "@/lib/miniPlayer";

export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const CAPTION_SIZES = {
  s: "text-body-md sm:text-body-lg",
  m: "text-body-lg sm:text-headline-sm",
  l: "text-headline-sm sm:text-headline-md",
};
const HIDE_AFTER_MS = 2600;
const RESUME_MIN_SEC = 10;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const findCue = (cues, t) => cues?.find((c) => t >= c.start && t < c.end) ?? null;
const noopSubscribe = () => () => {};
// Keyboard shortcuts only mean something with a mouse and keyboard; phones and tablets don't get the menu entry.
const pointerQuery = "(hover: hover) and (pointer: fine)";
const subscribePointer = (cb) => {
  const mq = window.matchMedia?.(pointerQuery);
  mq?.addEventListener?.("change", cb);
  return () => mq?.removeEventListener?.("change", cb);
};
const speedLabel = (s) => (s === 1 ? "Normal" : `${s}x`);
const resumeKey = (id) => `tutorial-com:resume:${id}`;
const AUTOPLAY_SEC = 8;
/** Every shortcut, for the help panel (press ?). `when` hides ones this video can't use. */
const SHORTCUTS = [
  ["K / Space", "Play or pause"],
  ["J / L", "Back or forward 10 seconds"],
  ["← / →", "Back or forward 5 seconds"],
  ["0 – 9", "Jump to 0% – 90% of the video"],
  ["M", "Mute or unmute", "sound"],
  ["C", "Subtitles on or off", "captions"],
  ["F", "Full screen"],
  ["T", "Theatre mode", "theater"],
  ["I", "Mini player: keep watching while you browse"],
  ["Shift + N", "Next lesson", "next"],
  ["?", "Show or hide these shortcuts"],
  ["Esc", "Close a menu or this panel"],
];

/** Stands in for a video in demo mode: a clock that plays, pauses, seeks and changes speed like a real video. */
export function useDemoClock(duration, startAt = 0, autoPlay = false) {
  const [time, setTime] = useState(startAt);
  const [playing, setPlaying] = useState(autoPlay);
  const [rate, setRate] = useState(1);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setTime((t) => {
        const next = t + 0.25 * rate;
        if (next >= duration) {
          setPlaying(false);
          return duration;
        }
        return next;
      });
    }, 250);
    return () => clearInterval(timer);
  }, [playing, rate, duration]);
  return {
    time,
    playing,
    rate,
    play: () => {
      setTime((t) => (t >= duration ? 0 : t));
      setPlaying(true);
    },
    pause: () => setPlaying(false),
    seek: (t) => setTime(clamp(t, 0, duration)),
    setRate,
  };
}

/**
 * The lesson video player (M4-FE-1) with smart subtitles (M7-FE-1/5, M6-FE-4):
 * - custom controls: play, ±10 s, volume, seek with buffered range and hover time, speed, picture-in-picture, theatre, full screen;
 * - keyboard shortcuts while the player has focus (K or Space, J/L, arrows, M, F, C, T);
 * - subtitles drawn over the video, in a chosen size, optionally with a second language underneath;
 * - click words in a subtitle to pick a phrase and ask AskTutor about it, or ask about the whole line;
 * - the real player resumes where the learner stopped last time.
 * Without `src` it runs as the demo player (mock mode), which is labeled as such.
 */
const FAILURE_MESSAGES = {
  404: "This video file is no longer available. The Tutor needs to upload it again.",
  401: "Your sign-in has expired. Sign in again to watch this video.",
  403: "Enroll in this course to watch this lesson.",
  default: "This video could not be played. Check your connection and try again.",
};

/** The browser does not say why a video failed, so ask the server for the first byte and explain its answer. */
async function explainFailure(src) {
  try {
    const res = await fetch(src, { credentials: "include", headers: { Range: "bytes=0-0" } });
    return FAILURE_MESSAGES[res.status] ?? FAILURE_MESSAGES.default;
  } catch {
    return FAILURE_MESSAGES.default;
  }
}

export function SmartPlayer({ title, src, poster, mediaId, durationHint = 600, languages, language, onLanguage, cuesFor, onAsk, onTime, onWatched, controllerRef, theater, onTheater, emptyMessage, chapters = [], upNext = null }) {
  const router = useRouter();
  const [prefs, setPrefs] = usePlayerPrefs();
  const demoMode = !src && !emptyMessage;
  const demo = useDemoClock(durationHint);
  const wrapRef = useRef(null);
  const videoRef = useRef(null);
  const hideTimer = useRef(null);
  const lastLanguage = useRef(language !== "off" ? language : languages[0]?.code);
  const [video, setVideo] = useState({ time: 0, duration: 0, playing: false, ended: false, buffered: 0, waiting: false });
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [quality, setQuality] = useState(null); // the picture height the browser is playing, e.g. 720
  const [nativeFull, setFullscreen] = useState(false);
  // Full screen drawn with CSS where the browser can't make a custom player full screen (iPhone Safari).
  const [fakeFull, setFakeFull] = useState(false);
  const fullscreen = nativeFull || fakeFull;
  const [skipHint, setSkipHint] = useState(null); // -1 or 1 after a double tap on a side
  const touch = useRef({ last: 0, timer: null, fromTouch: false });
  const [hover, setHover] = useState(null); // { x, time } over the seek bar
  const [pick, setPick] = useState(null); // { cueId, from, to } words chosen in the subtitle
  const [resumed, setResumed] = useState(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [autoLeft, setAutoLeft] = useState(null); // seconds before the next lesson starts
  const [autoCancelled, setAutoCancelled] = useState(false);

  const duration = demoMode ? durationHint : video.duration;
  const time = demoMode ? demo.time : video.time;
  const playing = demoMode ? demo.playing : video.playing;
  const ended = demoMode ? demo.time >= durationHint : video.ended;
  const rate = demoMode ? demo.rate : prefs.rate;
  const chapter = chapterAt(chapters, time);

  // Autoplay (M4-FE-11): when the lesson ends, the next one starts after a short countdown the learner can cancel.
  const autoNext = Boolean(ended && upNext && prefs.autoplay && !autoCancelled && !failed);
  const playNext = () => upNext && router.push(upNext.href);
  useEffect(() => {
    if (!autoNext) return;
    const started = Date.now();
    const timer = setInterval(() => {
      const left = AUTOPLAY_SEC - Math.floor((Date.now() - started) / 1000);
      if (left > 0) return setAutoLeft(left);
      clearInterval(timer);
      router.push(upNext.href);
    }, 250);
    return () => clearInterval(timer);
  }, [autoNext]); // eslint-disable-line react-hooks/exhaustive-deps

  // The mini player (M4-FE-9): leaving the page while the lesson plays hands it to a small player that keeps going.
  const latest = useRef(null);
  useEffect(() => {
    latest.current = { title, src: demoMode ? null : src, poster, mediaId, time, durationHint: duration || durationHint, playing, ended, stopDemo: demo.pause };
  });
  const pageHref = useRef(null);
  useEffect(() => {
    pageHref.current = `${window.location.pathname}${window.location.search}`;
    // Coming back to a page the router kept hidden: pick up where the mini player (or the last visit) got to.
    const video = videoRef.current;
    const saved = mediaId ? Number(window.localStorage.getItem(resumeKey(mediaId)) || 0) : 0;
    if (video?.readyState >= 1 && saved > video.currentTime + 2 && saved < video.duration - RESUME_MIN_SEC) video.currentTime = saved;
    return () => {
      const now = latest.current;
      if (now?.playing && !now.ended && pageHref.current) miniPlayer.open({ ...now, href: pageHref.current });
      // Next keeps a page we leave alive but hidden (cacheComponents), so the <video> would go on playing out of
      // sight with its sound still on. Stop it, and remember the place so coming back resumes there.
      if (video) {
        if (mediaId && video.currentTime > RESUME_MIN_SEC && !video.ended) {
          try {
            window.localStorage.setItem(resumeKey(mediaId), String(Math.floor(video.currentTime)));
          } catch {
            // Storage blocked: resuming is a convenience only.
          }
        }
        video.pause();
      }
      now?.stopDemo?.();
    };
  }, [mediaId]);
  const openMini = () => {
    miniPlayer.open({ ...latest.current, href: pageHref.current ?? window.location.pathname });
    pause();
    latest.current = { ...latest.current, playing: false }; // already handed over
    router.push("/");
  };

  // "?" opens the shortcuts from anywhere on the watch page, not only when the player has focus.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "?" || e.target.closest?.("input, select, textarea, [contenteditable]")) return;
      if (wrapRef.current?.contains(e.target)) return; // the player's own handler takes it
      e.preventDefault();
      setHelpOpen((o) => !o);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (language !== "off") lastLanguage.current = language;
  }, [language]);

  // Keep the element in step with the saved volume and speed.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = prefs.volume;
    v.muted = prefs.muted;
    v.defaultPlaybackRate = prefs.rate;
    v.playbackRate = prefs.rate;
  }, [prefs.volume, prefs.muted, prefs.rate, src]);

  useEffect(() => {
    onTime?.(time);
  }, [time]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onChange = () => {
      const el = document.fullscreenElement ?? document.webkitFullscreenElement;
      setFullscreen(Boolean(el) && el === wrapRef.current);
      if (!el) {
        try {
          screen.orientation?.unlock?.();
        } catch {
          // Not lockable here.
        }
      }
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
    };
  }, []);
  // The CSS full screen covers the page, so the page behind it must not scroll.
  useEffect(() => {
    if (!fakeFull) return undefined;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, [fakeFull]);
  useEffect(() => {
    if (skipHint === null) return undefined;
    const timer = setTimeout(() => setSkipHint(null), 650);
    return () => clearTimeout(timer);
  }, [skipHint]);
  useEffect(() => () => clearTimeout(touch.current.timer), []);

  useEffect(() => () => clearTimeout(hideTimer.current), []);

  const sync = () => {
    const v = videoRef.current;
    if (!v) return;
    const buffered = v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0;
    setVideo((s) => ({ ...s, time: v.currentTime, duration: Number.isFinite(v.duration) ? v.duration : 0, playing: !v.paused && !v.ended, ended: v.ended, buffered }));
  };

  const play = () => {
    setPick(null);
    if (demoMode) return demo.play();
    videoRef.current?.play().catch(() => {});
  };
  const pause = () => (demoMode ? demo.pause() : videoRef.current?.pause());
  const toggle = () => (playing ? pause() : play());
  const seek = (t) => {
    if (demoMode) return demo.seek(t);
    const v = videoRef.current;
    if (v) v.currentTime = clamp(t, 0, v.duration || t);
  };
  const setRate = (r) => (demoMode ? demo.setRate(r) : setPrefs({ rate: r }));
  const toggleMute = () => setPrefs({ muted: !prefs.muted });
  /**
   * Full screen on every device: the Fullscreen API where it exists (turning phones to landscape, as YouTube does), and
   * a CSS full screen where it doesn't (iPhone Safari only lets a bare <video> go full screen, which would hide our
   * subtitles and AskTutor controls).
   */
  const toggleFullscreen = async () => {
    if (fakeFull) return setFakeFull(false);
    const doc = document;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) return (doc.exitFullscreen ?? doc.webkitExitFullscreen)?.call(doc);
    const el = wrapRef.current;
    const request = el?.requestFullscreen ?? el?.webkitRequestFullscreen;
    try {
      if (!request) throw new Error("Full screen is not supported here.");
      await request.call(el);
      if (window.matchMedia?.("(pointer: coarse)").matches) await screen.orientation?.lock?.("landscape").catch(() => {});
    } catch {
      setFakeFull(true);
    }
  };
  const togglePip = async () => {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await videoRef.current?.requestPictureInPicture();
    } catch {
      // Not supported here; the button is hidden where the browser lacks it.
    }
  };
  const toggleCaptions = () => onLanguage(language === "off" ? (lastLanguage.current ?? "off") : "off");

  useEffect(() => {
    if (controllerRef) controllerRef.current = { seek, pause, getTime: () => (demoMode ? demo.time : videoRef.current?.currentTime) };
  });

  const poke = () => {
    setActive(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setActive(false), HIDE_AFTER_MS);
  };
  const showControls = !playing || active || menuOpen;

  /** Touch: a tap shows the controls (or plays/pauses when they are showing); a double tap on a side skips 10 seconds. */
  const onSurfacePointerUp = (event) => {
    if (event.pointerType === "mouse") return;
    const t = touch.current;
    t.fromTouch = true;
    const box = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - box.left;
    const side = x < box.width / 3 ? -1 : x > (box.width * 2) / 3 ? 1 : 0;
    const now = Date.now();
    clearTimeout(t.timer);
    if (side && now - t.last < 300) {
      t.last = 0;
      seek(time + side * 10);
      setSkipHint(side);
      poke();
      return;
    }
    t.last = now;
    const controlsShown = showControls;
    t.timer = setTimeout(() => (controlsShown ? toggle() : poke()), side ? 300 : 0);
  };
  const onSurfaceClick = () => {
    if (touch.current.fromTouch) {
      touch.current.fromTouch = false; // handled by the touch handler
      return;
    }
    toggle();
  };

  const onKeyDown = (event) => {
    if (event.target.closest("input, select, textarea") || event.ctrlKey || event.metaKey || event.altKey) return;
    const onButton = event.target.closest("button");
    const key = event.key.toLowerCase();
    if (/^[0-9]$/.test(key) && duration) {
      event.preventDefault();
      seek((duration * Number(key)) / 10);
      return poke();
    }
    if (event.key === "N" && event.shiftKey && upNext) {
      event.preventDefault();
      return playNext();
    }
    const actions = {
      k: toggle,
      " ": onButton ? null : toggle,
      j: () => seek(time - 10),
      l: () => seek(time + 10),
      arrowleft: () => seek(time - 5),
      arrowright: () => seek(time + 5),
      m: demoMode ? null : toggleMute,
      f: toggleFullscreen,
      c: languages.length ? toggleCaptions : null,
      t: onTheater ? () => onTheater(!theater) : null,
      i: fullscreen ? null : openMini,
      "?": () => setHelpOpen((o) => !o),
      escape: helpOpen ? () => setHelpOpen(false) : menuOpen ? () => setMenuOpen(false) : fakeFull ? () => setFakeFull(false) : null,
    };
    const action = actions[key];
    if (!action) return;
    event.preventDefault();
    action();
    poke();
  };

  // Resume where the learner stopped (real videos only), and remember the position as they watch.
  const onLoadedMetadata = () => {
    sync();
    const v = videoRef.current;
    if (v?.videoHeight) setQuality(v.videoHeight);
    if (!v || !mediaId) return;
    const saved = Number(window.localStorage.getItem(resumeKey(mediaId)) || 0);
    if (saved > RESUME_MIN_SEC && saved < v.duration - RESUME_MIN_SEC) {
      v.currentTime = saved;
      setResumed(saved);
    }
  };
  const lastSaved = useRef(0);
  // Watch time (M9-FE-2): seconds actually played, not the furthest point reached, so skipping ahead does not count.
  const played = useRef({ last: null, seconds: 0, reported: 0 });
  const trackWatched = (v, ended = false) => {
    if (!onWatched || !(v.duration > 0)) return;
    const p = played.current;
    const step = p.last === null ? 0 : v.currentTime - p.last;
    if (step > 0 && step < 2) p.seconds += step; // a bigger jump is a seek
    p.last = v.currentTime;
    const fraction = Math.min(1, p.seconds / v.duration);
    if (fraction - p.reported >= 0.05 || (ended && fraction > p.reported)) {
      p.reported = fraction;
      onWatched(fraction);
    }
  };
  const onTimeUpdate = () => {
    sync();
    const v = videoRef.current;
    if (v) trackWatched(v);
    if (!v || !mediaId || Math.abs(v.currentTime - lastSaved.current) < 5) return;
    lastSaved.current = v.currentTime;
    try {
      window.localStorage.setItem(resumeKey(mediaId), String(Math.floor(v.currentTime)));
    } catch {
      // Storage full or blocked: resuming is a convenience only.
    }
  };
  const onEnded = () => {
    sync();
    if (videoRef.current) trackWatched(videoRef.current, true);
    if (mediaId) window.localStorage.removeItem(resumeKey(mediaId));
  };

  useEffect(() => {
    if (resumed === null) return;
    const timer = setTimeout(() => setResumed(null), 7000);
    return () => clearTimeout(timer);
  }, [resumed]);

  const primary = language !== "off" ? cuesFor(language) : null;
  const cue = findCue(primary, time);
  const secondCode = prefs.secondLanguage !== "off" && prefs.secondLanguage !== language && language !== "off" ? prefs.secondLanguage : null;
  const secondCue = secondCode ? findCue(cuesFor(secondCode), time) : null;
  const dirOf = (code) => languages.find((l) => l.code === code)?.dir ?? "ltr";
  const { words, gap } = subtitleWords(cue?.text ?? "", language);
  const picked = pick && cue && pick.cueId === cue.id ? trimPhrase(words.slice(pick.from, pick.to + 1).join(gap)) : "";

  const chooseWord = (i) => {
    pause();
    setPick((p) => {
      if (!p || p.cueId !== cue.id) return { cueId: cue.id, from: i, to: i };
      if (p.from === i && p.to === i) return null; // a second click on the only chosen word clears it
      return { cueId: cue.id, from: Math.min(p.from, i), to: Math.max(p.to, i) };
    });
  };
  const ask = (text) => {
    setPick(null);
    pause();
    onAsk(text, cue?.start);
  };

  const pct = duration ? (time / duration) * 100 : 0;
  const bufferedPct = demoMode ? 100 : duration ? (video.buffered / duration) * 100 : 0;
  const volumePct = prefs.muted ? 0 : prefs.volume * 100;
  const pipSupported = useSyncExternalStore(noopSubscribe, () => Boolean(document.pictureInPictureEnabled), () => false) && !demoMode;
  const finePointer = useSyncExternalStore(subscribePointer, () => window.matchMedia?.(pointerQuery).matches ?? true, () => true);
  const iconButton = "inline-flex size-9 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none";
  const barSelect = "h-8 rounded-control border border-white/20 bg-white/10 px-2 text-caption-md text-white hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none";

  if (emptyMessage) {
    return <div className="flex aspect-video items-center justify-center rounded-card bg-ink px-6 text-center text-body-md text-white/80">{emptyMessage}</div>;
  }

  return (
    <div
      ref={wrapRef}
      role="region"
      aria-label={`Video player: ${title}. Press K to play or pause, J or L to skip 10 seconds, F for full screen, C for captions, question mark for all shortcuts.`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseMove={poke}
      onFocus={poke}
      onMouseLeave={() => playing && setActive(false)}
      className={cn(
        "group/player relative overflow-hidden bg-black text-white select-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none",
        fullscreen ? "flex w-full items-center" : "rounded-card",
        nativeFull && "h-viewport",
        fakeFull && "fixed inset-0 z-[100] h-[calc(100dvh/var(--app-zoom))]",
        !showControls && "cursor-none",
      )}
    >
      {demoMode ? (
        <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-ink to-navy px-6 text-center">
          <p className="rounded-full bg-white/10 px-3 py-1 text-caption-md text-white/80">Sample lesson: video files are not included in this demo</p>
          <p className="text-headline-sm">{title}</p>
        </div>
      ) : (
        <video
          ref={videoRef}
          src={src}
          poster={poster || undefined}
          playsInline
          loop={prefs.loop}
          preload="metadata"
          aria-label={title}
          className={cn("aspect-video w-full bg-black", fullscreen && "h-full")}
          onLoadedMetadata={onLoadedMetadata}
          onTimeUpdate={onTimeUpdate}
          onDurationChange={sync}
          onPlay={sync}
          onPause={sync}
          onEnded={onEnded}
          onProgress={sync}
          onSeeked={sync}
          onWaiting={() => setVideo((s) => ({ ...s, waiting: true }))}
          onPlaying={() => setVideo((s) => ({ ...s, waiting: false, playing: true }))}
          onCanPlay={() => setVideo((s) => ({ ...s, waiting: false }))}
          onError={() => explainFailure(src).then(setFailed)}
        />
      )}

      {/* Click the picture to play or pause; double-click for full screen. Keyboard users have the buttons below. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 touch-manipulation"
        onPointerUp={onSurfacePointerUp}
        onClick={onSurfaceClick}
        onDoubleClick={() => !touch.current.fromTouch && toggleFullscreen()}
      />
      {skipHint !== null && (
        <span aria-hidden="true" className={cn("pointer-events-none absolute top-1/2 flex -translate-y-1/2 items-center rounded-full bg-black/55 px-4 py-2 text-body-md font-semibold", skipHint < 0 ? "left-[12%]" : "right-[12%]")}>
          {skipHint < 0 ? "« 10 seconds" : "10 seconds »"}
        </span>
      )}

      {!playing && !ended && !failed && (
        <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 flex size-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 backdrop-blur-sm">
          <Play className="size-7 translate-x-0.5" />
        </span>
      )}
      {video.waiting && playing && <LoaderCircle aria-label="Loading" className="pointer-events-none absolute top-1/2 left-1/2 size-12 -translate-x-1/2 -translate-y-1/2 animate-spin text-white/90" />}
      {ended && !failed && !autoNext && (
        <div className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-wrap items-center justify-center gap-2">
          <button type="button" onClick={play} className="flex items-center gap-2 rounded-full bg-black/65 px-5 py-3 text-body-md font-semibold hover:bg-black/80">
            <RotateCcw className="size-5" aria-hidden="true" /> Watch again
          </button>
          {upNext && (
            <button type="button" onClick={playNext} className="flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-body-md font-semibold hover:bg-primary-hover">
              <SkipForward className="size-5" aria-hidden="true" /> Next lesson
            </button>
          )}
        </div>
      )}
      {autoNext && (
        <div role="status" className="absolute inset-0 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm text-center">
            <p className="text-caption-md text-white/75">Up next in {autoLeft ?? AUTOPLAY_SEC}</p>
            <p className="mt-1 line-clamp-2 text-headline-sm">{upNext.title}</p>
            <div className="mt-4 flex justify-center gap-2">
              <button type="button" onClick={() => setAutoCancelled(true)} className="rounded-full bg-white/15 px-4 py-2 text-body-md font-semibold hover:bg-white/25">
                Cancel
              </button>
              <button type="button" onClick={playNext} className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-body-md font-semibold text-ink hover:bg-white/90">
                <SkipForward className="size-4" aria-hidden="true" /> Play now
              </button>
            </div>
          </div>
        </div>
      )}
      {helpOpen && <ShortcutsPanel onClose={() => setHelpOpen(false)} hide={{ sound: demoMode, captions: !languages.length, theater: !onTheater, next: !upNext }} />}
      {failed && (
        <p role="alert" className="absolute inset-x-4 top-1/2 mx-auto max-w-md -translate-y-1/2 rounded-control bg-danger-bg px-4 py-3 text-center text-body-md text-danger-fg">
          {typeof failed === "string" ? failed : FAILURE_MESSAGES.default}
        </p>
      )}
      {resumed !== null && (
        <div className="absolute top-3 left-3 flex items-center gap-2 rounded-control bg-black/70 px-3 py-1.5 text-caption-md">
          Resumed at {formatDuration(resumed)}
          <button
            type="button"
            onClick={() => {
              seek(0);
              setResumed(null);
            }}
            className="font-semibold text-sky-300 hover:underline"
          >
            Start over
          </button>
        </div>
      )}

      {/* Top of the player, like YouTube: the autoplay switch (when there is a next lesson). */}
      {upNext && !ended && (
        <div className={cn("absolute top-2 right-2 z-10 transition-opacity duration-200", showControls ? "opacity-100" : "pointer-events-none opacity-0")}>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.autoplay}
            aria-label={`Autoplay next lesson is ${prefs.autoplay ? "on" : "off"}`}
            title={`Autoplay is ${prefs.autoplay ? "on" : "off"}`}
            onClick={() => setPrefs({ autoplay: !prefs.autoplay })}
            className="flex items-center gap-2 rounded-full bg-black/55 py-1 ps-3 pe-1 text-caption-md font-semibold backdrop-blur-sm hover:bg-black/70 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          >
            <span className="max-sm:sr-only">Autoplay</span>
            <span aria-hidden="true" className={cn("relative h-5 w-9 rounded-full transition-colors", prefs.autoplay ? "bg-white" : "bg-white/30")}>
              <span className={cn("absolute top-0.5 flex size-4 items-center justify-center rounded-full transition-all", prefs.autoplay ? "left-[1.1rem] bg-ink text-white" : "left-0.5 bg-white text-ink")}>
                {prefs.autoplay ? <Play className="size-2.5 translate-x-px" /> : <Pause className="size-2.5" />}
              </span>
            </span>
          </button>
        </div>
      )}

      {/* Smart subtitles: drawn over the video so they work in full screen, with words that can be picked for AskTutor. */}
      {cue && (
        <div className={cn("pointer-events-none absolute inset-x-3 flex flex-col items-center gap-1 transition-[bottom] duration-200", showControls ? "bottom-24" : "bottom-6")}>
          {picked && (
            <button type="button" onClick={() => ask(picked)} className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-ai-gradient px-3 py-1.5 text-caption-md font-semibold shadow-overlay">
              <MessageSquareText className="size-4" aria-hidden="true" /> Ask AskTutor about “{picked.length > 48 ? `${picked.slice(0, 48)}…` : picked}”
            </button>
          )}
          <div className="pointer-events-auto group/cue flex max-w-3xl items-end gap-1.5">
            <p data-testid="subtitle" dir={dirOf(language)} lang={language} className={cn("rounded-control bg-black/75 px-3 py-1.5 text-center leading-snug", fullscreen ? CAPTION_SIZES.l : CAPTION_SIZES[prefs.captionSize])}>
              {words.map((w, i) => {
                const chosen = pick && pick.cueId === cue.id && i >= pick.from && i <= pick.to;
                return (
                  <span key={`${cue.id}-${i}`}>
                    <button
                      type="button"
                      onClick={() => chooseWord(i)}
                      aria-pressed={Boolean(chosen)}
                      title="Pick this word for AskTutor"
                      className={cn("rounded-sm px-0.5 hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none", chosen && "bg-primary text-white hover:bg-primary")}
                    >
                      {w}
                    </button>
                    {gap}
                  </span>
                );
              })}
            </p>
            <button
              type="button"
              onClick={() => ask(cue.text)}
              aria-label="Ask AskTutor about this subtitle"
              title="Ask AskTutor about this line"
              className="mb-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-black/75 opacity-0 group-hover/cue:opacity-100 hover:bg-primary focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              <MessageSquareText className="size-4" aria-hidden="true" />
            </button>
          </div>
          {secondCue && (
            <p dir={dirOf(secondCode)} lang={secondCode} className="rounded-control bg-black/60 px-3 py-1 text-center text-body-md text-white/90">
              {secondCue.text}
            </p>
          )}
        </div>
      )}

      {/* Controls */}
      <div
        className={cn(
          "absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-3 pt-10 pb-2 transition-opacity duration-200",
          showControls ? "opacity-100" : "opacity-0",
        )}
      >
        <div className="relative">
          {hover && (
            <span className="pointer-events-none absolute -top-8 max-w-56 -translate-x-1/2 truncate rounded-sm bg-black/85 px-1.5 py-0.5 text-caption-md tabular-nums" style={{ left: `${clamp(hover.pct, 8, 92)}%` }}>
              {chapters.length > 0 && chapterAt(chapters, hover.time) ? `${chapterAt(chapters, hover.time).title} · ` : ""}
              {formatDuration(hover.time)}
            </span>
          )}
          {/* Chapter marks (M3-FE-12): a gap in the bar where each chapter starts. */}
          {duration > 0 &&
            chapters
              .filter((c) => c.at > 0 && c.at < duration)
              .map((c) => <span key={c.at} aria-hidden="true" data-testid="chapter-mark" className="pointer-events-none absolute top-1/2 h-2 w-[3px] -translate-x-1/2 -translate-y-1/2 bg-black/80" style={{ left: `${(c.at / duration) * 100}%` }} />)}
          <input
            type="range"
            min={0}
            max={demoMode ? Math.max(1, Math.floor(duration)) : duration || 1}
            step={demoMode ? 1 : "any"}
            value={demoMode ? Math.floor(time) : time}
            onChange={(e) => seek(Number(e.target.value))}
            onMouseMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const x = clamp(e.clientX - box.left, 0, box.width);
              setHover({ pct: box.width ? (x / box.width) * 100 : 0, time: (x / box.width) * duration });
            }}
            onMouseLeave={() => setHover(null)}
            aria-label="Seek"
            aria-valuetext={`${formatDuration(time)} of ${formatDuration(duration)}`}
            className="player-range block w-full"
            style={{ background: `linear-gradient(to right, #3b82f6 0 ${pct}%, rgb(255 255 255 / 0.45) ${pct}% ${Math.max(pct, bufferedPct)}%, rgb(255 255 255 / 0.2) ${Math.max(pct, bufferedPct)}% 100%)` }}
          />
        </div>

        {/* One row that always fits: on phones the speed moves into the settings menu and the subtitle menu narrows, so the
            full screen button is never pushed off the edge. */}
        <div className="mt-1.5 flex min-w-0 items-center gap-0.5 sm:gap-1.5">
          <button type="button" onClick={ended ? play : toggle} className={iconButton} aria-label={ended ? "Replay" : playing ? "Pause" : "Play"}>
            {ended ? <RotateCcw className="size-5" aria-hidden="true" /> : playing ? <Pause className="size-5" aria-hidden="true" /> : <Play className="size-5" aria-hidden="true" />}
          </button>
          <button type="button" onClick={() => seek(time - 10)} className={cn(iconButton, "max-sm:hidden")} aria-label="Back 10 seconds" title="Back 10 seconds (J)">
            <RotateCcw className="size-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => seek(time + 10)} className={cn(iconButton, "max-sm:hidden")} aria-label="Forward 10 seconds" title="Forward 10 seconds (L)">
            <RotateCw className="size-4" aria-hidden="true" />
          </button>
          {!demoMode && (
            <div className="group/vol hidden items-center sm:flex">
              <button type="button" onClick={toggleMute} className={iconButton} aria-label={prefs.muted || prefs.volume === 0 ? "Unmute" : "Mute"} title="Mute (M)">
                {prefs.muted || prefs.volume === 0 ? <VolumeX className="size-5" aria-hidden="true" /> : <Volume2 className="size-5" aria-hidden="true" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={prefs.muted ? 0 : prefs.volume}
                onChange={(e) => setPrefs({ volume: Number(e.target.value), muted: Number(e.target.value) === 0 })}
                aria-label="Volume"
                className="player-range w-0 opacity-0 transition-all duration-200 group-hover/vol:ms-1 group-hover/vol:w-20 group-hover/vol:opacity-100 focus-visible:ms-1 focus-visible:w-20 focus-visible:opacity-100"
                style={{ background: `linear-gradient(to right, #fff 0 ${volumePct}%, rgb(255 255 255 / 0.3) ${volumePct}% 100%)` }}
              />
            </div>
          )}
          <span className="ms-1 min-w-0 truncate text-caption-md whitespace-nowrap tabular-nums">
            {formatDuration(time)} / {formatDuration(duration)}
            {chapter && <span className="max-sm:hidden"> · {chapter.title}</span>}
          </span>

          <span className="min-w-0 flex-1" />

          {languages.length > 0 && (
            <button type="button" onClick={toggleCaptions} className={cn(iconButton, "sm:hidden")} aria-label="Captions" aria-pressed={language !== "off"}>
              <Captions className={cn("size-5", language !== "off" && "border-b-2 border-primary")} aria-hidden="true" />
            </button>
          )}
          {languages.length > 0 && (
            <label className="hidden shrink-0 items-center gap-1 sm:flex" title="Subtitles (C)">
              <Captions className="size-4 shrink-0" aria-hidden="true" />
              <span className="sr-only">Subtitles</span>
              <select value={language} onChange={(e) => onLanguage(e.target.value)} className={cn(barSelect, "max-w-44")}>
                <option value="off" className="text-ink">
                  Off
                </option>
                {languages.map((l) => (
                  <option key={l.code} value={l.code} className="text-ink">
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="relative">
            <button type="button" onClick={() => setMenuOpen((o) => !o)} className={iconButton} aria-label="Player settings" aria-expanded={menuOpen} aria-haspopup="true">
              <Settings className={cn("size-5 transition-transform", menuOpen && "rotate-45")} aria-hidden="true" />
            </button>
            {menuOpen && (
              <PlayerSettings
                onShortcuts={
                  finePointer
                    ? () => {
                        setMenuOpen(false);
                        setHelpOpen(true);
                      }
                    : null
                }
                rate={rate}
                onRate={setRate}
                prefs={prefs}
                setPrefs={setPrefs}
                languages={languages}
                language={language}
                onLanguage={onLanguage}
                quality={demoMode ? undefined : quality}
                canLoop={!demoMode}
                onClose={() => setMenuOpen(false)}
              />
            )}
          </div>
          {!fullscreen && (
            <button type="button" onClick={openMini} className={cn(iconButton, "max-sm:hidden")} aria-label="Mini player" title="Mini player (I)">
              <Minimize2 className="size-5" aria-hidden="true" />
            </button>
          )}
          {pipSupported && (
            <button type="button" onClick={togglePip} className={cn(iconButton, "max-sm:hidden")} aria-label="Picture in picture">
              <PictureInPicture2 className="size-5" aria-hidden="true" />
            </button>
          )}
          {onTheater && !fullscreen && (
            <button type="button" onClick={() => onTheater(!theater)} className={cn(iconButton, "max-xl:hidden")} aria-label={theater ? "Default view" : "Theatre mode"} aria-pressed={theater} title="Theatre mode (T)">
              <RectangleHorizontal className="size-5" aria-hidden="true" />
            </button>
          )}
          <button type="button" onClick={toggleFullscreen} className={iconButton} aria-label={fullscreen ? "Exit full screen" : "Full screen"} title="Full screen (F)">
            {fullscreen ? <Minimize className="size-5" aria-hidden="true" /> : <Maximize className="size-5" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </div>
  );
}

/** The keyboard shortcuts (M4-FE-9), opened with "?" or from the settings menu. Drawn inside the player so it works in full screen. */
function ShortcutsPanel({ onClose, hide }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 p-3" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape" || e.key === "?") {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }
        }}
        className="max-h-full w-full max-w-md overflow-y-auto rounded-card bg-ink/95 p-4 text-body-md shadow-overlay focus:outline-none"
      >
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-2 font-semibold">
            <Keyboard className="size-4" aria-hidden="true" /> Keyboard shortcuts
          </p>
          <button type="button" onClick={onClose} className="rounded-full p-1 hover:bg-white/15" aria-label="Close keyboard shortcuts">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-caption-md">
          {SHORTCUTS.filter(([, , when]) => !when || !hide[when]).map(([keys, what]) => (
            <div key={keys} className="contents">
              <dt>
                <kbd className="rounded-sm border border-white/25 bg-white/10 px-1.5 py-0.5 font-mono text-[0.75rem]">{keys}</kbd>
              </dt>
              <dd className="text-white/85">{what}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

/**
 * The settings menu, laid out like YouTube's: one row per setting showing its current value; a row opens its own page of
 * choices, with a back arrow. Keyboard shortcuts are offered only where there is a keyboard and mouse.
 */
function PlayerSettings({ rate, onRate, prefs, setPrefs, languages, language, onLanguage, quality, canLoop, onClose, onShortcuts }) {
  const ref = useRef(null);
  const [page, setPage] = useState("main");
  useEffect(() => {
    const onDown = (e) => ref.current && !ref.current.parentElement.contains(e.target) && onClose();
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [onClose]);
  const labelOf = (code) => (code === "off" ? "Off" : (languages.find((l) => l.code === code)?.label ?? code));
  const subtitlesOn = language !== "off";
  const sizes = { s: "Small", m: "Medium", l: "Large" };
  const qualityLabel = quality ? `Auto (${quality}p)` : "Auto";
  const pages = {
    subtitles: { title: "Subtitles/CC", options: [["off", "Off"], ...languages.map((l) => [l.code, l.label])], value: language, pick: onLanguage },
    second: { title: "Second subtitles", options: [["off", "None"], ...languages.filter((l) => l.code !== language).map((l) => [l.code, l.label])], value: prefs.secondLanguage, pick: (v) => setPrefs({ secondLanguage: v }) },
    size: { title: "Subtitle size", options: Object.entries(sizes), value: prefs.captionSize, pick: (v) => setPrefs({ captionSize: v }) },
    speed: { title: "Playback speed", options: SPEEDS.map((sp) => [sp, speedLabel(sp)]), value: rate, pick: onRate },
    quality: { title: "Quality", options: [["auto", qualityLabel]], value: "auto", pick: () => {}, note: "The video plays at the quality it was uploaded in, adjusted to your connection by your browser." },
  };
  const current = pages[page];
  const row = "flex w-full items-center gap-3 rounded-control px-3 py-2.5 text-left hover:bg-white/15 focus-visible:bg-white/15 focus-visible:outline-none";

  return (
    <div ref={ref} role="dialog" aria-label="Player settings" className="absolute right-0 bottom-11 z-10 w-[min(19rem,calc(100vw-2rem))] max-h-[min(70dvh,26rem)] overflow-y-auto rounded-card bg-ink/95 py-2 text-body-md shadow-overlay backdrop-blur">
      {current ? (
        <>
          <button type="button" onClick={() => setPage("main")} className={cn(row, "border-b border-white/15 font-semibold")} aria-label={`Back to settings from ${current.title}`}>
            <ChevronLeft className="size-4" aria-hidden="true" /> {current.title}
          </button>
          <div role="group" aria-label={current.title} className="mt-1">
            {current.options.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={current.value === value}
                onClick={() => {
                  current.pick(value);
                  setPage("main");
                }}
                className={row}
              >
                <Check className={cn("size-4 shrink-0", current.value === value ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          {current.note && <p className="px-3 pt-2 text-caption-sm text-white/60">{current.note}</p>}
        </>
      ) : (
        <>
          {languages.length > 0 && <SettingRow icon={Captions} label="Subtitles/CC" value={labelOf(language)} onClick={() => setPage("subtitles")} className={row} />}
          {languages.length > 1 && subtitlesOn && <SettingRow icon={Languages} label="Second subtitles" value={labelOf(prefs.secondLanguage === language ? "off" : prefs.secondLanguage).replace(/^Off$/, "None")} onClick={() => setPage("second")} className={row} />}
          {languages.length > 0 && <SettingRow icon={Type} label="Subtitle size" value={sizes[prefs.captionSize]} onClick={() => setPage("size")} className={row} />}
          <SettingRow icon={Gauge} label="Playback speed" value={speedLabel(rate)} onClick={() => setPage("speed")} className={row} />
          {quality !== undefined && <SettingRow icon={SlidersHorizontal} label="Quality" value={qualityLabel} onClick={() => setPage("quality")} className={row} />}
          {canLoop && (
            <button type="button" role="switch" aria-checked={Boolean(prefs.loop)} onClick={() => setPrefs({ loop: !prefs.loop })} className={row}>
              <Repeat className="size-5 shrink-0" aria-hidden="true" />
              <span className="flex-1">Loop video</span>
              <span aria-hidden="true" className={cn("relative h-4 w-8 rounded-full", prefs.loop ? "bg-primary" : "bg-white/30")}>
                <span className={cn("absolute top-0.5 size-3 rounded-full bg-white transition-all", prefs.loop ? "left-[1.1rem]" : "left-0.5")} />
              </span>
            </button>
          )}
          {onShortcuts && (
            <button type="button" onClick={onShortcuts} className={row}>
              <Keyboard className="size-5 shrink-0" aria-hidden="true" />
              <span className="flex-1">Keyboard shortcuts</span>
              <kbd className="rounded-sm border border-white/25 px-1.5 text-caption-sm text-white/70">?</kbd>
            </button>
          )}
        </>
      )}
    </div>
  );
}

function SettingRow({ icon: Icon, label, value, onClick, className }) {
  return (
    <button type="button" onClick={onClick} className={className}>
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      <span className="flex-1">{label}</span>
      <span className="max-w-[45%] truncate text-caption-md text-white/70">{value}</span>
      <ChevronRight className="size-4 shrink-0 text-white/70" aria-hidden="true" />
    </button>
  );
}
