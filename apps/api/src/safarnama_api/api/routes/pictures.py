"""Endpoints for our team to add, order and remove pictures of places."""

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import StringConstraints

from safarnama_api.api.routes.discovery import Slug
from safarnama_api.api.routes.review import CurrentReviewer, Db, enabled, get_reviewer
from safarnama_api.config import Settings, get_settings
from safarnama_api.pictures.service import (
    PictureService,
    TeamPicture,
    TooManyPicturesError,
    UnknownPictureError,
)
from safarnama_api.pictures.store import PictureStore, StoreError, picture_store

# Vercel refuses bodies over 4.5 MB. The web app shrinks pictures well below this first.
MAX_BYTES = 4_000_000

router = APIRouter(
    prefix="/review/pictures",
    tags=["pictures"],
    dependencies=[Depends(enabled), Depends(get_reviewer)],
)

AppSettings = Annotated[Settings, Depends(get_settings)]


def get_store(settings: AppSettings) -> PictureStore | None:
    return picture_store(settings)


def get_pictures(
    session: Db,
    store: Annotated[PictureStore | None, Depends(get_store)],
    settings: AppSettings,
) -> PictureService:
    if store is None:
        raise HTTPException(status.HTTP_409_CONFLICT, detail="pictures_not_set_up")
    return PictureService(session, store, datetime.now(UTC), settings.include_synthetic_data)


Pictures = Annotated[PictureService, Depends(get_pictures)]


async def read_jpeg(request: Request, _reviewer: CurrentReviewer) -> bytes:
    """Only for someone signed in, and never more than the limit."""
    if request.headers.get("content-type") != "image/jpeg":
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="not_a_jpeg")
    body = bytearray()
    async for chunk in request.stream():
        body += chunk
        if len(body) > MAX_BYTES:
            raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, detail="picture_too_big")
    if not body.startswith(b"\xff\xd8\xff"):
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="not_a_jpeg")
    return bytes(body)


@contextmanager
def _saving(pictures: PictureService) -> Iterator[None]:
    try:
        yield
    except UnknownPictureError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="item_not_found") from exc
    except TooManyPicturesError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, detail="too_many_pictures") from exc
    except StoreError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, detail="picture_store_failed") from exc
    pictures.session.commit()


@router.get("")
def list_pictures(pictures: Pictures, place: Slug) -> list[TeamPicture]:
    return pictures.list(place)


@router.post("", status_code=status.HTTP_204_NO_CONTENT)
def add_picture(
    pictures: Pictures,
    reviewer: CurrentReviewer,
    place: Slug,
    alt: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=200),
        Query(description="What the picture shows."),
    ],
    jpeg: Annotated[bytes, Depends(read_jpeg)],
) -> None:
    """The body is the JPEG file itself."""
    with _saving(pictures):
        pictures.add(place, jpeg, alt, reviewer)


@router.post("/{picture_id}/main", status_code=status.HTTP_204_NO_CONTENT)
def make_main(pictures: Pictures, picture_id: UUID) -> None:
    with _saving(pictures):
        pictures.make_main(picture_id)


@router.delete("/{picture_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_picture(pictures: Pictures, picture_id: UUID) -> None:
    with _saving(pictures):
        pictures.remove(picture_id)
