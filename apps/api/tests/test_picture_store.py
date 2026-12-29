import hashlib
import json

import httpx
import pytest
from pydantic import SecretStr, ValidationError

from safarnama_api.config import Settings
from safarnama_api.pictures.store import CloudinaryStore, StoreError, picture_store


def _store(answer: httpx.Response, seen: list[httpx.Request] | None = None) -> CloudinaryStore:
    def handle(request: httpx.Request) -> httpx.Response:
        if seen is not None:
            seen.append(request)
        return answer

    client = httpx.Client(transport=httpx.MockTransport(handle))
    return CloudinaryStore("made-up", "123", "abcd", client, clock=lambda: 1315060510.9)


def test_signs_like_the_example_in_cloudinarys_documentation() -> None:
    store = _store(httpx.Response(200))
    eager = "w_400,h_300,c_pad|w_260,h_200,c_crop"
    params = {"timestamp": "1315060510", "public_id": "sample_image", "eager": eager}
    text = f"eager={eager}&public_id=sample_image&timestamp=1315060510abcd"
    # The text they sign matches theirs; we use SHA-256, which they accept as well.
    assert hashlib.sha1(text.encode()).hexdigest() == "bfd09f95f331f558cbd1320e67aa8d488770583e"  # noqa: S324
    assert store.sign(params) == hashlib.sha256(text.encode()).hexdigest()


def test_uploads_without_sending_the_secret() -> None:
    seen: list[httpx.Request] = []
    _store(httpx.Response(200, json={"public_id": "a/b"}), seen).save("a/b", b"picture")
    body = seen[0].read()
    assert seen[0].url == "https://api.cloudinary.com/v1_1/made-up/image/upload"
    assert b"picture" in body and b"1315060510" in body
    assert b"abcd" not in body


def test_a_missing_file_counts_as_deleted() -> None:
    for result in ("ok", "not found"):
        _store(httpx.Response(200, json={"result": result})).delete("a")
    with pytest.raises(StoreError):
        _store(httpx.Response(200, json={"result": "error"})).delete("a")


@pytest.mark.parametrize(
    "answer", [httpx.Response(401), httpx.Response(200, text="?"), httpx.Response(200, json=[])]
)
def test_problems_are_reported_without_secrets(
    answer: httpx.Response, caplog: pytest.LogCaptureFixture
) -> None:
    with pytest.raises(StoreError):
        _store(answer).save("a", b"x")
    assert "abcd" not in caplog.text and "signature" not in caplog.text


def test_settings() -> None:
    def settings(url: str) -> Settings:
        return Settings(environment="test", cloudinary_url=SecretStr(url))

    store = picture_store(settings(" cloudinary://123:a-B_c@made-up "))
    assert store is not None
    assert store.url("a/b", 640) == (
        "https://res.cloudinary.com/made-up/image/upload/c_limit,w_640,q_auto,f_auto/v1/a/b"
    )
    assert picture_store(settings("")) is None
    with pytest.raises(ValidationError) as error:
        settings("cloudinary://<key>:very-secret@made-up")
    assert "very-secret" not in json.dumps(str(error.value))
