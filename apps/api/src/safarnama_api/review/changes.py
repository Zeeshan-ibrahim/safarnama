"""Adds and edits places and drives.

Every change is a row in `data_changes`, which is the lasting record. A place's map point and
the other checked facts are reviews, exactly as when someone checks an existing place.
"""

import re
import unicodedata
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from geoalchemy2 import Geometry
from sqlalchemy import cast, func, select, update
from sqlalchemy.orm import Session

from safarnama_api.domain.vocabulary import (
    Confidence,
    CoverageStatus,
    DataType,
    PlaceKind,
    ReviewBasis,
    ReviewOutcome,
    VerificationStatus,
)
from safarnama_api.persistence.models import DataChange, Drive, Place, Region, Reviewer, RouteStop
from safarnama_api.review.apply import coordinates, drive_ref, place_ref, team_source, town_slug
from safarnama_api.review.change_schemas import (
    DestinationOption,
    DriveAddIn,
    Options,
    PastChange,
    PlaceAddIn,
    PlaceEditIn,
    PlaceProfile,
    RegionOption,
    VisibilityIn,
)
from safarnama_api.review.drives import ADDED, TO_ATTRACTION, End, calculate_drive
from safarnama_api.review.schemas import Facts, ReviewIn
from safarnama_api.review.service import InvalidReviewError, ReviewService, UnknownItemError
from safarnama_api.routing.types import Point, RouteProvider
from safarnama_api.stops.types import StopKind


def slugify(name: str) -> str:
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", plain).strip("-")[:100].strip("-")


# --- Turning the record into places ---


def apply_all_changes(session: Session) -> None:
    """Run after a data load, which resets places to what the files say."""
    merged: dict[str, dict[str, Any]] = {}
    for change in session.scalars(
        select(DataChange).where(DataChange.ref.startswith("place:")).order_by(DataChange.id)
    ):
        merged.setdefault(change.ref.removeprefix("place:"), {}).update(change.values)
    held = {p.slug: p for p in session.scalars(select(Place).where(Place.slug.in_(merged)))}

    def is_attraction(slug: str) -> bool:
        kind = held[slug].kind if slug in held else merged[slug].get("kind")
        return bool(kind == PlaceKind.ATTRACTION)

    for slug in sorted(merged, key=is_attraction):  # destinations first, so parents exist
        place = held.get(slug)
        if place is None:
            if "kind" not in merged[slug]:
                continue  # an edit to a place that the files no longer have
            place = _new_place(session, slug, merged[slug])
        apply_changes(session, place, merged[slug])


def _region(session: Session, values: Mapping[str, Any]) -> Region:
    region = session.scalar(select(Region).where(Region.slug == values["slug"]))
    if region is None:
        region = Region(
            slug=values["slug"],
            name=values["name"],
            mountainous=values["mountainous"],
            # Only the product owner decides that a region is supported.
            coverage_status=CoverageStatus.UNSUPPORTED,
            is_synthetic=False,
        )
        session.add(region)
        session.flush()
    return region


def _parent(session: Session, slug: str) -> Place:
    return session.scalars(
        select(Place).where(Place.slug == slug, Place.kind == PlaceKind.DESTINATION)
    ).one()


def _new_place(session: Session, slug: str, values: Mapping[str, Any]) -> Place:
    kind = PlaceKind(values["kind"])
    parent = _parent(session, values["parent"]) if kind is PlaceKind.ATTRACTION else None
    region = parent.region if parent else _region(session, values["region"])
    place = Place(
        slug=slug,
        kind=kind,
        parent_id=parent.id if parent else None,
        region_id=region.id,
        canonical_name=values["name"],
        source_id=team_source(session).id,
        data_type=DataType.ATTRACTION_PROFILE if parent else DataType.DESTINATION_PROFILE,
        confidence=Confidence.UNKNOWN,
        verification_status=VerificationStatus.UNVERIFIED,
        is_synthetic=region.is_synthetic,
    )
    session.add(place)
    session.flush()
    return place


def apply_changes(session: Session, place: Place, values: Mapping[str, Any]) -> None:
    if "name" in values:
        place.canonical_name = values["name"]
    if "aliases" in values:
        place.aliases = values["aliases"]
    if "category" in values:
        place.category = values["category"]
    if "hidden" in values:
        place.hidden = values["hidden"]
    if "parent" in values:
        parent = _parent(session, values["parent"])
        place.parent_id, place.region_id = parent.id, parent.region_id
    if "region" in values:
        place.region_id = _region(session, values["region"]).id
        session.flush()
        # Attractions are always in the same region as their destination.
        session.execute(
            update(Place).where(Place.parent_id == place.id).values(region_id=place.region_id)
        )
    session.flush()


# --- What the forms do ---


@dataclass(frozen=True)
class ChangeService:
    """The caller commits."""

    session: Session
    reviews: ReviewService
    editor: Reviewer
    engine: RouteProvider
    now: datetime
    max_road_gap_meters: int

    def options(self) -> Options:
        """What the forms offer to choose from."""
        synthetic = [False, self.reviews.include_synthetic]
        regions = self.session.scalars(
            select(Region).where(Region.is_synthetic.in_(synthetic)).order_by(Region.name)
        )
        destinations = self.session.scalars(
            select(Place)
            .where(
                Place.kind == PlaceKind.DESTINATION,
                Place.hidden.is_(False),
                Place.is_synthetic.in_(synthetic),
            )
            .order_by(Place.canonical_name)
        )
        categories = self.session.scalars(
            select(Place.category)
            .where(Place.category.is_not(None), Place.is_synthetic.in_(synthetic))
            .distinct()
            .order_by(Place.category)
        )
        return Options(
            regions=[RegionOption(slug=r.slug, name=r.name) for r in regions],
            destinations=[
                DestinationOption(slug=d.slug, name=d.canonical_name) for d in destinations
            ],
            categories=[c for c in categories if c],
        )

    def profile(self, ref: str) -> PlaceProfile:
        place = self._place(ref)
        changes = self.session.scalars(
            select(DataChange).where(DataChange.ref == ref).order_by(DataChange.id.desc())
        )
        return PlaceProfile(
            ref=ref,
            kind=PlaceKind(place.kind),
            name=place.canonical_name,
            aliases=place.aliases,
            category=place.category,
            region=place.region.slug,
            parent=place.parent.slug if place.parent else None,
            hidden=place.hidden,
            history=[PastChange.model_validate(c, from_attributes=True) for c in changes],
        )

    def add_place(self, body: PlaceAddIn) -> str:
        """Adds a place that travellers can see straight away. Returns its ref."""
        slug = slugify(body.name)
        if not slug:
            raise InvalidReviewError(
                "Write the name in English letters. Put the Urdu name under other names."
            )
        values: dict[str, Any] = {
            "kind": body.kind,
            "name": body.name,
            "aliases": body.aliases,
            "category": body.category,
        }
        if body.kind is PlaceKind.ATTRACTION:
            region_slug = self._visible_parent(body.parent).region.slug
            values["parent"] = body.parent
        else:
            values["region"] = self._region_values(body)
            region_slug = values["region"]["slug"]
        self._refuse_same_name(body.name, region_slug, None)
        ref = place_ref(self._free_slug(slug))
        self._record(ref, values, body.basis, body.source_url, body.note)
        place = _new_place(self.session, ref.removeprefix("place:"), values)
        apply_changes(self.session, place, values)
        self.reviews.save(
            ReviewIn(
                ref=ref,
                outcome=ReviewOutcome.CONFIRMED,
                basis=body.basis,
                source_url=body.source_url,
                note=body.note,
                facts=Facts(lat=body.lat, lon=body.lon),
            ),
            self.editor,
        )
        if place.parent_id is not None and body.parent is not None:
            parent = self._place(place_ref(body.parent))
            start = coordinates(self.session, parent)
            if start is not None and start != Point(body.lat, body.lon):
                self._store_drive(
                    drive_ref(parent.slug, place.slug),
                    End(parent.canonical_name, start),
                    End(place.canonical_name, Point(body.lat, body.lon)),
                    TO_ATTRACTION,
                )
        return ref

    def edit_place(self, body: PlaceEditIn) -> None:
        place = self._place(body.ref)
        new: dict[str, Any] = {
            "name": body.name,
            "aliases": body.aliases,
            "category": body.category,
        }
        old: dict[str, Any] = {
            "name": place.canonical_name,
            "aliases": place.aliases,
            "category": place.category,
        }
        region_slug = place.region.slug
        if place.kind == PlaceKind.ATTRACTION:
            region_slug = self._visible_parent(body.parent).region.slug
            new["parent"] = body.parent
            old["parent"] = place.parent.slug if place.parent else None
        elif body.region != place.region.slug:
            new["region"] = self._region_values(body)
            region_slug = new["region"]["slug"]
        changed = {key: value for key, value in new.items() if old.get(key) != value}
        if not changed:
            raise InvalidReviewError("You haven't changed anything yet.")
        if "name" in changed or region_slug != place.region.slug:
            self._refuse_same_name(body.name, region_slug, place)
        self._record(body.ref, changed, body.basis, body.source_url, body.note)
        apply_changes(self.session, place, changed)

    def set_hidden(self, body: VisibilityIn) -> None:
        """Takes a place out of the app, or brings it back."""
        place = self._place(body.ref)
        if place.hidden == body.hidden:
            return
        if body.hidden and any(not a.hidden for a in place.attractions):
            raise InvalidReviewError("Hide or move its attractions first.")
        if not body.hidden and place.parent is not None and place.parent.hidden:
            raise InvalidReviewError(f"Show {place.parent.canonical_name} first.")
        self._record(body.ref, {"hidden": body.hidden}, None, None, body.note)
        apply_changes(self.session, place, {"hidden": body.hidden})

    def add_drive(self, body: DriveAddIn) -> str:
        """Adds a drive for our team to check. Returns its ref."""
        (a, start), (b, end) = self._end(body.start), self._end(body.end)
        if a == b or start.point == end.point:
            raise InvalidReviewError("Choose two different places.")
        for ref in (drive_ref(a, b), drive_ref(b, a)):
            if self.session.get(Drive, ref) is not None:
                raise InvalidReviewError(
                    f"The drive between {start.name} and {end.name} is already in the list."
                )
        ref = drive_ref(a, b)
        ends = [
            {"slug": slug, "name": e.name, "lat": e.point.lat, "lon": e.point.lon}
            for slug, e in ((a, start), (b, end))
        ]
        self._record(ref, {"start": ends[0], "end": ends[1]}, None, None, None)
        self._store_drive(ref, start, end, ADDED)
        return ref

    # --- Helpers ---

    def _place(self, ref: str) -> Place:
        place = self.session.scalar(select(Place).where(place_ref("") + Place.slug == ref))
        if place is None or (place.is_synthetic and not self.reviews.include_synthetic):
            raise UnknownItemError
        return place

    def _visible_parent(self, slug: str | None) -> Place:
        parent = self.session.scalar(
            select(Place).where(
                Place.slug == slug,
                Place.kind == PlaceKind.DESTINATION,
                Place.hidden.is_(False),
            )
        )
        if parent is None:
            raise InvalidReviewError("Choose the destination it belongs to.")
        return parent

    def _region_values(self, body: PlaceAddIn | PlaceEditIn) -> dict[str, Any]:
        """Everything needed to make the region again, if the database is ever rebuilt."""
        if body.new_region is None:
            region = self.session.scalar(select(Region).where(Region.slug == body.region))
            if region is None:
                raise InvalidReviewError("Choose a region.")
            return {"slug": region.slug, "name": region.name, "mountainous": region.mountainous}
        slug = slugify(body.new_region.name)
        if not slug:
            raise InvalidReviewError("Write the name of the region in English letters.")
        if self.session.scalar(
            select(Region.id).where(
                (Region.slug == slug) | (func.lower(Region.name) == body.new_region.name.lower())
            )
        ):
            raise InvalidReviewError(f"{body.new_region.name} is already in the list of regions.")
        return {"slug": slug, **body.new_region.model_dump()}

    def _refuse_same_name(self, name: str, region_slug: str, place: Place | None) -> None:
        same = self.session.scalar(
            select(Place)
            .join(Region)
            .where(Region.slug == region_slug, func.lower(Place.canonical_name) == name.lower())
            .limit(1)
        )
        if same is not None and same is not place:
            hidden = " It is hidden at the moment." if same.hidden else ""
            raise InvalidReviewError(f"{name} is already in this region.{hidden}")

    def _free_slug(self, slug: str) -> str:
        used = set(self.session.scalars(select(Place.slug).where(Place.slug.startswith(slug))))
        number = 2
        free = slug
        while free in used:
            free = f"{slug}-{number}"
            number += 1
        return free

    def _record(
        self,
        ref: str,
        values: dict[str, Any],
        basis: ReviewBasis | None,
        source_url: object | None,
        note: str | None,
    ) -> None:
        self.session.add(
            DataChange(
                ref=ref,
                values=values,
                basis=basis,
                source_url=str(source_url) if source_url else None,
                note=note,
                editor=self.editor.name,
                editor_id=self.editor.id,
                created_at=self.now,
            )
        )

    def _end(self, ref: str) -> tuple[str, End]:
        """One end of a drive: one of our places, or a town from the map."""
        if ref.startswith("place:"):
            place = self._place(ref)
            point = coordinates(self.session, place)
            if point is None or place.hidden:
                raise UnknownItemError
            return place.slug, End(place.canonical_name, point)
        location = cast(RouteStop.location, Geometry)
        row = self.session.execute(
            select(RouteStop, func.ST_Y(location), func.ST_X(location)).where(
                RouteStop.osm_key == ref.removeprefix("osm:"), RouteStop.kind == StopKind.TOWN
            )
        ).one_or_none()
        if row is None or not row[0].name:
            raise UnknownItemError
        town, point = row[0], Point(row[1], row[2])
        known = town_slug(self.session, point)
        if known is not None:
            # The planner treats the two as the same place, so the drive must as well.
            return known, self._known_end(known)
        slug = slugify(town.name) or "town"
        if self._slug_in_use(slug):
            slug = f"{slug}-{slugify(town.osm_key)}"
        return slug, End(town.name, point)

    def _known_end(self, slug: str) -> End:
        for name, location, match in (
            (Drive.start_name, Drive.start_location, Drive.ref.startswith(f"drive:{slug}:")),
            (Drive.end_name, Drive.end_location, Drive.ref.endswith(f":{slug}")),
        ):
            shape = cast(location, Geometry)
            row = self.session.execute(
                select(name, func.ST_Y(shape), func.ST_X(shape)).where(match).limit(1)
            ).one_or_none()
            if row is not None:
                return End(row[0], Point(row[1], row[2]))
        raise UnknownItemError

    def _slug_in_use(self, slug: str) -> bool:
        if self.session.scalar(select(Place.id).where(Place.slug == slug)):
            return True
        used = Drive.ref.startswith(f"drive:{slug}:") | Drive.ref.endswith(f":{slug}")
        return self.session.scalar(select(Drive.ref).where(used).limit(1)) is not None

    def _store_drive(self, ref: str, start: End, end: End, category: str) -> None:
        last = self.session.scalar(select(func.max(Drive.position)))
        self.session.add(
            calculate_drive(
                self.engine,
                ref,
                start,
                end,
                category,
                0 if last is None else last + 1,
                max_road_gap_meters=self.max_road_gap_meters,
                now=self.now,
            )
        )
        self.session.flush()
