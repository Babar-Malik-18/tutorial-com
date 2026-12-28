import pytest

from app import create_app
from transcriber import TooLong, Word, chunk_words

KEY = "k" * 24


class FakeTranscriber:
    loaded = True

    def __init__(self):
        self.calls = []

    def transcribe(self, path, language=None, max_seconds=None):
        with open(path, "rb") as handle:
            size = len(handle.read())
        self.calls.append((size, language, max_seconds))
        return {"language": language or "en", "probability": 0.99, "duration": 2.0, "cues": [{"start": 0.0, "end": 1.5, "text": "Hello world"}]}


@pytest.fixture()
def fake():
    return FakeTranscriber()


@pytest.fixture()
def client(fake):
    return create_app(fake, {"SERVICE_KEY": KEY, "MAX_UPLOAD_MB": 1}).test_client()


def test_needs_a_service_key_to_start():
    with pytest.raises(RuntimeError):
        create_app(FakeTranscriber(), {"SERVICE_KEY": "short"})


def test_health_is_open_and_reports_the_model(client):
    body = client.get("/health").get_json()
    assert body["data"]["status"] == "ok" and body["data"]["loaded"] is True


def test_transcribe_requires_the_key(client):
    assert client.post("/v1/transcribe", data=b"x").status_code == 401
    assert client.post("/v1/transcribe", data=b"x", headers={"X-Service-Key": "wrong"}).status_code == 401


def test_transcribe_returns_cues(client, fake):
    response = client.post("/v1/transcribe?language=ur", data=b"\x00" * 1000, headers={"X-Service-Key": KEY})
    assert response.status_code == 200
    assert response.get_json()["data"]["cues"][0]["text"] == "Hello world"
    assert fake.calls == [(1000, "ur", None)]


def test_rejects_bad_input(client):
    headers = {"X-Service-Key": KEY}
    assert client.post("/v1/transcribe", data=b"", headers=headers).status_code == 400
    assert client.post("/v1/transcribe?language=fr", data=b"x", headers=headers).status_code == 400
    assert client.post("/v1/transcribe", data=b"x" * (1024 * 1024 + 1), headers=headers).status_code == 413


def test_a_length_limit_is_checked_on_the_audio_itself(client, fake):
    headers = {"X-Service-Key": KEY}
    assert client.post("/v1/transcribe?maxSeconds=1800", data=b"x", headers=headers).status_code == 200
    assert fake.calls == [(1, None, 1800)]
    for wrong in ("0", "-5", "1.5", "abc", "999999"):
        assert client.post(f"/v1/transcribe?maxSeconds={wrong}", data=b"x", headers=headers).status_code == 400

    def too_long(path, language=None, max_seconds=None):
        raise TooLong("longer")

    fake.transcribe = too_long
    response = client.post("/v1/transcribe?maxSeconds=1800", data=b"x", headers=headers)
    assert response.status_code == 422 and response.get_json()["error"]["code"] == "TOO_LONG"


def test_unreadable_audio_is_a_clear_error(fake):
    def broken(path, language=None, max_seconds=None):
        raise ValueError("decode failed")

    fake.transcribe = broken
    client = create_app(fake, {"SERVICE_KEY": KEY}).test_client()
    response = client.post("/v1/transcribe", data=b"junk", headers={"X-Service-Key": KEY})
    assert response.status_code == 422 and "could not be read" in response.get_json()["error"]["message"]


def test_words_are_grouped_into_subtitle_sized_cues():
    words = [Word(i * 0.4, i * 0.4 + 0.3, f" word{i}") for i in range(30)]
    cues = chunk_words(words, "en")
    assert len(cues) > 1
    assert all(len(c["text"]) <= 84 and c["end"] - c["start"] <= 6.5 for c in cues)
    assert " ".join(c["text"] for c in cues) == " ".join(f"word{i}" for i in range(30))


def test_sentence_ends_and_pauses_start_new_cues():
    words = [Word(0, 0.4, " Hello."), Word(0.5, 0.9, " Next"), Word(3.0, 3.4, " after"), Word(3.5, 3.9, " pause")]
    assert [c["text"] for c in chunk_words(words, "en")] == ["Hello.", "Next", "after pause"]


def test_chinese_words_join_without_spaces():
    words = [Word(0, 0.2, "你"), Word(0.2, 0.4, "好")]
    assert chunk_words(words, "zh")[0]["text"] == "你好"


def test_a_sentence_end_is_not_left_alone_in_its_own_cue():
    text = "A closure is a function that remembers the variables from the place where it was created."
    words = [Word(i * 0.25, i * 0.25 + 0.2, f" {w}") for i, w in enumerate(text.split())]
    cues = chunk_words(words, "en")
    assert cues[-1]["text"] != "created."
    assert " ".join(c["text"] for c in cues) == text
