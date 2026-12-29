"""Finding places, and the first suggestion for a trip, over the fictional fixture."""

from collections.abc import Iterator
from datetime import date

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import Engine
from sqlalchemy.orm import Session

from safarnama_api.api.routes.journeys import get_service
from safarnama_api.config import Settings
from safarnama_api.journey.service import JourneyService
from safarnama_api.routing.types import UnresolvedReason
from safarnama_api.stops.load import replace_stops
from safarnama_api.stops.osm import Extraction
from safarnama_api.stops.types import OsmStop, StopKind

from ..conftest import make_client
from .helpers import load_fixture, migrated_engine
from .test_journeys import NOW, PretendRoads, _between

pytestmark = pytest.mark.integration

A, B = "place:fictional-town-a", "place:fictional-town-b"


def _town(key: str, subtype: str, name: str, fraction: float) -> OsmStop:
    return OsmStop(key, StopKind.TOWN, subtype, name, None, None, {}, _between(fraction))


STOPS = [
    _town("node/1", "city", "Halfway City", 0.5),
    _town("node/2", "town", "Halfway Village", 0.52),
    _town("node/3", "town", "Fictional Town A", 0.001),
    *(
        OsmStop(f"node/1{i}", StopKind.STAY, "hotel", f"Inn {i}", None, None, {}, _between(0.5))
        for i in range(3)
    ),
    # A map file always has every kind, so loading one without them is refused.
    *(
        OsmStop(f"node/2{i}", kind, "example", f"Other {i}", None, None, {}, _between(0.9))
        for i, kind in enumerate(StopKind)
        if kind not in (StopKind.TOWN, StopKind.STAY)
    ),
]


@pytest.fixture(scope="module")
def engine(test_db_url: str) -> Iterator[Engine]:
    with migrated_engine(test_db_url) as eng:
        load_fixture(eng)
        with Session(eng) as s, s.begin():
            replace_stops(s, Extraction(list(STOPS)), date(2026, 12, 1))
        yield eng


@pytest.fixture
def roads() -> PretendRoads:
    return PretendRoads()


@pytest.fixture
def client(engine: Engine, roads: PretendRoads, test_db_url: str) -> Iterator[TestClient]:
    settings = Settings(
        environment="test", database_url=SecretStr(test_db_url), include_synthetic_data=True
    )
    with Session(engine) as session, make_client(settings) as c:
        c.app.dependency_overrides[get_service] = lambda: JourneyService(  # type: ignore[attr-defined]
            session, roads, NOW, 1000, True
        )
        yield c


def test_search_finds_our_places_and_the_maps_towns_once(client: TestClient) -> None:
    found = client.get("/places/search", params={"q": "fictional town a"}).json()
    assert [(p["ref"], p["kind"], p["exact"]) for p in found] == [(A, "destination", True)]
    found = client.get("/places/search", params={"q": "halfway"}).json()
    assert [(p["ref"], p["near"]) for p in found] == [
        ("osm:node/1", None),
        ("osm:node/2", "Halfway City"),
    ]


def test_fictional_places_are_hidden_by_default(engine: Engine, test_db_url: str) -> None:
    settings = Settings(environment="test", database_url=SecretStr(test_db_url))
    with make_client(settings) as c:
        found = c.get("/places/search", params={"q": "fictional"}).json()
        assert [p["ref"] for p in found] == ["osm:node/3"]
        assert c.get("/places/lookup", params={"ref": A}).json() == []


def test_lookup_keeps_the_order_and_leaves_out_unknown_refs(client: TestClient) -> None:
    refs = ["osm:node/1", "place:nowhere", B]
    found = client.get("/places/lookup", params={"ref": refs}).json()
    assert [p["ref"] for p in found] == ["osm:node/1", B]


def test_nearest_town(client: TestClient) -> None:
    here = _between(0.5)
    found = client.post("/places/nearest", json={"lat": here.lat, "lon": here.lon})
    assert found.json()["name"] == "Halfway City"
    assert client.post("/places/nearest", json={"lat": 60, "lon": 60}).status_code == 404
    assert client.post("/places/nearest", json={"lat": 91, "lon": 0}).status_code == 422


def test_suggests_a_night_on_the_way(client: TestClient) -> None:
    # The pretend road takes 5 hours: too long for one day of exploring.
    trip = {"start": A, "destination": B}
    assert client.post("/journeys/suggest", json=trip).json() == {
        "reason": None,
        "stops": [
            {"ref": A, "nights": 0},
            {"ref": "osm:node/1", "nights": 1},
            {"ref": B, "nights": 2},
        ],
    }
    direct = client.post("/journeys/suggest", json={**trip, "style": "direct"}).json()
    assert [s["ref"] for s in direct["stops"]] == [A, B]


def test_says_why_there_is_no_suggestion(client: TestClient, roads: PretendRoads) -> None:
    roads.failure = UnresolvedReason.NO_ROUTE
    trip = {"start": A, "destination": B}
    assert client.post("/journeys/suggest", json=trip).json() == {"reason": "no_route", "stops": []}


@pytest.mark.parametrize("destination", [A, "place:nowhere", "nonsense"])
def test_rejects_trips_that_cannot_be_planned(client: TestClient, destination: str) -> None:
    trip = {"start": A, "destination": destination}
    assert client.post("/journeys/suggest", json=trip).status_code == 422
