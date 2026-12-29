"""Journeys in made-up accounts."""

from collections.abc import Iterator
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import Engine, delete, func, select
from sqlalchemy.orm import Session

from safarnama_api.api.routes.review import get_account
from safarnama_api.config import Settings
from safarnama_api.domain.vocabulary import Role
from safarnama_api.persistence.models import Reviewer, Trip
from safarnama_api.trips import service

from ..conftest import make_client
from .helpers import migrated_engine

pytestmark = pytest.mark.integration


@pytest.fixture(scope="module")
def engine(test_db_url: str) -> Iterator[Engine]:
    with migrated_engine(test_db_url) as eng:
        yield eng


@pytest.fixture
def people(engine: Engine) -> Iterator[list[Reviewer]]:
    with Session(engine, expire_on_commit=False) as s, s.begin():
        both = [
            Reviewer(
                email=f"{n}@example.org", name=n, role=Role.USER, active=True, failed_attempts=0
            )
            for n in ("ann", "bob")
        ]
        s.add_all(both)
    yield both
    with Session(engine) as s, s.begin():
        s.execute(delete(Reviewer))


@pytest.fixture
def client(people: list[Reviewer], test_db_url: str) -> Iterator[TestClient]:
    settings = Settings(environment="test", database_url=SecretStr(test_db_url))
    with make_client(settings) as c:
        _as(c, people[0])
        yield c


def _as(client: TestClient, person: Reviewer) -> None:
    client.app.dependency_overrides[get_account] = lambda: person  # type: ignore[attr-defined]


def _body(end: str = "gamma", nights: int = 1) -> dict[str, Any]:
    return {
        "journey": {
            "stops": [{"ref": "osm:node/1"}, {"ref": f"place:{end}", "nights": nights}],
            "style": "direct",
        },
        "preview": {
            "stops": [
                {"name": "Alpha", "position": [74.3, 31.5]},
                {"name": end.title(), "position": [74.6, 36.3]},
            ],
            "lines": [[[74.3, 31.5], [74.6, 36.3]]],
        },
    }


def _keep(client: TestClient, **body: Any) -> Any:
    response = client.post("/trips", json=_body(**body))
    assert response.status_code == 200, response.text
    return response.json()


def test_a_planned_journey_is_kept_once_and_can_be_saved(client: TestClient) -> None:
    trip = _keep(client)
    assert (trip["title"], trip["saved"], trip["name"]) == ("Alpha to Gamma", False, None)
    assert trip["journey"]["stops"][1] == {"ref": "place:gamma", "nights": 1}
    assert _keep(client)["id"] == trip["id"]
    saved = client.patch(f"/trips/{trip['id']}", json={"saved": True}).json()
    assert saved["saved"] is True
    # Planning it again opens the saved one instead of adding a recent one.
    assert _keep(client)["id"] == trip["id"]
    assert [t["saved"] for t in client.get("/trips").json()] == [True]


def test_an_edit_changes_the_same_trip_and_keeps_its_name(client: TestClient) -> None:
    trip = _keep(client)
    url = f"/trips/{trip['id']}"
    client.patch(url, json={"saved": True, "name": "  Summer  "})
    edited = client.put(url, json=_body(end="delta", nights=3)).json()
    assert (edited["name"], edited["title"], edited["saved"]) == ("Summer", "Alpha to Delta", True)
    assert client.get(url).json() == edited
    assert client.patch(url, json={"name": None}).json()["name"] is None
    assert client.patch(url, json={"name": " "}).status_code == 422
    assert len(client.get("/trips").json()) == 1


def test_a_copy_is_separate_from_the_first_one(client: TestClient) -> None:
    trip = _keep(client)
    copy = client.post(f"/trips/{trip['id']}/copy").json()
    assert (copy["name"], copy["saved"]) == ("Copy of Alpha to Gamma", True)
    assert client.delete(f"/trips/{trip['id']}").status_code == 204
    assert [t["id"] for t in client.get("/trips").json()] == [copy["id"]]


def test_only_recent_journeys_make_room_for_new_ones(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(service, "MAX_RECENT", 2)
    first = _keep(client, end="one")
    client.patch(f"/trips/{first['id']}", json={"saved": True})
    for end in ("two", "three", "four"):
        _keep(client, end=end)
    titles = [t["title"] for t in client.get("/trips").json()]
    assert titles == ["Alpha to Four", "Alpha to Three", "Alpha to One"]


def test_saving_stops_at_the_limit(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(service, "MAX_SAVED", 1)
    one, two = _keep(client, end="one"), _keep(client, end="two")
    assert client.patch(f"/trips/{one['id']}", json={"saved": True}).status_code == 200
    full = client.patch(f"/trips/{two['id']}", json={"saved": True})
    assert (full.status_code, full.json()["detail"]) == (409, "too_many_trips")
    assert client.post(f"/trips/{one['id']}/copy").status_code == 409


def test_nobody_reaches_someone_elses_trips(
    client: TestClient, people: list[Reviewer], engine: Engine
) -> None:
    url = f"/trips/{_keep(client)['id']}"
    _as(client, people[1])
    assert client.get("/trips").json() == []
    answers = [
        client.get(url),
        client.put(url, json=_body()),
        client.patch(url, json={"saved": True}),
        client.post(f"{url}/copy"),
        client.delete(url),
        client.get(f"/trips/{uuid4()}"),
    ]
    assert {a.status_code for a in answers} == {404}
    # The same journey in two accounts stays two trips.
    _keep(client)
    with Session(engine) as s:
        assert s.scalar(select(func.count()).select_from(Trip)) == 2


def test_trips_need_an_account(client: TestClient) -> None:
    client.app.dependency_overrides.pop(get_account)  # type: ignore[attr-defined]
    assert client.get("/trips").status_code == 401
    assert client.post("/trips", json=_body()).status_code == 401


def test_a_preview_must_match_and_stay_small(client: TestClient) -> None:
    other = _body()
    other["preview"]["stops"].append({"name": "Extra", "position": [0, 0]})
    long = _body()
    long["preview"]["lines"] = [[[74.3, 31.5]] * 61]
    away = _body()
    away["preview"]["lines"] = [[[374.3, 31.5]]]
    assert {client.post("/trips", json=b).status_code for b in (other, long, away)} == {422}


def test_trips_go_with_the_account(
    client: TestClient, people: list[Reviewer], engine: Engine
) -> None:
    _keep(client)
    with Session(engine) as s, s.begin():
        s.execute(delete(Reviewer).where(Reviewer.id == people[0].id))
    with Session(engine) as s:
        assert s.scalar(select(func.count()).select_from(Trip)) == 0
