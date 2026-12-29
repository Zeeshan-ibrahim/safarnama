"""Sign-up requests, approval and roles. All people here are made up."""

from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import Engine, delete, func, select
from sqlalchemy.orm import Session

from safarnama_api.config import Settings
from safarnama_api.domain.vocabulary import Role
from safarnama_api.persistence.models import Reviewer
from safarnama_api.review import auth

from ..conftest import make_client
from .helpers import migrated_engine

pytestmark = pytest.mark.integration

PASSWORD = "a made-up test phrase"  # noqa: S105


@pytest.fixture(scope="module")
def engine(test_db_url: str) -> Iterator[Engine]:
    with migrated_engine(test_db_url) as eng:
        yield eng


@pytest.fixture
def client(engine: Engine, test_db_url: str) -> Iterator[TestClient]:
    settings = Settings(
        environment="test", database_url=SecretStr(test_db_url), review_enabled=True
    )
    with make_client(settings) as c:
        yield c
    with Session(engine) as s, s.begin():
        s.execute(delete(Reviewer))


@pytest.fixture
def admin(engine: Engine) -> dict[str, str]:
    now = datetime.now(UTC)
    with Session(engine) as s, s.begin():
        link = auth.invite(s, email="boss@example.org", name="Boss", now=now, role=Role.ADMIN)
        token = auth.accept_invite(s, token=link, password=PASSWORD, now=now)
    return {"Authorization": f"Bearer {token}"}


def _sign_up(client: TestClient, email: str = "new@example.org", **change: str) -> Any:
    body = {"name": "New Person", "email": email, "password": PASSWORD, **change}
    return client.post("/review/sign-up", json=body)


def _sign_in(client: TestClient, email: str = "new@example.org", password: str = PASSWORD) -> Any:
    return client.post("/review/sign-in", json={"email": email, "password": password})


def _headers(client: TestClient, email: str = "new@example.org") -> dict[str, str]:
    return {"Authorization": f"Bearer {_sign_in(client, email).json()['token']}"}


def _person(client: TestClient, admin: dict[str, str], email: str = "new@example.org") -> Any:
    people = client.get("/review/team", headers=admin).json()
    return next((p for p in people if p["email"] == email), None)


def _do(
    client: TestClient, who: dict[str, str], person: str, action: str, role: str | None = None
) -> Any:
    body = {"role": role} if role else None
    return client.post(f"/review/team/{person}/{action}", headers=who, json=body)


def test_a_request_waits_for_an_admin_and_then_works(
    client: TestClient, admin: dict[str, str]
) -> None:
    assert _sign_up(client, " New@Example.org ").status_code == 204
    waiting = _sign_in(client)
    assert (waiting.status_code, waiting.json()["detail"]) == (403, "waiting_for_approval")
    # Someone without the password learns nothing.
    assert _sign_in(client, "new@example.org", "wrong").json()["detail"] == "sign_in_failed"

    person = _person(client, admin)
    assert (person["status"], person["role"], person["answers"]) == ("waiting", "user", 0)
    assert _do(client, admin, person["id"], "approve", "user").status_code == 204
    assert _do(client, admin, person["id"], "approve", "admin").json()["detail"] == "not_waiting"

    headers = _headers(client)
    assert client.get("/review/me", headers=headers).json()["role"] == "user"
    assert _person(client, admin)["last_sign_in_at"]


def test_each_role_can_only_do_its_own_work(client: TestClient, admin: dict[str, str]) -> None:
    _sign_up(client)
    person = _person(client, admin)["id"]
    _do(client, admin, person, "approve", "user")
    headers = _headers(client)
    # The role is read on every request, so a change works without signing in again.
    for role, items, team in (("user", 403, 403), ("reviewer", 200, 403), ("admin", 200, 200)):
        assert _do(client, admin, person, "role", role).status_code == 204
        assert client.get("/review/items", headers=headers).status_code == items
        assert client.get("/review/team", headers=headers).status_code == team


def test_only_admins_can_change_people(client: TestClient, admin: dict[str, str]) -> None:
    _sign_up(client)
    person = _person(client, admin)["id"]
    _do(client, admin, person, "approve", "reviewer")
    reviewer = _headers(client)
    paths = client.get("/openapi.json").json()["paths"]
    found = [(m, p) for p, ms in paths.items() if p.startswith("/review/team") for m in ms]
    assert len(found) >= 8
    for method, path in found:
        response = client.request(
            method, path.replace("{person_id}", person), headers=reviewer, json={"role": "admin"}
        )
        assert (response.status_code, response.json()["detail"]) == (403, "not_allowed")


def test_a_declined_request_is_forgotten(client: TestClient, admin: dict[str, str]) -> None:
    _sign_up(client)
    person = _person(client, admin)["id"]
    assert _do(client, admin, person, "decline").status_code == 204
    assert _person(client, admin) is None
    assert _sign_in(client).json()["detail"] == "sign_in_failed"
    assert _do(client, admin, person, "decline").status_code == 404
    assert _sign_up(client).status_code == 204


def test_blocking_signs_out_and_unblocking_brings_the_account_back(
    client: TestClient, admin: dict[str, str]
) -> None:
    _sign_up(client)
    person = _person(client, admin)["id"]
    _do(client, admin, person, "approve", "reviewer")
    headers = _headers(client)
    assert _do(client, admin, person, "decline").json()["detail"] == "not_waiting"
    assert _do(client, admin, person, "block").status_code == 204
    assert client.get("/review/me", headers=headers).status_code == 401
    assert _sign_in(client).status_code == 401
    assert _do(client, admin, person, "link").json()["detail"] == "not_active"
    assert _do(client, admin, person, "unblock").status_code == 204
    assert _sign_in(client).status_code == 200


def test_invites_and_new_links(client: TestClient, admin: dict[str, str]) -> None:
    body = {"name": "Helper", "email": "Helper@example.org", "role": "reviewer"}
    link = client.post("/review/team", headers=admin, json=body).json()["token"]
    person = _person(client, admin, "helper@example.org")
    assert (person["status"], person["role"]) == ("invited", "reviewer")
    again = client.post("/review/team", headers=admin, json=body)
    assert (again.status_code, again.json()["detail"]) == (409, "email_taken")

    used = {"token": link, "password": PASSWORD}
    assert client.post("/review/set-password", json=used).status_code == 200
    newer = _do(client, admin, person["id"], "link").json()["token"]
    assert _sign_in(client, "helper@example.org").status_code == 401  # the old password ended
    assert client.post("/review/set-password", json={**used, "token": newer}).status_code == 200


def test_admins_cannot_change_their_own_account(client: TestClient, admin: dict[str, str]) -> None:
    me = _person(client, admin, "boss@example.org")
    assert me["is_you"]
    for action in ("role", "block", "link", "decline"):
        response = _do(client, admin, me["id"], action, "user" if action == "role" else None)
        assert (response.status_code, response.json()["detail"]) == (409, "own_account")


def test_what_sign_up_refuses(client: TestClient, engine: Engine) -> None:
    assert _sign_up(client, **{"password": "short"}).status_code == 422
    assert _sign_up(client, "not-an-email").json()["detail"] == "not_valid"
    assert _sign_up(client, name="  ").json()["detail"] == "not_valid"
    assert (
        client.post(
            "/review/sign-up",
            json={"name": "A", "email": "a@example.org", "password": PASSWORD, "role": "admin"},
        ).status_code
        == 422
    )  # nobody chooses their own role
    assert _sign_up(client).status_code == 204
    assert _sign_up(client, "NEW@example.org").json()["detail"] == "email_taken"
    with Session(engine) as s:
        assert s.scalar(select(func.count()).select_from(Reviewer)) == 1


def test_sign_ups_are_limited(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(auth, "MAX_REQUESTS_PER_HOUR", 2)
    codes = [_sign_up(client, f"p{n}@example.org").status_code for n in range(3)]
    assert codes == [204, 204, 429]
