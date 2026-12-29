"""Where picture files are kept. Cloudinary for now; S3 is planned.

To change it, write another class with these three methods, copy the files under the same
keys, and return it from `picture_store`. Nothing else knows which service is used.
"""

import hashlib
import logging
import re
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import Protocol

import httpx

from safarnama_api.config import CLOUDINARY_URL, Settings

logger = logging.getLogger(__name__)

TIMEOUT_SECONDS = 25


class StoreError(Exception):
    """The service didn't do what we asked. Nothing is known to have changed."""


class PictureStore(Protocol):
    def save(self, key: str, jpeg: bytes) -> None: ...

    def delete(self, key: str) -> None:
        """Also succeeds when the file is already gone."""
        ...

    def url(self, key: str, width: int) -> str:
        """A public address of the picture, at most this wide."""
        ...


@dataclass(frozen=True)
class CloudinaryStore:
    cloud: str
    api_key: str
    secret: str
    client: httpx.Client
    clock: Callable[[], float] = time.time

    def save(self, key: str, jpeg: bytes) -> None:
        answer = self._call(
            "upload", {"public_id": key, "overwrite": "false"}, {"file": ("picture.jpg", jpeg)}
        )
        if answer.get("public_id") != key:
            raise StoreError

    def delete(self, key: str) -> None:
        # `invalidate` also removes the copies kept close to visitors.
        answer = self._call("destroy", {"public_id": key, "invalidate": "true"})
        if answer.get("result") not in ("ok", "not found"):
            raise StoreError

    def url(self, key: str, width: int) -> str:
        change = f"c_limit,w_{width},q_auto,f_auto"
        return f"https://res.cloudinary.com/{self.cloud}/image/upload/{change}/v1/{key}"

    def sign(self, params: dict[str, str]) -> str:
        text = "&".join(f"{name}={params[name]}" for name in sorted(params))
        return hashlib.sha256((text + self.secret).encode()).hexdigest()

    def _call(
        self, action: str, params: dict[str, str], files: dict[str, tuple[str, bytes]] | None = None
    ) -> dict[str, object]:
        params = {**params, "timestamp": str(int(self.clock()))}
        data = {**params, "api_key": self.api_key, "signature": self.sign(params)}
        try:
            response = self.client.post(
                f"https://api.cloudinary.com/v1_1/{self.cloud}/image/{action}",
                data=data,
                files=files,
            )
            response.raise_for_status()
            answer = response.json()
        except httpx.HTTPStatusError as exc:
            # The status only: the request holds the key and signature.
            logger.error("Cloudinary %s failed: %s", action, exc.response.status_code)
            raise StoreError from None
        except (httpx.HTTPError, ValueError) as exc:
            logger.error("Cloudinary %s failed: %s", action, type(exc).__name__)
            raise StoreError from None
        return answer if isinstance(answer, dict) else {}


_client = httpx.Client(timeout=TIMEOUT_SECONDS)


def picture_store(settings: Settings) -> PictureStore | None:
    """None when no service is set up. Places then show their drawing."""
    if settings.cloudinary_url is None:
        return None
    match = re.fullmatch(CLOUDINARY_URL, settings.cloudinary_url.get_secret_value())
    if match is None:  # settings were already checked
        raise ValueError("cloudinary_url")
    return CloudinaryStore(match["cloud"], match["key"], match["secret"], _client)
