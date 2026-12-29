"""Planning over the fictional fixture with a pretend routing engine."""

import math
from collections.abc import Iterator
from datetime import UTC, date, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import Engine, select
from sqlalchemy.orm import Session

from safarnama_api.api.routes.journeys import get_service
from safarnama_api.config import Settings
from safarnama_api.journey.service import JourneyService
from safarnama_api.persistence.models import Place, Review
from safarnama_api.review.apply import apply_to_place
from safarnama_api.routing.types import (
    DrivenPath,
    EngineInfo,
    Point,
    RoutingError,
    UnresolvedReason,
)
from safarnama_api.stops.load import replace_stops
from safarnama_api.stops.osm import Extraction
from safarnama_api.stops.types import OsmStop, StopKind

from ..conftest import make_client
from .helpers import load_fixture, migrated_engine

pytestmark = pytest.mark.integration

A, B = "place:fictional-town-a", "place:fictional-town-b"
NOW = datetime(2026, 12, 29, tzinfo=UTC)


class PretendRoads:
    """Straight roads, 300 km and 5 hours each, whatever the real distance is."""

    def __init__(self) -> None:
        self.failure: UnresolvedReason | None = None
        self.hard_to_reach: set[tuple[float, float]] = set()
        self.by_distance = False

    def drive(self, start: Point, end: Point) -> DrivenPath:
        if self.failure:
            raise RoutingError(self.failure)
        line = tuple(
            Point(
                start.lat + (end.lat - start.lat) * k / 100,
                start.lon + (end.lon - start.lon) * k / 100,
            )
            for k in range(101)
        )
        if self.by_distance:
            away = math.dist((start.lat, start.lon), (end.lat, end.lon))
            return DrivenPath(300_000, round(away * 10_000), line)
        return DrivenPath(300_000, 5 * 3600, line)

    def detour_seconds(self, before: Point, stop: Point, after: Point) -> int | None:
        return 3600 if (stop.lat, stop.lon) in self.hard_to_reach else 120

    def info(self) -> EngineInfo:
        return EngineInfo("pretend", "1", "made up", date(2026, 12, 1))


def _between(fraction: float) -> Point:
    """On the straight road from town A (0.1, 0.1) to town B (-0.2, 0.3)."""
    return Point(0.1 - 0.3 * fraction, 0.1 + 0.2 * fraction)


def _osm(key: str, kind: StopKind, fraction: float) -> OsmStop:
    return OsmStop(key, kind, "example", f"Stop {key}", None, None, {}, _between(fraction))


STOPS = [
    _osm("node/1", StopKind.FOOD, 1 / 3),
    _osm("node/2", StopKind.FOOD, 0.35),
    _osm("node/3", StopKind.REST_AREA, 2 / 3),
    _osm("node/4", StopKind.FUEL, 0.5),
    _osm("node/5", StopKind.VIEWPOINT, 0.4),
    _osm("node/6", StopKind.STAY, 1.01),
    _osm("node/7", StopKind.TOWN, 0.01),
    _osm("node/8", StopKind.ATTRACTION, 0.6),
]


@pytest.fixture(scope="module")
def engine(test_db_url: str) -> Iterator[Engine]:
    with migrated_engine(test_db_url) as eng:
        load_fixture(eng)
        with Session(eng) as s, s.begin():
            replace_stops(s, Extraction(list(STOPS)), date(2026, 12, 1))
        yield eng


@pytest.fixture
def session(engine: Engine) -> Iterator[Session]:
    with Session(engine) as s:
        yield s
        s.rollback()


@pytest.fixture
def roads() -> PretendRoads:
    return PretendRoads()


@pytest.fixture
def client(session: Session, roads: PretendRoads, test_db_url: str) -> Iterator[TestClient]:
    settings = Settings(environment="test", database_url=SecretStr(test_db_url))
    regions = frozenset({"fictional-region-beta"})
    with make_client(settings) as c:
        c.app.dependency_overrides[get_service] = lambda: JourneyService(  # type: ignore[attr-defined]
            session, roads, NOW, 1000, True, mountain_regions=regions
        )
        yield c


def _plan(client: TestClient, *stops: dict[str, Any], **options: Any) -> Any:
    body = {"stops": list(stops) or [{"ref": A}, {"ref": B}], **options}
    response = client.post("/journeys/plan", json=body)
    assert response.status_code == 200, response.text
    return response.json()


def _warnings(plan: Any) -> list[str]:
    return [w["type"] for w in plan["warnings"]]


def _review(session: Session, ref: str, outcome: str = "confirmed", **facts: Any) -> None:
    session.add(
        Review(ref=ref, outcome=outcome, basis="visited", reviewer="T", facts=facts, created_at=NOW)
    )
    session.flush()


DRIVE = "drive:fictional-town-a:fictional-town-b"


def test_route_with_breaks_fuel_and_sights(client: TestClient) -> None:
    plan = _plan(client)
    (leg,) = plan["legs"]
    assert plan["totals"] == {
        "distance_meters": 300_000,
        "drive_minutes": 300,
        "time_basis": "estimate",
    }
    assert len(leg["line"]) == 101
    assert leg["line"][0] == [0.1, 0.1]
    breaks = [(b["purpose"], [o["ref"] for o in b["options"]]) for b in leg["breaks"]]
    assert breaks == [
        ("rest", ["osm:node/1", "osm:node/2"]),
        ("fuel", ["osm:node/4"]),
        ("rest", ["osm:node/3"]),
    ]
    assert leg["breaks"][0]["options"][0]["detour_minutes"] == 2
    assert [s["ref"] for s in leg["sights"]] == ["osm:node/5", "osm:node/8"]
    assert plan["source"]["map_source"] == "made up"


def test_a_direct_journey_has_breaks_but_no_sights(client: TestClient) -> None:
    (leg,) = _plan(client, style="direct")["legs"]
    assert leg["breaks"] and not leg["sights"]


def test_stops_that_are_hard_to_reach_are_not_suggested(
    client: TestClient, roads: PretendRoads
) -> None:
    roads.hard_to_reach = {(s.point.lat, s.point.lon) for s in STOPS}
    (leg,) = _plan(client)["legs"]
    assert (leg["breaks"], leg["sights"]) == ([], [])


def test_overnight_stops_list_stays_and_attractions(client: TestClient) -> None:
    start, end = _plan(client)["stops"]
    assert (start["stays"], start["attractions"]) == ([], [])
    assert [s["ref"] for s in end["stays"]] == ["osm:node/6"]
    assert "place:fictional-meadow-b1" in [a["ref"] for a in end["attractions"]]
    start = _plan(client, {"ref": A, "nights": 1}, {"ref": B})["stops"][0]
    assert "place:fictional-lake-a1" in [a["ref"] for a in start["attractions"]]


@pytest.mark.parametrize("reason", list(UnresolvedReason))
def test_a_missing_leg_has_a_reason_and_no_numbers(
    client: TestClient, roads: PretendRoads, reason: UnresolvedReason
) -> None:
    roads.failure = reason
    plan = _plan(client)
    (leg,) = plan["legs"]
    assert leg["reason"] == reason.value
    assert leg["distance_meters"] is leg["drive_minutes"] is plan["totals"] is None
    assert leg["line"] == leg["breaks"] == leg["sights"] == []


def test_confirmed_drive_times_win_in_both_directions(client: TestClient, session: Session) -> None:
    assert "mountain_estimate" in _warnings(_plan(client))
    _review(session, DRIVE, access="jeep", drive_minutes=420)
    for stops in ([{"ref": A}, {"ref": B}], [{"ref": B}, {"ref": A}]):
        plan = _plan(client, *stops)
        assert plan["totals"]["drive_minutes"] == 420
        assert plan["totals"]["time_basis"] == "confirmed"
        assert "jeep_needed" in _warnings(plan)
        assert "mountain_estimate" not in _warnings(plan)


def test_a_road_our_team_ruled_out_is_not_a_route(client: TestClient, session: Session) -> None:
    _review(session, DRIVE, access="no_road")
    plan = _plan(client)
    assert plan["legs"][0]["reason"] == "no_road_confirmed"
    assert plan["totals"] is None


def test_a_reported_problem_warns_and_drops_the_confirmed_time(
    client: TestClient, session: Session, roads: PretendRoads
) -> None:
    _review(session, DRIVE, access="car", drive_minutes=420)
    _review(session, DRIVE, "problem")
    plan = _plan(client)
    assert plan["totals"]["drive_minutes"] == 300
    assert "drive_problem" in _warnings(plan)
    roads.failure = UnresolvedReason.NO_ROUTE
    assert _warnings(_plan(client)) == ["drive_problem"]


def test_mountain_passes(client: TestClient, session: Session) -> None:
    place = session.scalars(select(Place).where(Place.slug == "fictional-fort-a2")).one()
    place.category = "mountain pass"
    place.location = "SRID=4326;POINT(0.2 -0.05)"  # halfway along the road
    session.flush()
    session.expire_all()

    def passes(**options: Any) -> list[Any]:
        return [w for w in _plan(client, **options)["warnings"] if w["type"].startswith("pass_")]

    (warning,) = passes(month=7)
    assert (warning["type"], warning["place_name"]) == ("pass_not_confirmed", place.canonical_name)

    ref = "place:fictional-fort-a2"
    _review(session, ref, season_start=6, season_end=10)
    reviews = list(session.scalars(select(Review).where(Review.ref == ref)))
    apply_to_place(session, place, reviews)
    session.expire_all()
    assert passes(month=7) == []
    assert passes(month=12)[0]["type"] == "pass_out_of_season"
    assert passes()[0]["type"] == "pass_seasonal"
    assert passes()[0]["seasons"] == [{"start_month": 6, "end_month": 10}]


def test_long_stretches_without_fuel(client: TestClient) -> None:
    gaps = [w for w in _plan(client)["warnings"] if w["type"] == "no_fuel_listed"]
    assert [(round(g["from_meters"], -4), round(g["to_meters"], -4)) for g in gaps] == [
        (0, 150_000),
        (150_000, 300_000),
    ]


def test_long_days_are_split_by_nights(client: TestClient) -> None:
    there_and_back = [{"ref": A}, {"ref": B}, {"ref": A}]
    long_days = [w for w in _plan(client, *there_and_back)["warnings"] if w["type"] == "long_day"]
    assert [(w["leg"], w["drive_minutes"]) for w in long_days] == [(0, 600)]
    there_and_back[1]["nights"] = 1
    assert "long_day" not in _warnings(_plan(client, *there_and_back))


@pytest.mark.parametrize("ref", ["place:nowhere", "osm:node/999", "place:fictional-pass-a3"])
def test_unknown_stops_are_refused(client: TestClient, ref: str) -> None:
    response = client.post("/journeys/plan", json={"stops": [{"ref": A}, {"ref": ref}]})
    assert (response.status_code, response.json()["detail"]) == (422, "unknown_stop")


def test_a_town_from_the_map_can_be_a_stop(client: TestClient) -> None:
    plan = _plan(client, {"ref": "osm:node/7"}, {"ref": B})
    assert plan["stops"][0]["kind"] == "town"


def test_fictional_places_are_hidden_from_travellers(engine: Engine, test_db_url: str) -> None:
    with make_client(Settings(environment="test", database_url=SecretStr(test_db_url))) as c:
        response = c.post("/journeys/plan", json={"stops": [{"ref": A}, {"ref": B}]})
        assert response.status_code == 422


def _add(client: TestClient, ref: str, *stops: dict[str, Any]) -> Any:
    return client.post("/journeys/add", json={"journey": {"stops": list(stops)}, "ref": ref})


def test_a_new_stop_goes_where_it_adds_the_least_driving(
    client: TestClient, roads: PretendRoads
) -> None:
    roads.by_distance = True
    # Attraction 8 is 0.6 of the way: after the food stop at a third, before the end.
    stops = [{"ref": A}, {"ref": "osm:node/1", "nights": 1}, {"ref": B, "nights": 2}]
    added = _add(client, "osm:node/8", *stops).json()
    assert added["index"] == 2
    assert [(s["ref"], s["nights"]) for s in added["journey"]["stops"]] == [
        (A, 0),
        ("osm:node/1", 1),
        ("osm:node/8", 0),
        (B, 2),
    ]
    assert _add(client, "osm:node/7", *stops).json()["index"] == 1


def test_a_new_stop_without_a_road_leaves_the_leg_unresolved(
    client: TestClient, roads: PretendRoads
) -> None:
    roads.failure = UnresolvedReason.NO_ROUTE
    added = _add(client, "osm:node/8", {"ref": A}, {"ref": B}).json()
    assert added["index"] == 1
    assert added["journey"]["totals"] is None
    assert [leg["reason"] for leg in added["journey"]["legs"]] == ["no_route", "no_route"]


@pytest.mark.parametrize("ref", [A, "place:nowhere", "nonsense"])
def test_rejects_a_stop_that_cannot_be_added(client: TestClient, ref: str) -> None:
    assert _add(client, ref, {"ref": A}, {"ref": B}).status_code == 422


def test_a_full_journey_takes_no_more_stops(client: TestClient) -> None:
    stops = [{"ref": r} for r in (A, B)] * 5
    assert _add(client, "osm:node/8", *stops).status_code == 422


def test_our_destinations_near_the_road_are_ideas_for_stops(client: TestClient) -> None:
    # Node 7 is next to town A.
    (leg,) = _plan(client, {"ref": "osm:node/7"}, {"ref": "osm:node/8"})["legs"]
    assert [d["ref"] for d in leg["destinations"]] == [A]
    (leg,) = _plan(client)["legs"]
    assert leg["destinations"] == []
