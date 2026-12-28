# Narrated demo courses

Nine courses and three standalone videos for the live catalogue. Each lesson and video is a narrated slide video with English captions, chapters and a thumbnail. It is published through the real workflow: the Tutor uploads and submits, and the Admin publishes.

| Course | Category | Level | Price | Lessons |
|---|---|---|---|---|
| AI Engineering: Build Applications with Large Language Models | Python | Intermediate | US$29.99 | 4 |
| Machine Learning Engineering: From Data to a Deployed Model | Python | Intermediate | US$34.99 | 4 |
| Data Analyst Fundamentals with Python and pandas | Python | Beginner | Free | 3 |
| Using AI Tools Effectively: A Practical Guide for Programmers | Python | Beginner | Free | 3 |
| Learn PHP from Scratch: Build Dynamic Web Pages | PHP | Beginner | Free | 4 |
| JavaScript Essentials: Make Web Pages Interactive | JavaScript | Beginner | Free | 3 |
| Java Fundamentals: Write Your First Programs | Java | Beginner | Free | 3 |
| C++ Basics: From Hello World to Functions | C++ | Beginner | Free | 3 |
| C# Basics: Build Your First Console App | C# | Beginner | Free | 3 |

Videos: *Neural Networks Explained Simply*, *NumPy Essentials for Data and AI*, *PHP Sessions and Secure Login Basics*.

The AI, ML and data courses are filed under Python because the catalogue holds programming languages only (CON-11). The first lesson of every course is a free preview.

## Files
- `c_*.py`, `exercises.py`, `content.py`: the slides, code and narration. `c_languages.py` holds the four short language courses.
- `make_courses.py` makes `out/<key>.mp4`, `.vtt` and `.jpg`, plus `out/manifest.json` (durations and chapters).
  - It uses Pillow for the slides, Piper for the narration and ffmpeg for the video. All three are free and run offline.
- `export_catalog.py` writes `out/catalog.json` (titles, prices and lesson order).
- `seed-courses.js` publishes everything over the API.

`out/` is git-ignored.

## Make the media
```sh
# once: an image with ffmpeg, Piper (voice en_US-lessac-medium) and Pillow
docker build -t tcom-media - <<'EOF'
FROM python:3.12-slim
RUN apt-get update -qq && apt-get install -y -qq ffmpeg fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
RUN pip install -q piper-tts pillow
RUN mkdir /voices && cd /voices && python -m piper.download_voices en_US-lessac-medium
EOF
docker run --rm -v "$PWD:/work" tcom-media python /work/make_courses.py /work/out   # about 10 minutes
python export_catalog.py
```
Pass lesson keys after `/work/out` to remake only those. Pass `--covers` to remake only the course covers.

## Publish
Run this from `backend/api`. Put the accounts in `scripts/demo-content/courses/.env.seed`; it is git-ignored and never printed.
```sh
SEED_API_URL=https://tutorial-com-api.onrender.com/api/v1
SEED_TUTOR_EMAIL=...
SEED_TUTOR_PASSWORD=...
SEED_ADMIN_EMAIL=...
SEED_ADMIN_PASSWORD=...
# optional: SEED_CHECKER_EMAIL / SEED_CHECKER_PASSWORD adds a Checker recommendation before the Admin publishes
```
```sh
node scripts/demo-content/courses/seed-courses.js --dry-run   # signs in and lists what it would publish
node scripts/demo-content/courses/seed-courses.js
```
`--live` uses the deployed API. In a terminal the script asks for any account that is not set, so the file is optional.
`--remove "Title"` lets the Admin take a published item off the site first. Repeat it for more items. It is the same removal as on the Content page: nothing is deleted, and the Tutor can appeal.
If the Tutor already has content with the same title, the script skips it, so running it twice is safe.

## Checks
- Each video is about 3 to 5 minutes and 3 to 5 MB: H.264 stills with AAC mono audio.
- That is well inside the 100 MB and 60 minute upload limits.
