import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { SLIDE_SEC, allVideos, vttFor } from "./lessons.js";

/**
 * Makes the demo lesson media into OUT_DIR: <key>.mp4 (slides recorded in Chromium, then H.264 with ffmpeg so every browser
 * knows its length), <key>.vtt (English captions) and <key>.jpg (a 1280x720 thumbnail). Needs Playwright's Chromium and
 * ffmpeg; run it from a folder where @playwright/test is installed (it is resolved from the working directory):
 *   node path/to/make-media.mjs path/to/out
 */
const outDir = process.argv[2] ?? "out";
const require = createRequire(pathToFileURL(join(process.cwd(), "/")));
const { chromium } = require("@playwright/test");

/** Runs in the page: draws one slide deck on a canvas over time, and the thumbnail. */
function pageScript() {
  const W = 1280;
  const H = 720;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  document.body.append(canvas);
  const ctx = canvas.getContext("2d");
  const SANS = "'DejaVu Sans', 'Liberation Sans', sans-serif";
  const MONO = "'DejaVu Sans Mono', 'Liberation Mono', monospace";

  function frame(video, slideSec, t, { thumbnail = false } = {}) {
    const index = Math.min(video.slides.length - 1, Math.floor(t / slideSec));
    const slide = video.slides[index];
    const local = t - index * slideSec;
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = video.accent;
    ctx.fillRect(0, 0, 14, H);
    ctx.fillStyle = "#94a3b8";
    ctx.font = `600 22px ${SANS}`;
    ctx.fillText("Tutorial.com", 64, H - 40);
    if (!thumbnail) {
      video.slides.forEach((_, i) => {
        ctx.fillStyle = i === index ? video.accent : "#334155";
        ctx.beginPath();
        ctx.arc(W - 64 - (video.slides.length - 1 - i) * 26, H - 48, 7, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    if (thumbnail || !slide.code) {
      // Title card: the thumbnail shows the video's full title, the opening slide its heading and subtitle.
      const title = thumbnail ? video.title : slide.heading;
      ctx.fillStyle = video.accent;
      ctx.fillRect(64, 250, 120, 8);
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 ${thumbnail ? 76 : 72}px ${SANS}`;
      const words = title.split(" ");
      const lines = [];
      for (const w of words) {
        const last = lines.at(-1);
        if (last && ctx.measureText(`${last} ${w}`).width < W - 160) lines[lines.length - 1] = `${last} ${w}`;
        else lines.push(w);
      }
      lines.forEach((line, i) => ctx.fillText(line, 64, 350 + i * 90));
      const sub = thumbnail ? video.label : slide.sub;
      if (sub) {
        ctx.fillStyle = "#cbd5e1";
        ctx.font = `400 34px ${SANS}`;
        ctx.fillText(sub, 64, 350 + lines.length * 90 + 10);
      }
      return;
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 52px ${SANS}`;
    ctx.fillText(slide.heading, 64, 110);
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.roundRect(64, 150, W - 128, H - 260, 18);
    ctx.fill();
    // Type the code out over the first 60% of the slide, then hold it.
    const total = slide.code.join("\n").length;
    let shown = Math.floor(total * Math.min(1, local / (slideSec * 0.6)));
    ctx.font = `400 30px ${MONO}`;
    slide.code.forEach((line, i) => {
      const visible = line.slice(0, Math.max(0, shown));
      shown -= line.length + 1;
      const comment = visible.search(/(#|\/\/) /);
      const y = 210 + i * 46;
      ctx.fillStyle = "#e2e8f0";
      ctx.fillText(comment >= 0 ? visible.slice(0, comment) : visible, 100, y);
      if (comment >= 0) {
        ctx.fillStyle = "#7dd3a8";
        ctx.fillText(visible.slice(comment), 100 + ctx.measureText(visible.slice(0, comment)).width, y);
      }
    });
  }

  const toBase64 = async (blob) => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  };

  window.thumbnail = async (video, slideSec) => {
    frame(video, slideSec, 0, { thumbnail: true });
    return toBase64(await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.88)));
  };

  window.record = async (video, slideSec) => {
    const seconds = video.slides.length * slideSec;
    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8", videoBitsPerSecond: 2_500_000 });
    const chunks = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((r) => (recorder.onstop = r));
    frame(video, slideSec, 0);
    recorder.start(1000);
    const start = performance.now();
    await new Promise((resolve) => {
      const tick = () => {
        const t = (performance.now() - start) / 1000;
        if (t >= seconds + 0.3) return resolve();
        frame(video, slideSec, Math.min(t, seconds - 0.01));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    recorder.stop();
    await done;
    return toBase64(new Blob(chunks, { type: "video/webm" }));
  };
}

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const videos = allVideos();
const LABELS = { python: "Python", javascript: "JavaScript", java: "Java", cpp: "C++" };
async function make(video) {
  const page = await browser.newPage();
  await page.setContent("<!doctype html><body style='margin:0;background:#000'></body>");
  await page.evaluate(pageScript);
  const withLabel = { ...video, label: video.categoryId ? `${LABELS[video.categoryId]} · Tutorial.com` : "Python Basics · Tutorial.com" };
  writeFileSync(join(outDir, `${video.key}.jpg`), Buffer.from(await page.evaluate(([v, s]) => window.thumbnail(v, s), [withLabel, SLIDE_SEC]), "base64"));
  const webm = join(outDir, `${video.key}.webm`);
  writeFileSync(webm, Buffer.from(await page.evaluate(([v, s]) => window.record(v, s), [withLabel, SLIDE_SEC]), "base64"));
  await page.close();
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", webm, "-vf", "fps=30", "-c:v", "libx264", "-preset", "medium", "-crf", "26", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", join(outDir, `${video.key}.mp4`)]);
  rmSync(webm);
  writeFileSync(join(outDir, `${video.key}.vtt`), vttFor(video));
  console.log(`made ${video.key} (${video.slides.length * SLIDE_SEC} s)`);
}
// Two at a time: recording runs in real time, and more at once would drop frames.
for (let i = 0; i < videos.length; i += 2) await Promise.all(videos.slice(i, i + 2).map(make));
await browser.close();
