"""Replaces the stored stops with a new extraction, in the caller's transaction."""

from collections import Counter
from datetime import date

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from safarnama_api.domain.vocabulary import SourceType
from safarnama_api.persistence.models import DataSource, RouteStop
from safarnama_api.stops.osm import Extraction
from safarnama_api.stops.types import StopKind

SOURCE_KEY = "openstreetmap-pakistan"
_BATCH = 1000
# Charging stations are too rare to expect.
_REQUIRED = set(StopKind) - {StopKind.CHARGING}


class SuspiciousExtractionError(Exception):
    """The new data looks incomplete, so the stored stops were left alone."""


def check(extraction: Extraction, stored: int) -> None:
    counts = Counter(stop.kind for stop in extraction.stops)
    missing = sorted(_REQUIRED - set(counts))
    if missing:
        raise SuspiciousExtractionError(f"no stops of kind: {', '.join(missing)}")
    if len(extraction.stops) * 2 < stored:
        raise SuspiciousExtractionError(
            f"only {len(extraction.stops)} stops, but {stored} are stored"
        )


def replace_stops(session: Session, extraction: Extraction, map_date: date) -> None:
    check(extraction, session.scalar(select(func.count()).select_from(RouteStop)) or 0)
    source = session.scalar(select(DataSource).where(DataSource.key == SOURCE_KEY))
    if source is None:
        source = DataSource(
            key=SOURCE_KEY,
            name="OpenStreetMap contributors, packaged by Geofabrik",
            source_type=SourceType.OPEN_DATA.value,
            url="https://www.openstreetmap.org/copyright",
            license="ODbL-1.0",
        )
        session.add(source)
    source.accessed_at = map_date
    session.flush()

    rows = [
        {
            "osm_key": s.osm_key,
            "kind": s.kind.value,
            "subtype": s.subtype,
            "name": s.name,
            "local_name": s.local_name,
            "wikidata_id": s.wikidata_id,
            "details": dict(s.details),
            "location": f"SRID=4326;POINT({s.point.lon} {s.point.lat})",
            "source_id": source.id,
        }
        for s in extraction.stops
    ]
    session.execute(delete(RouteStop))
    for start in range(0, len(rows), _BATCH):
        session.execute(insert(RouteStop), rows[start : start + _BATCH])
