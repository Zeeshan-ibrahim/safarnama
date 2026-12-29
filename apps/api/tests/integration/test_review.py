"""Reviewing the fictional fixture, through the API and a pretend routing engine."""

from collections.abc import Iterator
from datetime import UTC, date, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import Engine, delete, select
from sqlalchemy.orm import Session

from safarnama_api.api.routes.review import get_reviewer, get_service
from safarnama_api.config import Settings
from safarnama_api.persistence.models import Drive, Review, Reviewer
from safarnama_api.review.apply import DriveCheck, drive_checks
from safarnama_api.review.drives import DrivesNotReadyError, replace_drives
from safarnama_api.review.schemas import Access
from safarnama_api.review.service import NoRouteError, ReviewService
from safarnama_api.routing.report import ReportConfig
from safarnama_api.routing.types import (
    DrivenPath,
    EngineInfo,
    Point,
    RouteProvider,
    RoutingError,
    UnresolvedReason,
)
from safarnama_api.stops.load import replace_stops
from safarnama_api.stops.nearby import find_nearby
from safarnama_api.stops.osm import Extraction
from safarnama_api.stops.types import OsmStop, StopKind

from ..conftest import make_client
from .helpers import load_fixture, migrated_engine

pytestmark = pytest.mark.integration

TOWN, LAKE = "place:fictional-town-a", "place:fictional-lake-a1"
FORT = "place:fictional-fort-a2"
DRIVE = "drive:fictional-town-a:fictional-fort-a2"


class StraightRoads:
    def drive(self, start: Point, end: Point) -> DrivenPath:
        return DrivenPath(5000, 600, (start, end))

    def info(self) -> EngineInfo:
        return EngineInfo("pretend", "1", "made up", None)


def _stops() -> list[OsmStop]:
    kinds = [k for k in StopKind if k is not StopKind.CHARGING]
    return [
        OsmStop(f"node/{n}", k, "example", f"Stop {n}", None, None, {}, Point(0.1, 0.1))
        for n, k in enumerate(kinds, start=1)
    ]


def _store_drives(session: Session, provider: RouteProvider, synthetic: bool = True) -> int:
    journey = ["fictional-town-a", "fictional-town-b"]
    drives = replace_drives(
        session,
        provider,
        ReportConfig(points={}, journeys=[journey]),
        max_road_gap_meters=1000,
        now=datetime.now(UTC),
        include_synthetic=synthetic,
    )
    return len(drives)


@pytest.fixture(scope="module")
def engine(test_db_url: str) -> Iterator[Engine]:
    with migrated_engine(test_db_url) as eng:
        load_fixture(eng)
        with Session(eng) as s, s.begin():
            replace_stops(s, Extraction(_stops()), date(2026, 12, 1))
            _store_drives(s, StraightRoads())
        yield eng


@pytest.fixture
def client(engine: Engine, test_db_url: str) -> Iterator[TestClient]:
    def service() -> Iterator[ReviewService]:
        with Session(engine) as session:
            yield ReviewService(session, datetime.now(UTC), True)

    settings = Settings(
        environment="test",
        database_url=SecretStr(test_db_url),
        include_synthetic_data=True,
        review_enabled=True,
    )
    with Session(engine, expire_on_commit=False) as s, s.begin():
        tester = Reviewer(email="tester@example.org", name="Tester", active=True, failed_attempts=0)
        s.add(tester)
    with make_client(settings) as c:
        overrides = c.app.dependency_overrides  # type: ignore[attr-defined]
        overrides[get_service] = service
        overrides[get_reviewer] = lambda: tester
        yield c
    with Session(engine) as s, s.begin():
        s.execute(delete(Review))
        s.execute(delete(Reviewer))
    load_fixture(engine)


def _save(client: TestClient, ref: str, expect: int = 204, **change: Any) -> Any:
    body = {"ref": ref, "outcome": "confirmed", "basis": "visited"}
    response = client.post("/review/item", json={**body, **change})
    assert response.status_code == expect, response.text
    return None if expect == 204 else response.json()["detail"]


def _detail(client: TestClient, ref: str) -> Any:
    response = client.get("/review/item", params={"ref": ref})
    assert response.status_code == 200, response.text
    return response.json()


def _public(client: TestClient, slug: str) -> Any:
    town = client.get("/destinations/fictional-town-a").json()
    return next(a for a in town["attractions"] if a["slug"] == slug)


def test_lists_places_and_drives_with_their_status(client: TestClient) -> None:
    items = {i["ref"]: i for i in client.get("/review/items").json()}
    assert items[TOWN]["status"] == "confirmed"  # verified in the file
    assert (items[FORT]["status"], items[FORT]["type"]) == ("open", "attraction")
    assert items[DRIVE]["title"].count(" to ") == 1
    assert "drive:fictional-town-a:fictional-town-b" in items
    # No map point, so there is no drive to check.
    assert not any("fictional-pass-a3" in ref for ref in items if ref.startswith("drive:"))


def test_confirming_updates_what_travellers_get(client: TestClient) -> None:
    _save(
        client,
        FORT,
        facts={
            "lat": 0.095,
            "lon": 0.131,
            "visit_min_minutes": 30,
            "visit_max_minutes": 60,
            "season_start": 4,
            "season_end": 10,
        },
    )
    fort = _public(client, "fictional-fort-a2")
    assert fort["provenance"]["verification_status"] == "verified"
    assert (fort["location"]["lat"], fort["location"]["lon"]) == (0.095, 0.131)
    assert fort["location"]["source"]["name"] == "Checked by the Safarnama team"
    assert fort["visit_duration"]["max_minutes"] == 60
    assert [w["start_month"] for w in fort["seasonal_windows"]] == [4]
    assert "Tester" not in str(fort)


def test_unchanged_values_keep_their_original_source(client: TestClient) -> None:
    facts = _detail(client, FORT)["facts"]
    _save(client, FORT, facts=facts)
    fort = _public(client, "fictional-fort-a2")
    for part in (fort["location"], fort["visit_duration"]):
        assert part["source"]["name"] != "Checked by the Safarnama team"


def test_reviews_survive_a_data_load(client: TestClient, engine: Engine) -> None:
    _save(client, FORT, facts={"visit_min_minutes": 30, "visit_max_minutes": 60})
    _save(client, FORT, facts={"season_start": 4, "season_end": 10})
    before = _public(client, "fictional-fort-a2")
    load_fixture(engine)
    after = _public(client, "fictional-fort-a2")
    assert after == before
    assert after["visit_duration"]["min_minutes"] == 30


def test_a_problem_undoes_the_confirmation_and_keeps_history(client: TestClient) -> None:
    _save(client, LAKE, outcome="problem", note="Path is closed")
    assert _public(client, "fictional-lake-a1")["provenance"]["verified_at"] is None
    _save(client, LAKE)
    detail = _detail(client, LAKE)
    assert detail["item"]["status"] == "confirmed"
    assert [h["outcome"] for h in detail["history"]] == ["confirmed", "problem"]
    assert {h["reviewer"] for h in detail["history"]} == {"Tester"}


def test_drive_times(client: TestClient, engine: Engine) -> None:
    assert _detail(client, DRIVE)["estimate"]["distance_meters"] == 5000
    assert "how people get there" in _save(client, DRIVE, 422)
    assert "drive time" in _save(client, DRIVE, 422, facts={"access": "jeep"})
    _save(client, DRIVE, facts={"access": "jeep", "drive_minutes": 45})
    key = ("fictional-town-a", "fictional-fort-a2")
    with Session(engine) as s:
        assert drive_checks(s) == {key: DriveCheck(False, Access.JEEP, 45)}
    _save(client, DRIVE, facts={"access": "no_road"})
    with Session(engine) as s:
        assert drive_checks(s) == {key: DriveCheck(False, Access.NO_ROAD, None)}
    _save(client, DRIVE, outcome="problem", note="Bridge is out")
    with Session(engine) as s:
        assert drive_checks(s) == {key: DriveCheck(problem=True)}


def test_a_closed_stop_is_no_longer_suggested(client: TestClient, engine: Engine) -> None:
    query = {"drive": DRIVE, "kind": "fuel"}
    ref = "osm:node/1"
    assert [i["ref"] for i in client.get("/review/stops", params=query).json()] == [ref]

    def suggested() -> list[str]:
        with Session(engine) as s:
            found = find_nearby(
                s,
                [Point(0.1, 0.1), Point(0.09, 0.13)],
                route_meters=5000,
                kinds={StopKind.FUEL},
                max_distance_meters=1000,
            )
        return [x.ref for x in found]

    assert suggested() == [ref]
    _save(client, ref, outcome="problem", note="Closed")
    assert suggested() == []
    listed = client.get("/review/stops", params=query).json()
    assert [i["status"] for i in listed] == ["problem"]  # reviewers can still undo it
    _save(client, ref)
    assert suggested() == [ref]


def test_answers_that_do_not_fit_are_refused(client: TestClient, engine: Engine) -> None:
    assert "50 km" in _save(client, FORT, 422, facts={"lat": 30, "lon": 0.1})
    visit = {"visit_min_minutes": 5, "visit_max_minutes": 9}
    assert "Not used" in _save(client, TOWN, 422, facts=visit)
    assert "Not used" in _save(client, "osm:node/1", 422, facts={"lat": 0.1, "lon": 0.1})
    for ref in ("place:nowhere", "drive:a:b", "osm:node/999", "nonsense"):
        assert _save(client, ref, 404) == "item_not_found"
        assert client.get("/review/item", params={"ref": ref}).status_code == 404
    with Session(engine) as s:
        assert s.scalars(select(Review)).all() == []


def test_other_websites_cannot_post_a_review(client: TestClient) -> None:
    """A page can send text without asking the browser first, but not JSON."""
    response = client.post("/review/item", content="{}", headers={"content-type": "text/plain"})
    assert response.status_code == 422


class NoRoads(StraightRoads):
    def __init__(self, reason: UnresolvedReason) -> None:
        self.reason = reason

    def drive(self, start: Point, end: Point) -> DrivenPath:
        raise RoutingError(self.reason)


def test_a_drive_without_a_road(engine: Engine) -> None:
    with Session(engine) as s:
        _store_drives(s, NoRoads(UnresolvedReason.NO_ROUTE))
        service = ReviewService(s, datetime.now(UTC), True)
        estimate = service.detail(DRIVE).estimate
        assert estimate and (estimate.reason, estimate.distance_meters) == ("no_route", None)
        with pytest.raises(NoRouteError):
            service.stops(DRIVE, StopKind.FUEL)
        s.rollback()


def test_stored_drives_are_kept_when_they_cannot_be_recalculated(engine: Engine) -> None:
    with Session(engine) as s:
        before = len(s.scalars(select(Drive)).all())
        with pytest.raises(DrivesNotReadyError, match="isn't running"):
            _store_drives(s, NoRoads(UnresolvedReason.ROUTING_UNAVAILABLE))
        with pytest.raises(DrivesNotReadyError, match="no places"):
            _store_drives(s, StraightRoads(), synthetic=False)
        assert len(s.scalars(select(Drive)).all()) == before > 0
