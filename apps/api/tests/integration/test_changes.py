"""Adding and editing places and drives. All places and people here are made up."""

from collections.abc import Iterator
from datetime import UTC, date, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import Engine, delete, select
from sqlalchemy.orm import Session

from safarnama_api.api.routes.changes import get_engine
from safarnama_api.api.routes.review import get_reviewer
from safarnama_api.config import Settings
from safarnama_api.persistence.models import (
    DataChange,
    Drive,
    Place,
    Region,
    Review,
    Reviewer,
    SeasonalWindow,
)
from safarnama_api.review.changes import slugify
from safarnama_api.review.drives import replace_drives
from safarnama_api.routing.report import ReportConfig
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

TOWN = "fictional-town-a"


class StraightRoads:
    works = True

    def drive(self, start: Point, end: Point) -> DrivenPath:
        if not self.works:
            raise RoutingError(UnresolvedReason.ROUTING_UNAVAILABLE)
        return DrivenPath(5000, 600, (start, end))

    def info(self) -> EngineInfo:
        return EngineInfo("pretend", "1", "made up", None)


@pytest.fixture(scope="module")
def engine(test_db_url: str) -> Iterator[Engine]:
    town = OsmStop("node/1", StopKind.TOWN, "city", "Madeupabad", None, None, {}, Point(31, 71))
    same = OsmStop("node/2", StopKind.TOWN, "town", "Madeupabad", None, None, {}, Point(33, 72))
    others = [  # the loader refuses a map without every kind of stop
        OsmStop(f"node/{n}", kind, "example", f"Stop {n}", None, None, {}, Point(1, 1))
        for n, kind in enumerate(StopKind, start=10)
        if kind not in (StopKind.TOWN, StopKind.CHARGING)
    ]
    with migrated_engine(test_db_url) as eng:
        with Session(eng) as s, s.begin():
            replace_stops(s, Extraction([town, same, *others]), date(2026, 12, 1))
        yield eng


@pytest.fixture
def roads() -> StraightRoads:
    return StraightRoads()


@pytest.fixture
def client(engine: Engine, test_db_url: str, roads: StraightRoads) -> Iterator[TestClient]:
    load_fixture(engine)
    settings = Settings(
        environment="test",
        database_url=SecretStr(test_db_url),
        include_synthetic_data=True,
        review_enabled=True,
    )
    with Session(engine, expire_on_commit=False) as s, s.begin():
        editor = Reviewer(email="e@example.org", name="Editor", active=True, failed_attempts=0)
        s.add(editor)
    with make_client(settings) as c:
        overrides = c.app.dependency_overrides  # type: ignore[attr-defined]
        overrides[get_reviewer] = lambda: editor
        overrides[get_engine] = lambda: roads
        yield c
    with Session(engine) as s, s.begin():
        for model in (Review, DataChange, Drive, SeasonalWindow, Reviewer):
            s.execute(delete(model))
        s.execute(delete(Place).where(Place.kind == "attraction"))
        s.execute(delete(Place))
        s.execute(delete(Region))


def _post(client: TestClient, path: str, expect: int, body: dict[str, Any]) -> Any:
    response = client.post(f"/review/{path}", json=body)
    assert response.status_code == expect, response.text
    return None if expect == 204 else response.json()


def _add(client: TestClient, expect: int = 200, **change: Any) -> Any:
    body = {
        "kind": "attraction",
        "name": "Made-up Falls",
        "aliases": ["Falls"],
        "category": " Waterfall ",
        "parent": TOWN,
        "lat": 35.1,
        "lon": 74.2,
        "basis": "visited",
    }
    result = _post(client, "places", expect, {**body, **change})
    return result["ref"] if expect == 200 else result["detail"]


def _edit(client: TestClient, ref: str, expect: int = 204, **change: Any) -> Any:
    held = client.get("/review/place", params={"ref": ref}).json()
    keys = ("ref", "name", "aliases", "category", "parent", "region")
    body = {**{k: held[k] for k in keys}, "basis": "visited", **change}
    result = _post(client, "place", expect, body)
    return result and result["detail"]


def _attractions(client: TestClient, town: str = TOWN) -> dict[str, Any]:
    found = client.get(f"/destinations/{town}").json()["attractions"]
    return {a["slug"]: a for a in found}


def _snapshot(client: TestClient, ref: str) -> Any:
    held = client.get("/review/place", params={"ref": ref}).json()
    item = client.get("/review/item", params={"ref": ref}).json()
    return held, item["facts"], item["item"]["status"]


def test_a_new_attraction_is_live_checked_and_has_a_drive(client: TestClient) -> None:
    ref = _add(client)
    assert ref == "place:made-up-falls"
    falls = _attractions(client)["made-up-falls"]
    assert (falls["category"], falls["aliases"]) == ("waterfall", ["Falls"])
    assert falls["location"]["lat"] == pytest.approx(35.1)
    assert falls["provenance"]["verification_status"] == "verified"
    items = {i["ref"]: i for i in client.get("/review/items").json()}
    assert items[ref]["status"] == "confirmed"
    assert items[f"drive:{TOWN}:made-up-falls"]["status"] == "open"
    found = client.get("/places/search", params={"q": "made-up falls"}).json()
    assert found[0]["ref"] == ref


def test_the_first_visit_time_of_a_place_can_be_saved(client: TestClient) -> None:
    facts = {"visit_min_minutes": 30, "visit_max_minutes": 60}
    body = {"ref": _add(client), "outcome": "confirmed", "basis": "visited", "facts": facts}
    _post(client, "item", 204, body)
    assert _attractions(client)["made-up-falls"]["visit_duration"]["min_minutes"] == 30


def test_a_new_destination_can_bring_a_new_region(client: TestClient, engine: Engine) -> None:
    region = {"name": "Made-up Valley", "mountainous": True}
    ref = _add(client, kind="destination", name="New Town", parent=None, new_region=region)
    page = client.get("/destinations/new-town").json()
    # Our team can add a region, but only the owner says that it is supported.
    assert page["region"]["name"] == "Made-up Valley"
    assert page["region"]["coverage_status"] == "unsupported"
    _add(client, name="New Lake", parent="new-town")
    assert "already" in _add(
        client, 422, kind="destination", name="Other", parent=None, new_region=region
    )
    with Session(engine) as s:
        assert s.scalar(select(Region.mountainous).where(Region.slug == "made-up-valley"))
    # Moving a destination takes its attractions along.
    _edit(client, ref, region="fictional-region-beta")
    with Session(engine) as s:
        lake = s.scalars(select(Place).where(Place.slug == "new-lake")).one()
        assert lake.region.slug == "fictional-region-beta"


def test_additions_and_edits_survive_a_load_and_a_new_database(
    client: TestClient, engine: Engine
) -> None:
    town = _add(
        client,
        kind="destination",
        name="New Town",
        parent=None,
        new_region={"name": "Made-up Valley", "mountainous": True},
    )
    falls = _add(client, parent="new-town")
    lake = "place:fictional-lake-a1"
    _edit(client, lake, name="Better Name", aliases=[], category="glacier")
    refs = (town, falls, lake)
    before = [_snapshot(client, ref) for ref in refs]
    assert before[2][0]["name"] == "Better Name"

    load_fixture(engine)
    assert [_snapshot(client, ref) for ref in refs] == before

    with Session(engine) as s, s.begin():  # as after `make db-reset` and restoring a backup
        s.execute(delete(SeasonalWindow))
        s.execute(delete(Place).where(Place.kind == "attraction"))
        s.execute(delete(Place))
        s.execute(delete(Region))
    load_fixture(engine)
    assert [_snapshot(client, ref) for ref in refs] == before


def test_an_edit_does_not_confirm_a_place(client: TestClient) -> None:
    ref = "place:fictional-fort-a2"
    _edit(client, ref, name="Renamed Fort", note="Local spelling")
    assert _snapshot(client, ref)[2] == "open"
    change = client.get("/review/place", params={"ref": ref}).json()["history"][0]
    assert change["values"] == {"name": "Renamed Fort"}
    assert (change["editor"], change["note"]) == ("Editor", "Local spelling")
    assert "haven't changed" in _edit(client, ref, 422)


def test_hiding_takes_a_place_out_of_the_app(client: TestClient) -> None:
    ref = _add(client)

    def hide(who: str, hidden: bool, expect: int = 204) -> Any:
        body = {"ref": who, "hidden": hidden, "note": "Not a real place"}
        return _post(client, "place/visibility", expect, body)

    assert "attractions first" in hide(f"place:{TOWN}", True, 422)["detail"]
    hide(ref, True)
    assert "made-up-falls" not in _attractions(client)
    assert client.get("/places/lookup", params={"ref": ref}).json() == []
    items = {i["ref"]: i for i in client.get("/review/items").json()}
    assert items[ref]["hidden"]  # our team still sees it
    assert "hidden at the moment" in _add(client, 422)
    hide(ref, False)
    assert "made-up-falls" in _attractions(client)
    assert (
        client.post("/review/place/visibility", json={"ref": ref, "hidden": True}).status_code
        == 422
    )


def test_a_new_drive_can_be_timed(client: TestClient, engine: Engine) -> None:
    ref = _post(client, "drives", 200, {"start": "osm:node/1", "end": f"place:{TOWN}"})["ref"]
    assert ref == f"drive:madeupabad:{TOWN}"
    back = _post(client, "drives", 422, {"start": f"place:{TOWN}", "end": "osm:node/1"})
    assert "already in the list" in back["detail"]
    # The town's name is taken, and this is a different town.
    other = _post(client, "drives", 200, {"start": "osm:node/2", "end": f"place:{TOWN}"})["ref"]
    assert other == f"drive:madeupabad-node-2:{TOWN}"
    # A known town keeps its name in a second drive.
    far = _post(client, "drives", 200, {"start": "osm:node/1", "end": "osm:node/2"})["ref"]
    assert far == "drive:madeupabad:madeupabad-node-2"

    answer = {"ref": ref, "outcome": "confirmed", "basis": "visited"}
    _post(client, "item", 204, {**answer, "facts": {"access": "car", "drive_minutes": 95}})

    with Session(engine) as s, s.begin():  # `make drives-load` keeps them
        replace_drives(
            s,
            StraightRoads(),
            ReportConfig(points={}, journeys=[[TOWN]]),
            max_road_gap_meters=1000,
            now=datetime.now(UTC),
            include_synthetic=True,
        )
    items = {i["ref"]: i for i in client.get("/review/items").json()}
    assert items[ref]["status"] == "confirmed"
    assert {other, far} <= set(items)


def test_adding_works_without_a_routing_engine(client: TestClient, roads: StraightRoads) -> None:
    roads.works = False
    _add(client)
    ref = f"drive:{TOWN}:made-up-falls"
    detail = client.get("/review/item", params={"ref": ref}).json()
    assert detail["estimate"]["reason"] == "routing_unavailable"


def test_what_is_refused(client: TestClient, engine: Engine) -> None:
    assert "isn't in Pakistan" in str(_add(client, 422, lat=74.2, lon=35.1))
    assert "Google Maps" in str(_add(client, 422, source_url="https://maps.app.goo.gl/x"))
    assert "Add the link" in str(_add(client, 422, basis="online"))
    assert "destination" in _add(client, 422, parent="nowhere")
    assert "region" in _add(client, 422, kind="destination", parent=None, region="nowhere")
    assert "English" in _add(client, 422, name="آبشار")
    assert "already in this region" in _add(client, 422, name="fictional lake A1")
    same = {"start": f"place:{TOWN}", "end": f"place:{TOWN}"}
    assert "two different" in _post(client, "drives", 422, same)["detail"]
    for end in ("place:nowhere", "osm:node/9", "nonsense"):
        _post(client, "drives", 404, {"start": f"place:{TOWN}", "end": end})
    with Session(engine) as s:
        assert s.scalars(select(DataChange)).all() == []


def test_slugs() -> None:
    assert slugify(" Naltar  Valley (Upper)") == "naltar-valley-upper"
    assert slugify("Café Lake") == "cafe-lake"
    assert slugify("آبشار") == ""
