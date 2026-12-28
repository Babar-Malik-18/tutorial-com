"""Tutorial.com language service (CON-4, D10, M7-FE-4).

A small Flask app that the Express API calls to turn a lesson video's speech into subtitle cues. It is not exposed to
browsers: every request must carry the shared key in `X-Service-Key`, and it should only listen on a private network.

Endpoints:
  GET  /health                     liveness, plus whether the model is loaded
  POST /v1/transcribe?language=xx  raw video bytes in the body; returns { language, probability, duration, cues }
                                   optional maxSeconds=n: audio longer than n seconds is refused (422 TOO_LONG)
"""

from __future__ import annotations

import hmac
import logging
import os
import tempfile
import threading

from flask import Flask, jsonify, request

from transcriber import SUPPORTED, TooLong, WhisperTranscriber

CHUNK = 1024 * 1024
log = logging.getLogger("language")


def error(status: int, code: str, message: str):
    response = jsonify({"success": False, "error": {"code": code, "message": message}})
    response.status_code = status
    return response


def create_app(transcriber=None, settings: dict | None = None) -> Flask:
    settings = {
        "SERVICE_KEY": os.environ.get("LANGUAGE_SERVICE_KEY", ""),
        "MAX_UPLOAD_MB": int(os.environ.get("MAX_UPLOAD_MB", "600")),
        "WHISPER_MODEL": os.environ.get("WHISPER_MODEL", "base"),
        **(settings or {}),
    }
    if len(settings["SERVICE_KEY"]) < 16:
        raise RuntimeError("LANGUAGE_SERVICE_KEY must be set (at least 16 characters).")
    transcriber = transcriber or WhisperTranscriber(settings["WHISPER_MODEL"])
    busy = threading.Lock()
    max_bytes = settings["MAX_UPLOAD_MB"] * 1024 * 1024

    app = Flask(__name__)

    @app.before_request
    def check_key():
        if request.path == "/health":
            return None
        presented = request.headers.get("X-Service-Key", "")
        if not hmac.compare_digest(presented.encode(), settings["SERVICE_KEY"].encode()):
            return error(401, "UNAUTHENTICATED", "Missing or wrong service key.")
        return None

    @app.get("/health")
    def health():
        return jsonify({"success": True, "data": {"status": "ok", "model": settings["WHISPER_MODEL"], "loaded": transcriber.loaded}})

    @app.post("/v1/transcribe")
    def transcribe():
        language = request.args.get("language") or None
        if language and language not in SUPPORTED:
            return error(400, "VALIDATION_ERROR", f"Unsupported language. Use one of: {', '.join(SUPPORTED)}.")
        limit = request.args.get("maxSeconds")
        if limit is not None and not (limit.isascii() and limit.isdigit() and 0 < int(limit) <= 86_400):
            return error(400, "VALIDATION_ERROR", "maxSeconds must be a whole number of seconds, up to one day.")
        if request.content_length is not None and request.content_length > max_bytes:
            return error(413, "FILE_TOO_LARGE", "That file is larger than the allowed size.")
        if not busy.acquire(blocking=False):
            return error(429, "BUSY", "A transcription is already running. Try again shortly.")
        path = None
        try:
            with tempfile.NamedTemporaryFile(prefix="tcom-", suffix=".media", delete=False) as handle:
                path = handle.name
                total = 0
                while True:
                    chunk = request.stream.read(CHUNK)
                    if not chunk:
                        break
                    total += len(chunk)
                    if total > max_bytes:
                        return error(413, "FILE_TOO_LARGE", "That file is larger than the allowed size.")
                    handle.write(chunk)
            if total == 0:
                return error(400, "VALIDATION_ERROR", "Send the video file in the request body.")
            try:
                result = transcriber.transcribe(path, language, int(limit) if limit else None)
            except TooLong:
                return error(422, "TOO_LONG", "The audio in this file is longer than allowed.")
            except Exception:  # undecodable media and model errors; details stay in the service log
                log.exception("Transcription failed")
                return error(422, "UNPROCESSABLE", "The audio in this file could not be read.")
            return jsonify({"success": True, "data": result})
        finally:
            busy.release()
            if path:
                try:
                    os.remove(path)
                except OSError:
                    pass

    return app
