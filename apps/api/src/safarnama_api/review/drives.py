"""`safarnama-drives`: calculate the drives our team checks, and store them.

Needs the routing engine. The API only reads the result, so it can run without one. Run it
again after a map update, or after map points were corrected.
"""

import argparse
import sys
from dataclasses import dataclass
from datetime import UTC, datetime
from itertools import pairwise
from pathlib import Path

import yaml
from geoalchemy2 import Geometry
from sqlalchemy import cast, create_engine, delete, func, select
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, joinedload

from safarnama_api.config import get_settings
from safarnama_api.persistence.models import DataChange, Drive, Place
from safarnama_api.review.apply import drive_ref
from safarnama_api.routing.report import ReportConfig
from safarnama_api.routing.service import plan_route
from safarnama_api.routing.types import Point, ResolvedLeg, RouteProvider, UnresolvedReason
from safarnama_api.routing.valhalla import ValhallaProvider

MAIN, TO_ATTRACTION, ADDED = "Main route", "To an attraction", "Added by our team"


class DrivesNotReadyError(Exception):
    """The stored drives were left as they are."""


@dataclass(frozen=True)
class End:
    name: str
    point: Point


def _wanted(
    session: Session, config: ReportConfig, include_synthetic: bool
) -> dict[str, tuple[End, End, str]]:
    """Our sample journeys leg by leg, then each destination to its attractions."""
    location = cast(Place.location, Geometry)
    rows = session.execute(
        select(Place, func.ST_Y(location), func.ST_X(location))
        .options(joinedload(Place.parent))
        .where(Place.location.is_not(None), Place.is_synthetic.in_([False, include_synthetic]))
        .order_by(Place.canonical_name, Place.slug)
    ).all()
    # Points without a source only exist to test drives that must fail.
    ends = {
        slug: End(p.name, Point(p.lat, p.lon))
        for slug, p in config.points.items()
        if p.source is not None
    }
    ends |= {place.slug: End(place.canonical_name, Point(lat, lon)) for place, lat, lon in rows}
    pairs = [(a, b, MAIN) for j in config.journeys for a, b in pairwise(j)]
    pairs += [
        (place.parent.slug, place.slug, TO_ATTRACTION)
        for place, _, _ in rows
        if place.parent is not None
    ]
    return {
        drive_ref(a, b): (ends[a], ends[b], category)
        for a, b, category in pairs
        if a in ends and b in ends and ends[a].point != ends[b].point
    } | _added(session, ends)


def _added(session: Session, ends: dict[str, End]) -> dict[str, tuple[End, End, str]]:
    """Drives that our team added. An end that is one of our places uses its newest point."""
    rows = session.scalars(select(DataChange).where(DataChange.ref.startswith("drive:")))
    found = {}
    for change in rows:
        start, end = (
            ends.get(e["slug"]) or End(e["name"], Point(e["lat"], e["lon"]))
            for e in (change.values["start"], change.values["end"])
        )
        found[change.ref] = (start, end, ADDED)
    return found


def _wkt(point: Point) -> str:
    return f"SRID=4326;POINT({point.lon} {point.lat})"


def calculate_drive(
    provider: RouteProvider,
    ref: str,
    start: End,
    end: End,
    category: str,
    position: int,
    *,
    max_road_gap_meters: int,
    now: datetime,
) -> Drive:
    """The engine's answer, or the reason why it has none. The caller stores it."""
    route = plan_route(
        provider, [start.point, end.point], max_road_gap_meters=max_road_gap_meters, now=now
    )
    leg = route.legs[0]
    drive = Drive(
        ref=ref,
        position=position,
        category=category,
        start_name=start.name,
        end_name=end.name,
        start_location=_wkt(start.point),
        end_location=_wkt(end.point),
        map_date=route.provenance.engine.map_data_date,
        calculated_at=now,
    )
    if isinstance(leg, ResolvedLeg):
        drive.distance_meters = leg.path.distance_meters
        drive.duration_seconds = leg.path.duration_seconds
        points = ",".join(f"{p.lon} {p.lat}" for p in leg.path.line)
        drive.line = f"SRID=4326;LINESTRING({points})"
    else:
        drive.reason = leg.reason
    return drive


def replace_drives(
    session: Session,
    provider: RouteProvider,
    config: ReportConfig,
    *,
    max_road_gap_meters: int,
    now: datetime,
    include_synthetic: bool = False,
) -> list[Drive]:
    """Replaces all stored drives. Reviews are kept: they refer to a drive by its ends."""
    drives = [
        calculate_drive(
            provider,
            ref,
            start,
            end,
            category,
            position,
            max_road_gap_meters=max_road_gap_meters,
            now=now,
        )
        for position, (ref, (start, end, category)) in enumerate(
            _wanted(session, config, include_synthetic).items()
        )
    ]
    if any(d.reason == UnresolvedReason.ROUTING_UNAVAILABLE for d in drives):
        raise DrivesNotReadyError("the routing engine isn't running: try `make routing-up`")
    if not drives:
        raise DrivesNotReadyError("there are no places yet: run `make data-load` first")
    session.execute(delete(Drive))
    session.add_all(drives)
    session.flush()
    return drives


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="safarnama-drives")
    parser.add_argument("--config", type=Path, required=True)
    args = parser.parse_args(argv)
    settings = get_settings()
    if settings.database_url is None:
        print("SAFARNAMA_DATABASE_URL is not set", file=sys.stderr)
        return 1
    url = make_url(settings.database_url.get_secret_value()).set(drivername="postgresql+psycopg")
    print(f"database: {url.host}/{url.database}")
    config = ReportConfig.model_validate(yaml.safe_load(args.config.read_text()))
    provider = ValhallaProvider(
        str(settings.routing_url) if settings.routing_url else None,
        timeout_seconds=settings.routing_timeout_seconds,
        map_data_date=settings.routing_map_date,
    )
    engine = create_engine(url)
    try:
        with Session(engine) as session, session.begin():
            drives = replace_drives(
                session,
                provider,
                config,
                max_road_gap_meters=settings.routing_max_road_gap_meters,
                now=datetime.now(UTC),
            )
            no_road = sum(d.reason is not None for d in drives)
            print(f"stored {len(drives)} drives, {no_road} of them without a road")
    except DrivesNotReadyError as exc:
        print(f"nothing changed: {exc}", file=sys.stderr)
        return 1
    finally:
        provider.close()
        engine.dispose()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
