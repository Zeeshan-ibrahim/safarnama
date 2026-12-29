"""Lists what needs checking and records the answers."""

import json
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from geoalchemy2 import Geometry
from sqlalchemy import cast, func, select
from sqlalchemy.orm import InstrumentedAttribute, Session, joinedload

from safarnama_api.domain.vocabulary import PlaceKind, ReviewOutcome, VerificationStatus
from safarnama_api.persistence.models import (
    Drive,
    Place,
    Review,
    Reviewer,
    RouteStop,
    SeasonalWindow,
)
from safarnama_api.review.apply import (
    apply_to_place,
    combined_facts,
    coordinates,
    place_ref,
)
from safarnama_api.review.schemas import (
    Estimate,
    Facts,
    Item,
    ItemDetail,
    ItemStatus,
    ItemType,
    MapPoint,
    PastReview,
    ReviewIn,
)
from safarnama_api.routing.types import Point, UnresolvedReason, straight_line_meters
from safarnama_api.stops.nearby import find_nearby
from safarnama_api.stops.types import StopKind

STOP_DISTANCE_METERS = 1000
# A bigger move is more likely to be a typing mistake, such as swapped numbers.
MAX_MOVE_METERS = 50_000

_VISIT = {"visit_min_minutes", "visit_max_minutes"}
_PLACE = {"lat", "lon", "season_start", "season_end", "season_note"}
_ALLOWED: dict[ItemType, set[str]] = {
    ItemType.DESTINATION: _PLACE,
    ItemType.ATTRACTION: _PLACE | _VISIT,
    ItemType.DRIVE: {"drive_minutes", "access"},
    ItemType.STOP: set(),
}


class UnknownItemError(Exception):
    """Nothing to review under this reference."""


class InvalidReviewError(Exception):
    """The answer doesn't fit the item. The message is shown to the reviewer."""


class NoRouteError(Exception):
    """Stops can't be listed because the drive has no route."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


@dataclass(frozen=True)
class ReviewService:
    session: Session
    now: datetime
    include_synthetic: bool = False

    # --- Lists ---

    def items(self) -> list[Item]:
        """Every place and drive. Stops are listed per drive: there are thousands."""
        latest = self._latest()
        out = [self._place_item(p, latest.get(place_ref(p.slug))) for p in self._places()]
        out += [self._drive_item(ref, d, latest.get(ref)) for ref, d in self._drives().items()]
        return out

    def stops(self, ref: str, kind: StopKind) -> list[Item]:
        """Stops near a drive in travel order, including those marked as closed."""
        drive = self._drives().get(ref)
        if drive is None:
            raise UnknownItemError
        if drive.reason is not None or drive.distance_meters is None:
            raise NoRouteError(drive.reason or "no_route")
        nearby = find_nearby(
            self.session,
            self._points(Drive.line, ref),
            route_meters=drive.distance_meters,
            kinds={kind},
            max_distance_meters=STOP_DISTANCE_METERS,
            include_rejected=True,
        )
        latest = self._latest()
        return [
            self._stop_item(
                s.ref,
                s.name,
                s.subtype,
                latest.get(s.ref),
                f"about {s.meters_along_route / 1000:.0f} km from {drive.start_name}",
            )
            for s in nearby
            if s.ref.startswith("osm:")
        ]

    # --- One item ---

    def detail(self, ref: str) -> ItemDetail:
        history = list(
            self.session.scalars(select(Review).where(Review.ref == ref).order_by(Review.id))
        )
        last = history[-1] if history else None
        facts, points, estimate = Facts(), [], None
        if ref.startswith("place:"):
            place = self._place(ref)
            item = self._place_item(place, last)
            facts, point = self._place_facts(place)
            points = [point] if point else []
        elif ref.startswith("drive:"):
            drive = self._drives().get(ref)
            if drive is None:
                raise UnknownItemError
            item = self._drive_item(ref, drive, last)
            facts = combined_facts(history)
            points = [
                *self._points(Drive.start_location, ref),
                *self._points(Drive.end_location, ref),
            ]
            estimate = Estimate(
                distance_meters=drive.distance_meters,
                duration_seconds=drive.duration_seconds,
                reason=UnresolvedReason(drive.reason) if drive.reason else None,
            )
        else:
            stop, point = self._stop(ref)
            item, points = self._stop_item(ref, stop.name, stop.subtype, last), [point]
        return ItemDetail(
            item=item,
            facts=facts,
            points=[MapPoint(lat=p.lat, lon=p.lon) for p in points],
            estimate=estimate,
            history=[PastReview.model_validate(r, from_attributes=True) for r in reversed(history)],
        )

    def save(self, review: ReviewIn, reviewer: Reviewer) -> None:
        """Adds a review and applies it. Earlier reviews are kept. The caller commits."""
        place = None
        if review.ref.startswith("place:"):
            place = self._place(review.ref)
            item_type = ItemType(place.kind)
        elif review.ref.startswith("drive:"):
            if review.ref not in self._drives():
                raise UnknownItemError
            item_type = ItemType.DRIVE
        else:
            self._stop(review.ref)
            item_type = ItemType.STOP
        facts = review.facts.model_dump(mode="json", exclude_none=True)
        if extra := set(facts) - _ALLOWED[item_type]:
            raise InvalidReviewError(f"Not used for this item: {', '.join(sorted(extra))}.")
        if item_type is ItemType.DRIVE and review.outcome is ReviewOutcome.CONFIRMED:
            if review.facts.access is None:
                raise InvalidReviewError("Choose how people get there.")
            if review.facts.access != "no_road" and review.facts.drive_minutes is None:
                raise InvalidReviewError("Enter the usual drive time.")
        if place is not None:
            self._check_move(place, review.facts)
        self.session.add(
            Review(
                ref=review.ref,
                outcome=review.outcome,
                basis=review.basis,
                reviewer=reviewer.name,
                reviewer_id=reviewer.id,
                source_url=str(review.source_url) if review.source_url else None,
                note=review.note,
                facts=facts,
                created_at=self.now,
            )
        )
        self.session.flush()
        if place is not None:
            reviews = self.session.scalars(
                select(Review).where(Review.ref == review.ref).order_by(Review.id)
            ).all()
            apply_to_place(self.session, place, reviews)

    # --- Helpers ---

    def _latest(self) -> dict[str, Review]:
        rows = self.session.scalars(
            select(Review).distinct(Review.ref).order_by(Review.ref, Review.id.desc())
        )
        return {r.ref: r for r in rows}

    def _places(self) -> list[Place]:
        query = (
            select(Place)
            .options(joinedload(Place.region), joinedload(Place.parent))
            .order_by(Place.canonical_name, Place.slug)
        )
        if not self.include_synthetic:
            query = query.where(Place.is_synthetic.is_(False))
        return list(self.session.scalars(query))

    def _place(self, ref: str) -> Place:
        slug = ref.removeprefix("place:")
        place = self.session.scalar(select(Place).where(Place.slug == slug))
        if place is None or (place.is_synthetic and not self.include_synthetic):
            raise UnknownItemError
        return place

    def _stop(self, ref: str) -> tuple[RouteStop, Point]:
        location = cast(RouteStop.location, Geometry)
        row = self.session.execute(
            select(RouteStop, func.ST_Y(location), func.ST_X(location)).where(
                RouteStop.osm_key == ref.removeprefix("osm:")
            )
        ).one_or_none()
        if row is None or not ref.startswith("osm:"):
            raise UnknownItemError
        return row[0], Point(row[1], row[2])

    def _drives(self) -> dict[str, Drive]:
        """Calculated in advance by `safarnama-drives`."""
        return {d.ref: d for d in self.session.scalars(select(Drive).order_by(Drive.position))}

    def _points(self, column: InstrumentedAttribute[Any], ref: str) -> list[Point]:
        """The points of one of a drive's shapes, in order."""
        shape = self.session.scalar(
            select(func.ST_AsGeoJSON(cast(column, Geometry), 15)).where(Drive.ref == ref)
        )
        coordinates = json.loads(shape or "{}").get("coordinates", [])
        pairs = coordinates if coordinates and isinstance(coordinates[0], list) else [coordinates]
        return [Point(lat, lon) for lon, lat in pairs]

    def _place_facts(self, place: Place) -> tuple[Facts, Point | None]:
        point = coordinates(self.session, place)
        windows = self.session.scalars(
            select(SeasonalWindow).where(SeasonalWindow.place_id == place.id)
        ).all()
        # The form holds one season. With several, saving it blank keeps them all.
        season = windows[0] if len(windows) == 1 else None
        facts = Facts(
            lat=point.lat if point else None,
            lon=point.lon if point else None,
            visit_min_minutes=place.visit_duration_min_minutes,
            visit_max_minutes=place.visit_duration_max_minutes,
            season_start=season.start_month if season else None,
            season_end=season.end_month if season else None,
            season_note=season.access_note if season else None,
        )
        return facts, point

    def _check_move(self, place: Place, facts: Facts) -> None:
        old = coordinates(self.session, place)
        if old is None or facts.lat is None or facts.lon is None:
            return
        if straight_line_meters(old, Point(facts.lat, facts.lon)) > MAX_MOVE_METERS:
            raise InvalidReviewError(
                "The new map point is over 50 km from the old one. Check the latitude and"
                " longitude aren't swapped."
            )

    def _place_item(self, place: Place, last: Review | None) -> Item:
        item = _item(
            place_ref(place.slug),
            ItemType(place.kind),
            place.canonical_name,
            place.parent.canonical_name
            if place.kind == PlaceKind.ATTRACTION and place.parent
            else place.region.name,
            last,
        )
        item.hidden = place.hidden
        if last is None and place.verification_status == VerificationStatus.VERIFIED:
            item.status = ItemStatus.CONFIRMED
        return item

    def _drive_item(self, ref: str, drive: Drive, last: Review | None) -> Item:
        title = f"{drive.start_name} to {drive.end_name}"
        return _item(ref, ItemType.DRIVE, title, drive.category, last)

    def _stop_item(
        self,
        ref: str,
        name: str | None,
        subtype: str | None,
        last: Review | None,
        where: str | None = None,
    ) -> Item:
        label = (subtype or "stop").replace("_", " ").capitalize()
        title = name or f"{label} (no name)"
        subtitle = " · ".join(x for x in (label, where) if x)
        return _item(ref, ItemType.STOP, title, subtitle, last)


def _item(
    ref: str, item_type: ItemType, title: str, subtitle: str | None, last: Review | None
) -> Item:
    return Item(
        ref=ref,
        type=item_type,
        title=title,
        subtitle=subtitle,
        status=ItemStatus(last.outcome) if last else ItemStatus.OPEN,
        reviewer=last.reviewer if last else None,
        reviewed_at=last.created_at if last else None,
    )
