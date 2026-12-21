"""
Makes the narrated demo courses and videos defined in content.py: for every lesson or video an MP4 (slides with a spoken
narration), an English WebVTT caption file timed to the narration, and a 1280x720 JPEG thumbnail. It also writes
manifest.json, which seed-courses.js reads to publish everything through the real API workflow.

Narration uses Piper (open source, runs offline, no account or cost). Run it in the image described in README.md:
  docker run --rm -v "<this folder>:/work" tcom-media python /work/make_courses.py /work/out [key ...]
Pass lesson or video keys to remake only those.
"""
import json
import math
import subprocess
import sys
import wave
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).parent))
from content import COURSES, VIDEOS  # noqa: E402

W, H = 1280, 720
BG, PANEL, TEXT, MUTED, DIM, CODE, COMMENT = "#0f172a", "#1e293b", "#ffffff", "#cbd5e1", "#64748b", "#e2e8f0", "#7dd3a8"
FONT_DIR = "/usr/share/fonts/truetype/dejavu/"
VOICE = "/voices/en_US-lessac-medium.onnx"
GAP, SLIDE_GAP, LEAD_IN, TAIL = 0.45, 1.4, 0.8, 2.0  # seconds of silence


def font(name, size):
    return ImageFont.truetype(FONT_DIR + name, size)


SANS, BOLD, MONO = (lambda s: font("DejaVuSans.ttf", s)), (lambda s: font("DejaVuSans-Bold.ttf", s)), (lambda s: font("DejaVuSansMono.ttf", s))


def wrap(draw, text, fnt, width):
    lines = []
    for word in text.split():
        if lines and draw.textlength(f"{lines[-1]} {word}", font=fnt) <= width:
            lines[-1] = f"{lines[-1]} {word}"
        else:
            lines.append(word)
    return lines


def frame(item, label, accent, index, total, slide, shown=None, thumbnail=False):
    """One picture: a title card, a bullet list (the first `shown` bullets) or a code panel."""
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 14, H], fill=accent)
    d.text((64, H - 62), "Tutorial.com", font=BOLD(22), fill="#94a3b8")
    room = W - 64 - total * 24 - 40 - 240 if not thumbnail else W - 300
    while d.textlength(label, font=SANS(20)) > room and " " in label:
        label = label.removesuffix(" …").rsplit(" ", 1)[0].rstrip(":,") + " …"
    d.text((240, H - 60), label, font=SANS(20), fill=DIM)
    if not thumbnail:
        for i in range(total):
            x = W - 64 - (total - 1 - i) * 24
            d.ellipse([x - 6, H - 54, x + 6, H - 42], fill=accent if i == index else "#334155")
    if thumbnail or ("bullets" not in slide and "code" not in slide):
        title = item["title"] if thumbnail else slide["h"]
        d.rectangle([64, 220, 184, 228], fill=accent)
        size = 68 if thumbnail else 64
        lines = wrap(d, title, BOLD(size), W - 170)
        while len(lines) > 3:
            size -= 6
            lines = wrap(d, title, BOLD(size), W - 170)
        y = 260
        for line in lines:
            d.text((64, y), line, font=BOLD(size), fill=TEXT)
            y += int(size * 1.25)
        sub = (item.get("tagline") or label) if thumbnail else slide.get("sub")
        if sub:
            for line in wrap(d, sub, SANS(32), W - 170):
                d.text((64, y + 16), line, font=SANS(32), fill=MUTED)
                y += 44
        return img
    d.text((64, 64), slide["h"], font=BOLD(48), fill=TEXT)
    d.rectangle([64, 132, 164, 137], fill=accent)
    if "bullets" in slide:
        y = 178
        for i, bullet in enumerate(slide["bullets"]):
            if shown is not None and i >= shown:
                break
            lines = wrap(d, bullet, SANS(32), W - 230)
            d.ellipse([80, y + 12, 94, y + 26], fill=accent)
            for line in lines:
                d.text((116, y), line, font=SANS(32), fill=MUTED if i < (shown or 99) - 1 else TEXT)
                y += 44
            y += 22
        return img
    code = slide["code"]
    size = 28 if len(code) <= 9 and max(map(len, code)) <= 58 else 24 if len(code) <= 11 and max(map(len, code)) <= 70 else 21
    d.rounded_rectangle([64, 160, W - 64, H - 96], radius=18, fill=PANEL)
    y = 186
    for line in code:
        at = line.find("# ") if item.get("lang") != "php" or line.lstrip().startswith("#") else -1
        slash = line.find("// ")
        cut = min([p for p in (at, slash) if p >= 0], default=-1)
        head, tail = (line[:cut], line[cut:]) if cut >= 0 else (line, "")
        d.text((96, y), head, font=MONO(size), fill=CODE)
        if tail:
            d.text((96 + d.textlength(head, font=MONO(size)), y), tail, font=MONO(size), fill=COMMENT)
        y += int(size * 1.55)
    return img


def synth(voice, text, path, cfg):
    with wave.open(str(path), "wb") as wf:
        voice.synthesize_wav(text, wf, syn_config=cfg)
    with wave.open(str(path), "rb") as wf:
        return wf.getnframes() / wf.getframerate(), wf.getframerate(), wf.readframes(wf.getnframes())


def stamp(sec):
    h, rem = divmod(sec, 3600)
    m, s = divmod(rem, 60)
    return f"{int(h):02d}:{int(m):02d}:{s:06.3f}"


def make(item, label, accent, out, voice, cfg):
    """Builds <key>.mp4, <key>.vtt and <key>.jpg; returns the manifest entry."""
    key = item["key"]
    work = out / f"_{key}"
    work.mkdir(parents=True, exist_ok=True)
    slides = item["slides"]
    audio, cues, segments, chapters = bytearray(), [], [], []
    rate = None
    t = 0.0

    def silence(sec):
        nonlocal t
        audio.extend(b"\x00\x00" * int(round(sec * rate)))
        t += int(round(sec * rate)) / rate

    for si, slide in enumerate(slides):
        sentences = slide["say"]
        chapters.append({"at": int(t if si else 0), "title": slide["h"][:80]})
        for k, sentence in enumerate(sentences):
            dur, rate_k, pcm = synth(voice, sentence, work / "s.wav", cfg)
            rate = rate or rate_k
            if si == 0 and k == 0:
                silence(LEAD_IN)
            start = t
            audio.extend(pcm)
            t += len(pcm) / 2 / rate
            cues.append((start, t, sentence))
            last = k == len(sentences) - 1
            silence((TAIL if si == len(slides) - 1 else SLIDE_GAP) if last else GAP)
            n = len(slide.get("bullets", []))
            shown = min(n, math.ceil((k + 1) * n / len(sentences))) if n else None
            pic = work / f"f{si:02d}_{k:02d}.png"
            frame(item, label, accent, si, len(slides), slide, shown).save(pic)
            seg_start = 0.0 if not segments else segments[-1][2]
            segments.append((pic, seg_start, t))
    with wave.open(str(work / "voice.wav"), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(rate)
        wf.writeframes(bytes(audio))
    lines = []
    for pic, a, b in segments:
        lines += [f"file '{pic.name}'", f"duration {b - a:.3f}"]
    lines.append(f"file '{segments[-1][0].name}'")
    (work / "list.txt").write_text("\n".join(lines) + "\n")
    mp4 = out / f"{key}.mp4"
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(work / "list.txt"), "-i", str(work / "voice.wav"),
         "-vf", "fps=24,format=yuv420p", "-c:v", "libx264", "-tune", "stillimage", "-preset", "medium", "-crf", "26",
         "-c:a", "aac", "-b:a", "80k", "-ac", "1", "-ar", "44100", "-movflags", "+faststart", "-shortest", str(mp4)],
        check=True,
    )
    vtt = ["WEBVTT", ""]
    for i, (a, b, text) in enumerate(cues, 1):
        vtt += [str(i), f"{stamp(a)} --> {stamp(b)}", text, ""]
    (out / f"{key}.vtt").write_text("\n".join(vtt), encoding="utf-8")
    frame(item, label, accent, 0, len(slides), slides[0], thumbnail=True).save(out / f"{key}.jpg", quality=88)
    for f in work.iterdir():
        f.unlink()
    work.rmdir()
    seconds = round(t)
    print(f"made {key}: {seconds // 60}:{seconds % 60:02d}, {mp4.stat().st_size / 1e6:.1f} MB", flush=True)
    return {"key": key, "title": item["title"], "durationSec": seconds, "chapters": chapters, "words": sum(len(s.split()) for sl in slides for s in sl["say"])}


def main():
    from piper import PiperVoice, SynthesisConfig

    out = Path(sys.argv[1] if len(sys.argv) > 1 else "out")
    only = set(sys.argv[2:])
    out.mkdir(parents=True, exist_ok=True)
    voice = PiperVoice.load(VOICE)
    cfg = SynthesisConfig(length_scale=1.12)
    path = out / "manifest.json"
    manifest = json.loads(path.read_text()) if path.exists() else {}
    jobs = [(v, v.get("label", "Video"), v["accent"]) for v in VIDEOS]
    for c in COURSES:
        n = 0
        for s in c["sections"]:
            for lesson in s["lessons"]:
                n += 1
                jobs.append(({**lesson, "lang": c.get("lang")}, f"Lesson {n} · {c['title']}", c["accent"]))
    for c in COURSES:  # course cover images: quick, so always remade
        lessons = sum(len(s["lessons"]) for s in c["sections"])
        price = f"US${c['priceMinor'] / 100:.2f}" if c["priceMinor"] else "Free"
        cover = {"title": c["title"], "tagline": f"{c['level']} course · {lessons} lessons · {price}"}
        frame(cover, "Course", c["accent"], 0, 1, {}, thumbnail=True).save(out / f"{c['key']}.jpg", quality=88)
    if only == {"--covers"}:
        return
    for item, label, accent in jobs:
        if only and item["key"] not in only:
            continue
        manifest[item["key"]] = make(item, label, accent, out, voice, cfg)
        path.write_text(json.dumps(manifest, indent=2))
    total = sum(m["durationSec"] for m in manifest.values())
    print(f"{len(manifest)} files, {total // 60} minutes in all")


if __name__ == "__main__":
    main()
