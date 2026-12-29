"""Loading and finding stops in PostGIS. The line runs east along the equator."""

from collections.abc import Iterator
from dataclasses import replace
from datetime import date

import pytest
from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session

from safarnama_api.persistence.models import DataSource, RouteStop
from safarnama_api.routing.types import Point
from safarnama_api.stops.load import SOURCE_KEY, SuspiciousExtractionError, replace_stops
from safarnama_api.stops.nearby import find_nearby
from safarnama_api.stops.osm import Extraction
from safarnama_api.stops.types import OsmStop, StopKind

from .helpers import load_fixture, migrated_engine

pytestmark = pytest.mark.integration

# One degree of longitude at the equator is about 111 km.
LINE = [Point(0, lon / 100) for lon in range(101)]
ROUTE_METERS = 120_000
ALL = set(StopKind)


def _stop(key: str, kind: StopKind, lat: float, lon: float) -> OsmStop:
    return OsmStop(key, kind, "example", f"Stop {key}", None, None, {}, Point(lat, lon))


STOPS = [
    _stop("node/1", StopKind.FUEL, 0.001, 0.75),
    _stop("node/2", StopKind.FOOD, 0.001, 0.25),
    _stop("node/3", StopKind.STAY, 0.03, 0.5),  # about 3.3 km from the line
    _stop("node/4", StopKind.TOWN, 0, 0.5),
    _stop("node/5", StopKind.VIEWPOINT, 5, 5),
    _stop("node/6", StopKind.REST_AREA, 5, 5),
    _stop("node/7", StopKind.ATTRACTION, 5, 5),
]


@pytest.fixture(scope="module")
def engine(test_db_url: str) -> Iterator[Engine]:
    with migrated_engine(test_db_url) as eng:
        load_fixture(eng)
        yield eng


@pytest.fixture
def session(engine: Engine) -> Iterator[Session]:
    """Every test is rolled back."""
    with Session(engine) as s:
        replace_stops(s, Extraction(list(STOPS)), date(2026, 12, 1))
        yield s
        s.rollback()


def _refs(session: Session, distance: int = 1000, **options: object) -> list[str]:
    options = {"kinds": ALL, "route_meters": ROUTE_METERS, **options}
    found = find_nearby(session, LINE, max_distance_meters=distance, **options)  # type: ignore[arg-type]
    return [s.ref for s in found]


def test_stops_come_back_in_travel_order(session: Session) -> None:
    assert _refs(session) == ["osm:node/2", "osm:node/4", "osm:node/1"]


def test_distance_and_kind_limits(session: Session) -> None:
    assert "osm:node/3" in _refs(session, 4000)
    assert _refs(session, kinds={StopKind.FUEL}) == ["osm:node/1"]
    assert _refs(session, kinds=set()) == []


def test_distances_are_reported(session: Session) -> None:
    fuel = find_nearby(
        session,
        LINE,
        route_meters=ROUTE_METERS,
        kinds={StopKind.FUEL},
        max_distance_meters=1000,
    )[0]
    assert fuel.meters_from_route == pytest.approx(111, abs=2)
    assert fuel.meters_along_route == pytest.approx(90_000, abs=100)


def test_our_own_attractions_are_included_unless_fictional(session: Session) -> None:
    kinds = {StopKind.ATTRACTION}
    assert _refs(session, 15_000, kinds=kinds) == []
    refs = _refs(session, 15_000, kinds=kinds, include_synthetic=True)
    assert set(refs) == {"place:fictional-lake-a1", "place:fictional-fort-a2"}


def test_same_wikidata_entry_appears_once(session: Session) -> None:
    twins = [
        replace(_stop(f"node/{n}", StopKind.ATTRACTION, 0, 0.4), wikidata_id="Q1") for n in (8, 9)
    ]
    replace_stops(session, Extraction([*STOPS, *twins]), date(2026, 12, 1))
    assert _refs(session, kinds={StopKind.ATTRACTION}) == ["osm:node/8"]


def test_reload_replaces_stops_and_updates_the_date(session: Session) -> None:
    moved = [replace(s, name="New name") for s in STOPS if s.osm_key != "node/4"]
    moved.append(replace(_stop("node/40", StopKind.TOWN, 0, 0.5), name="New name"))
    replace_stops(session, Extraction(moved), date(2026, 12, 9))
    assert set(session.scalars(select(RouteStop.name))) == {"New name"}
    assert session.scalar(select(func.count()).select_from(RouteStop)) == len(moved)
    assert session.get(RouteStop, "node/4") is None
    sources = session.scalars(select(DataSource).where(DataSource.key == SOURCE_KEY)).all()
    assert [s.accessed_at for s in sources] == [date(2026, 12, 9)]
    assert sources[0].license == "ODbL-1.0"


def test_incomplete_data_does_not_replace_good_data(session: Session) -> None:
    with pytest.raises(SuspiciousExtractionError, match="no stops of kind"):
        replace_stops(session, Extraction(STOPS[1:3]), date(2026, 12, 9))
    many = [_stop(f"node/{n}", StopKind.FUEL, 0, 0) for n in range(100, 120)]
    replace_stops(session, Extraction([*STOPS, *many]), date(2026, 12, 9))
    with pytest.raises(SuspiciousExtractionError, match="only 7 stops"):
        replace_stops(session, Extraction(list(STOPS)), date(2026, 12, 10))
    assert session.scalar(select(func.count()).select_from(RouteStop)) == 27


@pytest.mark.parametrize("distance", [0, 20_001])
def test_unreasonable_distances_are_refused(session: Session, distance: int) -> None:
    with pytest.raises(ValueError, match="distance"):
        _refs(session, distance)
