# Tutorial.com language service

A small Flask app (CON-4, D10) that turns the speech in a lesson video into timed subtitles (M7-FE-4), using
[faster-whisper](https://github.com/SYSTRAN/faster-whisper). It runs on your own machine: there is no per-minute cost and
no video leaves the server. Only the Express API calls it. Browsers never do.

## Run it (Docker)

```sh
cd backend/language
cp .env.example .env        # then set LANGUAGE_SERVICE_KEY (same value in backend/api/.env)
docker build -t tcom-language .
docker run -d --name tcom-language --restart unless-stopped -p 127.0.0.1:5001:5001 \
  --env-file .env -v tcom-whisper-models:/models tcom-language
curl http://127.0.0.1:5001/health
```

Then set these in `backend/api/.env` and restart the API:

```
LANGUAGE_SERVICE_URL=http://127.0.0.1:5001
LANGUAGE_SERVICE_KEY=<the same key>
```

The first transcription downloads the model (about 150 MB for `base`) into the `tcom-whisper-models` volume.

## API

- `GET /health`: no key needed. Returns `{ status, model, loaded }`.
- `POST /v1/transcribe?language=en|ur|hi|bn|zh`: send the raw video or audio bytes as the body, with the header
  `X-Service-Key`. Leave out `language` to detect it. Returns `{ language, probability, duration, cues: [{ start, end, text }] }`.
  With `maxSeconds=n`, audio longer than `n` seconds is refused. The service measures the audio itself.

Errors use the API's envelope:

| Status | Meaning |
|---|---|
| 401 | Wrong key |
| 400 | Empty body, unsupported language or a wrong `maxSeconds` |
| 413 | File too large |
| 422 | The audio could not be read (`UNPROCESSABLE`), or is longer than `maxSeconds` (`TOO_LONG`) |
| 429 | A transcription is already running |

## Models

Set `WHISPER_MODEL`:

| Model | Speed and accuracy |
|---|---|
| `tiny` | Fastest, least accurate |
| `base` | Default. Good on a laptop CPU, about 2× faster than real time |
| `small` | Noticeably better, about 3× slower than `base` |
| `medium` | Best of the four, needs a strong CPU or GPU |

## Tests

```sh
pip install "flask~=3.1" "pytest~=8.3"
python -m pytest -q tests
```

The tests use a fake transcriber, so the model is not needed.
