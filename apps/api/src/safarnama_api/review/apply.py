"""Turns saved reviews into the data the app uses.

Reviews are the lasting record. Import files know nothing about them, so they are applied
again after every load.
"""

from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from geoalchemy2 import Geometry
from sqlalchemy import cast, delete, func, select
from sqlalchemy.orm import Session

from safarnama_api.domain.vocabulary import (
    Confidence,
    DataType,
    ReviewOutcome,
    SourceType,
    VerificationStatus,
)
from safarnama_api.persistence.models import DataSource, Place, Review, SeasonalWindow
from safarnama_api.review.schemas import Access, Facts
from safarnama_api.routing.types import Point, straight_line_meters

SOURCE_KEY = "safarnama-team"


def place_ref(slug: str) -> str:
    return f"place:{slug}"


def drive_ref(start: str, end: str) -> str:
    return f"drive:{start}:{end}"


def combined_facts(reviews: Sequence[Review]) -> Facts:
    """Later answers replace earlier ones. A blank leaves the earlier answer alone."""
    merged: dict[str, Any] = {}
    for review in reviews:
        if review.outcome != ReviewOutcome.CONFIRMED:
            continue
        if "season_start" in review.facts:
            merged.pop("season_note", None)
        if review.facts.get("access") == Access.NO_ROAD:
            merged.pop("drive_minutes", None)
        merged |= review.facts
    return Facts.model_validate(merged)


def coordinates(session: Session, place: Place) -> Point | None:
    point = cast(Place.location, Geometry)
    row = session.execute(
        select(func.ST_Y(point), func.ST_X(point)).where(
            Place.id == place.id, Place.location.is_not(None)
        )
    ).one_or_none()
    return None if row is None else Point(row[0], row[1])


def _team_source(session: Session) -> DataSource:
    source = session.scalar(select(DataSource).where(DataSource.key == SOURCE_KEY))
    if source is None:
        source = DataSource(
            key=SOURCE_KEY, name="Checked by the Safarnama team", source_type=SourceType.OTHER
        )
        session.add(source)
        session.flush()
    return source


def apply_to_place(session: Session, place: Place, reviews: Sequence[Review]) -> None:
    """`reviews` are all of this place's reviews, oldest first."""
    if not reviews:
        return
    last = reviews[-1]
    confirmed = last.outcome == ReviewOutcome.CONFIRMED
    place.verification_status = (
        VerificationStatus.VERIFIED if confirmed else VerificationStatus.UNVERIFIED
    )
    place.verified_at = last.created_at if confirmed else None

    # An unchanged value keeps its original source, so credits stay correct.
    facts = combined_facts(reviews)
    if facts.lat is not None and facts.lon is not None:
        new, old = Point(facts.lat, facts.lon), coordinates(session, place)
        if old is None or straight_line_meters(old, new) > 1:
            place.location = f"SRID=4326;POINT({new.lon} {new.lat})"
            place.location_source_id = _team_source(session).id
    visit = (facts.visit_min_minutes, facts.visit_max_minutes)
    if visit[0] is not None and visit != (
        place.visit_duration_min_minutes,
        place.visit_duration_max_minutes,
    ):
        place.visit_duration_min_minutes, place.visit_duration_max_minutes = visit
        place.visit_duration_source_id = _team_source(session).id
    if facts.season_start is not None and facts.season_end is not None:
        _apply_season(session, place, facts, reviews)
    session.flush()


def _apply_season(session: Session, place: Place, facts: Facts, reviews: Sequence[Review]) -> None:
    held = session.execute(
        select(
            SeasonalWindow.start_month, SeasonalWindow.end_month, SeasonalWindow.access_note
        ).where(SeasonalWindow.place_id == place.id)
    ).all()
    if [tuple(w) for w in held] == [(facts.season_start, facts.season_end, facts.season_note)]:
        return
    checked = [r for r in reviews if "season_start" in r.facts][-1]
    session.execute(delete(SeasonalWindow).where(SeasonalWindow.place_id == place.id))
    session.add(
        SeasonalWindow(
            place_id=place.id,
            start_month=facts.season_start,
            end_month=facts.season_end,
            access_note=facts.season_note,
            source_id=_team_source(session).id,
            data_type=DataType.SEASONAL_ACCESS,
            verified_at=checked.created_at,
            confidence=Confidence.UNKNOWN,
            verification_status=VerificationStatus.VERIFIED,
            is_synthetic=place.is_synthetic,
        )
    )


def apply_all_places(session: Session) -> int:
    """Run after a data load, which resets places to what the files say."""
    grouped: dict[str, list[Review]] = defaultdict(list)
    for review in session.scalars(
        select(Review).where(Review.ref.startswith("place:")).order_by(Review.id)
    ):
        grouped[review.ref.removeprefix("place:")].append(review)
    places = session.scalars(select(Place).where(Place.slug.in_(grouped))).all()
    for place in places:
        apply_to_place(session, place, grouped[place.slug])
    return len(places)


@dataclass(frozen=True)
class DriveCheck:
    """Our team's newest answer about a drive."""

    problem: bool  # something is wrong, so earlier answers can't be relied on
    access: Access | None = None
    drive_minutes: int | None = None


def drive_checks(session: Session) -> dict[tuple[str, str], DriveCheck]:
    """Checked drives, by (from, to). Prefer these to the engine's times."""
    grouped: dict[str, list[Review]] = defaultdict(list)
    for review in session.scalars(
        select(Review).where(Review.ref.startswith("drive:")).order_by(Review.id)
    ):
        grouped[review.ref].append(review)
    out: dict[tuple[str, str], DriveCheck] = {}
    for ref, reviews in grouped.items():
        _, start, end = ref.split(":")
        if reviews[-1].outcome == ReviewOutcome.PROBLEM:
            out[start, end] = DriveCheck(problem=True)
        else:
            facts = combined_facts(reviews)
            out[start, end] = DriveCheck(False, facts.access, facts.drive_minutes)
    return out
