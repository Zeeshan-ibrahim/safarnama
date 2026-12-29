"""Adds, orders and removes the pictures of a place."""

import secrets
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from safarnama_api.persistence.models import Place, PlacePicture, Reviewer
from safarnama_api.pictures.store import PictureStore

MAX_PER_PLACE = 8
SMALL, LARGE = 640, 1600


class PictureOut(BaseModel):
    small: str
    large: str
    alt: str  # what it shows, for people who can't see it


class TeamPicture(PictureOut):
    id: UUID
    uploader: str
    created_at: datetime


class UnknownPictureError(Exception):
    """No such place or picture."""


class TooManyPicturesError(Exception):
    """The place already has as many as it may have."""


def _urls(store: PictureStore, picture: PlacePicture) -> dict[str, str]:
    return {
        "small": store.url(picture.key, SMALL),
        "large": store.url(picture.key, LARGE),
        "alt": picture.alt,
    }


def pictures_by_place(session: Session, store: PictureStore | None) -> dict[str, list[PictureOut]]:
    """Every place's pictures by its slug, the main one first."""
    found: dict[str, list[PictureOut]] = defaultdict(list)
    if store is not None:
        for picture in session.scalars(
            select(PlacePicture).order_by(PlacePicture.position, PlacePicture.created_at)
        ):
            found[picture.place_slug].append(PictureOut(**_urls(store, picture)))
    return found


@dataclass(frozen=True)
class PictureService:
    """The caller commits."""

    session: Session
    store: PictureStore
    now: datetime
    include_synthetic: bool = False

    def list(self, slug: str) -> list[TeamPicture]:
        rows = self.session.scalars(
            select(PlacePicture)
            .where(PlacePicture.place_slug == slug)
            .order_by(PlacePicture.position, PlacePicture.created_at)
        )
        return [
            TeamPicture(
                id=p.id, uploader=p.uploader, created_at=p.created_at, **_urls(self.store, p)
            )
            for p in rows
        ]

    def add(self, slug: str, jpeg: bytes, alt: str, uploader: Reviewer) -> None:
        # Locked, so that two uploads at once can't go over the limit.
        place = self.session.scalar(select(Place).where(Place.slug == slug).with_for_update())
        if place is None or (place.is_synthetic and not self.include_synthetic):
            raise UnknownPictureError
        count, last = self.session.execute(
            select(func.count(), func.max(PlacePicture.position)).where(
                PlacePicture.place_slug == slug
            )
        ).one()
        if count >= MAX_PER_PLACE:
            raise TooManyPicturesError
        # A new name every time, so a picture is never replaced by accident.
        key = f"safarnama/places/{slug}/{secrets.token_hex(8)}"
        self.store.save(key, jpeg)
        self.session.add(
            PlacePicture(
                place_slug=slug,
                key=key,
                alt=alt,
                position=0 if last is None else last + 1,
                uploader=uploader.name,
                uploader_id=uploader.id,
                created_at=self.now,
            )
        )
        self.session.flush()

    def make_main(self, picture_id: UUID) -> None:
        picture = self._picture(picture_id)
        first = self.session.scalar(
            select(func.min(PlacePicture.position)).where(
                PlacePicture.place_slug == picture.place_slug
            )
        )
        picture.position = (first or 0) - 1

    def remove(self, picture_id: UUID) -> None:
        """Deletes the file for good. If that fails, the picture stays where it is."""
        picture = self._picture(picture_id)
        self.store.delete(picture.key)
        self.session.delete(picture)

    def _picture(self, picture_id: UUID) -> PlacePicture:
        picture = self.session.get(PlacePicture, picture_id, with_for_update=True)
        if picture is None:
            raise UnknownPictureError
        return picture
