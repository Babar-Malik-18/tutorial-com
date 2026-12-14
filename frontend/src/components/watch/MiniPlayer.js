"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Maximize2, Pause, Play, X } from "lucide-react";
import { isWatchPath, miniPlayer, useMiniPlayer } from "@/lib/miniPlayer";
import { formatDuration } from "@/lib/format";
import { useDemoClock } from "@/components/watch/SmartPlayer";

const resumeKey = (id) => `tutorial-com:resume:${id}`;
const button = "inline-flex size-9 items-center justify-center rounded-full text-white hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none";

/**
 * Keeps the lesson playing in a corner while the learner browses (M4-FE-9). It steps aside on watch pages; "Expand" goes
 * back to the lesson, which resumes where the mini player stopped.
 */
export function MiniPlayer() {
  const item = useMiniPlayer();
  const pathname = usePathname();
  const onWatchPage = isWatchPath(pathname);

  // Opening a watch page ends the mini player (it may have been handed over on the way there). Keyed on the path, so
  // choosing "Mini player" on a watch page does not close it before the learner has left.
  useEffect(() => {
    if (onWatchPage) miniPlayer.close();
  }, [pathname, onWatchPage]);

  if (!item || onWatchPage) return null;
  return <MiniCard key={item.openedAt} item={item} />;
}

function MiniCard({ item }) {
  const videoRef = useRef(null);
  const demo = useDemoClock(item.durationHint || 600, item.time ?? 0, !item.src);
  const [state, setState] = useState({ playing: true, time: item.time ?? 0, duration: item.durationHint ?? 0 });
  const playing = item.src ? state.playing : demo.playing;
  const time = item.src ? state.time : demo.time;
  const duration = item.src ? state.duration : item.durationHint || 600;

  const toggle = () => {
    if (!item.src) return playing ? demo.pause() : demo.play();
    const v = videoRef.current;
    if (v) (v.paused ? v.play().catch(() => {}) : v.pause());
  };
  const remember = () => {
    const v = videoRef.current;
    if (!v || !item.mediaId) return;
    try {
      window.localStorage.setItem(resumeKey(item.mediaId), String(Math.floor(v.currentTime)));
    } catch {
      // resuming is a convenience only
    }
  };
  const sync = () => {
    const v = videoRef.current;
    if (v) setState({ playing: !v.paused && !v.ended, time: v.currentTime, duration: Number.isFinite(v.duration) ? v.duration : 0 });
  };
  const pct = duration ? Math.min(100, (time / duration) * 100) : 0;

  return (
    <aside aria-label="Mini player" className="fixed right-3 bottom-3 z-50 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-card bg-ink text-white shadow-overlay">
      <div className="relative">
        {item.src ? (
          <video
            ref={videoRef}
            src={item.src}
            poster={item.poster || undefined}
            autoPlay
            playsInline
            aria-label={item.title}
            className="aspect-video w-full bg-black"
            onLoadedMetadata={(e) => {
              if (item.time) e.currentTarget.currentTime = item.time;
              sync();
            }}
            onTimeUpdate={() => {
              sync();
              remember();
            }}
            onPlay={sync}
            onPause={sync}
            onEnded={sync}
          />
        ) : (
          <div className="flex aspect-video w-full items-center justify-center bg-gradient-to-br from-ink to-navy px-4 text-center text-body-md font-semibold">{item.title}</div>
        )}
        <span className="absolute inset-x-0 bottom-0 h-1 bg-white/20" aria-hidden="true">
          <span className="block h-full bg-primary" style={{ width: `${pct}%` }} />
        </span>
      </div>
      <div className="flex items-center gap-1 px-2 py-1.5">
        <button type="button" onClick={toggle} className={button} aria-label={playing ? "Pause" : "Play"}>
          {playing ? <Pause className="size-5" aria-hidden="true" /> : <Play className="size-5" aria-hidden="true" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-caption-md font-semibold">{item.title}</p>
          <p className="text-caption-sm text-white/70 tabular-nums">
            {formatDuration(time)} / {formatDuration(duration)}
          </p>
        </div>
        <Link href={item.href} onClick={remember} className={button} aria-label="Expand: back to the lesson" title="Expand">
          <Maximize2 className="size-4" aria-hidden="true" />
        </Link>
        <button type="button" onClick={() => miniPlayer.close()} className={button} aria-label="Close the mini player" title="Close">
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
