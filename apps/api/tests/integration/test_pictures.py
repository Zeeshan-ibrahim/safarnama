"""Pictures of made-up places, kept in a pretend store."""

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import Engine, delete
from sqlalchemy.orm import Session

from safarnama_api.api.routes import pictures as routes
from safarnama_api.api.routes.review import get_reviewer
from safarnama_api.config import Settings
from safarnama_api.persistence.models import PlacePicture, Reviewer
from safarnama_api.pictures.service import MAX_PER_PLACE
from safarnama_api.pictures.store import CloudinaryStore, StoreError

from ..conftest import make_client
from .helpers import load_fixture, migrated_engine

pytestmark = pytest.mark.integration

TOWN, LAKE = "fictional-town-a", "fictional-lake-a1"
JPEG = b"\xff\xd8\xff made up"


class MemoryStore:
    def __init__(self) -> None:
        self.files: dict[str, bytes] = {}
        self.works = True

    def save(self, key: str, jpeg: bytes) -> None:
        if not self.works:
            raise StoreError
        self.files[key] = jpeg

    def delete(self, key: str) -> None:
        if not self.works:
            raise StoreError
        self.files.pop(key, None)

    def url(self, key: str, width: int) -> str:
        return f"https://pictures.example/{width}/{key}"


@pytest.fixture(scope="module")
def engine(test_db_url: str) -> Iterator[Engine]:
    with migrated_engine(test_db_url) as eng:
        load_fixture(eng)
        yield eng


@pytest.fixture
def store() -> MemoryStore:
    return MemoryStore()


@pytest.fixture
def client(
    engine: Engine, test_db_url: str, store: MemoryStore, monkeypatch: pytest.MonkeyPatch
) -> Iterator[TestClient]:
    settings = Settings(
        environment="test",
        database_url=SecretStr(test_db_url),
        include_synthetic_data=True,
        review_enabled=True,
        cloudinary_url=SecretStr("cloudinary://1:made-up@made-up"),
    )
    # The public pages read the same store.
    for name in ("save", "delete", "url"):
        monkeypatch.setattr(CloudinaryStore, name, lambda _self, *a, n=name: getattr(store, n)(*a))
    with Session(engine, expire_on_commit=False) as s, s.begin():
        person = Reviewer(email="p@example.org", name="Person", active=True, failed_attempts=0)
        s.add(person)
    with make_client(settings) as c:
        c.app.dependency_overrides[get_reviewer] = lambda: person  # type: ignore[attr-defined]
        yield c
    with Session(engine) as s, s.begin():
        s.execute(delete(PlacePicture))
        s.execute(delete(Reviewer))


def _add(client: TestClient, alt: str = "The lake", place: str = LAKE, body: bytes = JPEG) -> Any:
    return client.post(
        "/review/pictures",
        params={"place": place, "alt": alt},
        content=body,
        headers={"content-type": "image/jpeg"},
    )


def _public(client: TestClient) -> list[str]:
    town = client.get(f"/destinations/{TOWN}").json()
    return [p["alt"] for a in town["attractions"] if a["slug"] == LAKE for p in a["pictures"]]


def test_travellers_see_pictures_with_the_main_one_first(
    client: TestClient, store: MemoryStore, engine: Engine
) -> None:
    for alt in ("One", " Two ", "Three"):
        assert _add(client, alt).status_code == 204
    held = client.get("/review/pictures", params={"place": LAKE}).json()
    assert [p["alt"] for p in held] == _public(client) == ["One", "Two", "Three"]
    assert held[0]["small"].startswith(f"https://pictures.example/640/safarnama/places/{LAKE}/")
    assert held[0]["uploader"] == "Person"
    assert "uploader" not in client.get(f"/destinations/{TOWN}").text

    assert client.post(f"/review/pictures/{held[2]['id']}/main").status_code == 204
    assert _public(client) == ["Three", "One", "Two"]
    load_fixture(engine)  # loading the data files again keeps them
    assert _public(client) == ["Three", "One", "Two"]

    assert client.delete(f"/review/pictures/{held[0]['id']}").status_code == 204
    assert _public(client) == ["Three", "Two"]
    assert len(store.files) == 2
    assert client.delete(f"/review/pictures/{held[0]['id']}").status_code == 404


def test_what_is_refused(
    client: TestClient, store: MemoryStore, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert _add(client, body=b"<svg onload=alert(1)>").status_code == 415
    assert _add(client, alt="  ").status_code == 422
    assert _add(client, place="nowhere").status_code == 404
    text = client.post("/review/pictures", params={"place": LAKE, "alt": "x"}, content=JPEG)
    assert text.status_code == 415
    monkeypatch.setattr(routes, "MAX_BYTES", 5)
    assert _add(client).status_code == 413
    assert store.files == {}


def test_a_place_can_only_have_so_many(client: TestClient) -> None:
    codes = [_add(client).status_code for _ in range(MAX_PER_PLACE + 1)]
    assert codes == [204] * MAX_PER_PLACE + [409]


def test_nothing_changes_when_the_store_fails(client: TestClient, store: MemoryStore) -> None:
    _add(client)
    store.works = False
    assert _add(client).json()["detail"] == "picture_store_failed"
    held = client.get("/review/pictures", params={"place": LAKE}).json()
    assert client.delete(f"/review/pictures/{held[0]['id']}").status_code == 502
    assert _public(client) == ["The lake"]


def test_without_a_store_places_have_no_pictures(client: TestClient) -> None:
    _add(client)
    overrides = client.app.dependency_overrides  # type: ignore[attr-defined]
    overrides[routes.get_store] = lambda: None
    response = client.get("/review/pictures", params={"place": LAKE})
    assert (response.status_code, response.json()["detail"]) == (409, "pictures_not_set_up")
