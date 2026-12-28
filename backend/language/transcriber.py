"""Speech-to-text for lesson videos (M7-FE-4, D10): faster-whisper, run locally, no per-minute cost.

The model is loaded on first use and kept in memory. Whisper's own segments can be long sentences, so the words
(with their timestamps) are regrouped into subtitle-sized cues: at most two short lines and a few seconds each.
"""

from __future__ import annotations

import threading
from dataclasses import dataclass

SUPPORTED = ("en", "ur", "hi", "bn", "zh")  # the platform's subtitle languages (D8)
MAX_CHARS = 84  # about two lines of 42 characters
MAX_SECONDS = 6.0
MIN_GAP_BREAK = 0.8  # a pause this long starts a new cue
SENTENCE_END = (".", "?", "!", "。", "？", "！", "۔")


@dataclass
class Word:
    start: float
    end: float
    text: str


def chunk_words(words: list[Word], language: str, max_chars: int = MAX_CHARS, max_seconds: float = MAX_SECONDS) -> list[dict]:
    """Groups timed words into cues. Breaks at sentence ends, long pauses, or the length and duration limits."""
    joiner = "" if language == "zh" else " "
    cues: list[dict] = []
    current: list[Word] = []

    def flush() -> None:
        if not current:
            return
        text = joiner.join(w.text.strip() for w in current).strip()
        if text:
            cues.append({"start": round(current[0].start, 3), "end": round(max(current[-1].end, current[0].start + 0.3), 3), "text": text})
        current.clear()

    for word in words:
        if not word.text.strip():
            continue
        if current:
            candidate = joiner.join(w.text.strip() for w in [*current, word])
            too_long = len(candidate) > max_chars or word.end - current[0].start > max_seconds
            paused = word.start - current[-1].end >= MIN_GAP_BREAK
            # Let a sentence's last word stay with its sentence rather than become a one-word cue.
            ends_sentence = word.text.strip()[-1:] in SENTENCE_END
            slight = len(candidate) <= max_chars + 16 and word.end - current[0].start <= max_seconds + 1.5
            if paused or (too_long and not (ends_sentence and slight)):
                flush()
        current.append(word)
        if word.text.strip()[-1:] in SENTENCE_END:
            flush()
    flush()
    return cues


class TooLong(ValueError):
    """The audio is longer than the caller allows."""


def decode_audio(path: str, sampling_rate: int = 16000, max_seconds: float | None = None):
    """Decodes any audio or video file to 16 kHz mono float32 samples, as Whisper expects.

    faster-whisper has its own decoder, but it passes an argument that PyAV 15+ removed; this one uses only the stable
    PyAV API, so the service keeps working whichever PyAV version is installed. A file without an audio track raises.
    With `max_seconds`, decoding stops as soon as the real audio passes that length, whatever length the file claims.
    """
    import gc

    import av
    import numpy as np

    resampler = av.audio.resampler.AudioResampler(format="s16", layout="mono", rate=sampling_rate)
    chunks = []
    samples = 0
    with av.open(path, mode="r") as container:
        if not container.streams.audio:
            raise ValueError("no audio track")
        for frame in container.decode(audio=0):
            for out in resampler.resample(frame):
                chunks.append(out.to_ndarray().reshape(-1))
                samples += chunks[-1].size
            if max_seconds is not None and samples > max_seconds * sampling_rate:
                raise TooLong(f"longer than {max_seconds} seconds")
        for out in resampler.resample(None):  # flush what the resampler still holds
            chunks.append(out.to_ndarray().reshape(-1))
    del resampler
    gc.collect()
    if not chunks:
        raise ValueError("empty audio")
    return np.concatenate(chunks).astype(np.float32) / 32768.0


class WhisperTranscriber:
    """Wraps faster-whisper. One transcription runs at a time; the model is shared."""

    def __init__(self, model_size: str = "base", device: str = "cpu", compute_type: str = "int8") -> None:
        self.model_size = model_size
        self.device = device
        self.compute_type = compute_type
        self._model = None
        self._load_lock = threading.Lock()

    @property
    def loaded(self) -> bool:
        return self._model is not None

    def _get_model(self):
        with self._load_lock:
            if self._model is None:
                from faster_whisper import WhisperModel  # imported lazily so tests run without the model

                self._model = WhisperModel(self.model_size, device=self.device, compute_type=self.compute_type)
            return self._model

    def transcribe(self, path: str, language: str | None = None, max_seconds: float | None = None) -> dict:
        audio = decode_audio(path, max_seconds=max_seconds)
        model = self._get_model()
        segments, info = model.transcribe(
            audio,
            language=language,
            vad_filter=True,  # skip silence and music, which otherwise produce invented text
            word_timestamps=True,
            beam_size=5,
            condition_on_previous_text=False,  # fewer repeated-phrase loops on long lessons
        )
        words: list[Word] = []
        for segment in segments:
            for w in segment.words or []:
                words.append(Word(w.start, w.end, w.word))
        detected = language or info.language
        return {"language": detected, "probability": round(float(info.language_probability or 0), 3), "duration": round(float(info.duration or 0), 3), "cues": chunk_words(words, detected)}
