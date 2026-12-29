"""Sign-up requests, approval and roles. All people here are made up."""

from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import Engine, delete, func, select
from sqlalchemy.exc import IntegrityError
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
    settings = Settings(environment="test", database_url=SecretStr(test_db_url))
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


@pytest.fixture
def owner(engine: Engine) -> dict[str, str]:
    """The superadmin."""
    now = datetime.now(UTC)
    with Session(engine) as s, s.begin():
        link = auth.make_superadmin(s, email="owner@example.org", name="Owner", now=now)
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
    assert _do(client, admin, person["id"], "approve").status_code == 204
    assert _do(client, admin, person["id"], "approve").json()["detail"] == "not_waiting"

    headers = _headers(client)
    assert client.get("/review/me", headers=headers).json()["role"] == "user"
    assert _person(client, admin)["last_sign_in_at"]


def test_each_role_can_only_do_its_own_work(
    client: TestClient, admin: dict[str, str], owner: dict[str, str]
) -> None:
    _sign_up(client)
    person = _person(client, admin)["id"]
    _do(client, admin, person, "approve")
    headers = _headers(client)
    # The role is read on every request, so a change works without signing in again.
    for role, items, team in (("user", 403, 403), ("reviewer", 200, 403), ("admin", 200, 200)):
        assert _do(client, owner, person, "role", role).status_code == 204
        assert client.get("/review/items", headers=headers).status_code == items
        assert client.get("/review/team", headers=headers).status_code == team


def test_only_admins_can_change_people(client: TestClient, admin: dict[str, str]) -> None:
    _sign_up(client)
    person = _person(client, admin)["id"]
    _do(client, admin, person, "approve")
    _do(client, admin, person, "role", "reviewer")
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
    _do(client, admin, person, "approve")
    _do(client, admin, person, "role", "reviewer")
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


def test_only_the_superadmin_decides_about_admins(
    client: TestClient, admin: dict[str, str], owner: dict[str, str]
) -> None:
    def refused(response: Any) -> bool:
        return (response.status_code, response.json()["detail"]) == (409, "superadmin_only")

    _sign_up(client)
    person = _person(client, admin)["id"]
    _do(client, admin, person, "approve")
    assert refused(_do(client, admin, person, "role", "admin"))
    invite = {"name": "Second", "email": "second@example.org", "role": "admin"}
    assert refused(client.post("/review/team", headers=admin, json=invite))
    assert client.post("/review/team", headers=owner, json=invite).status_code == 200
    assert _do(client, owner, person, "role", "admin").status_code == 204

    # An admin can't touch another admin or the superadmin, by any action.
    top = _person(client, admin, "owner@example.org")
    assert not top["can_change"] and not _person(client, admin)["can_change"]
    for target in (person, top["id"]):
        for action in ("role", "block", "unblock", "link", "decline", "approve"):
            role = "user" if action == "role" else None
            assert refused(_do(client, admin, target, action, role))

    assert _person(client, owner)["can_change"]
    assert _do(client, owner, person, "role", "user").status_code == 204
    assert _do(client, owner, _person(client, owner, "boss@example.org")["id"], "block").is_success


def test_nobody_becomes_superadmin_in_the_app(
    client: TestClient, admin: dict[str, str], owner: dict[str, str]
) -> None:
    _sign_up(client)
    person = _person(client, admin)["id"]
    _do(client, admin, person, "approve")
    for who in (admin, owner):
        assert _do(client, who, person, "role", "superadmin").status_code == 409
        body = {"name": "X", "email": "x@example.org", "role": "superadmin"}
        assert client.post("/review/team", headers=who, json=body).status_code == 409
    me = _person(client, owner, "owner@example.org")
    assert _do(client, owner, me["id"], "role", "user").json()["detail"] == "own_account"


def test_there_is_only_one_superadmin(engine: Engine, owner: dict[str, str]) -> None:
    now = datetime.now(UTC)
    with Session(engine) as s:
        with pytest.raises(auth.InvalidReviewerError, match="already the superadmin"):
            auth.make_superadmin(s, email="new@example.org", name="New", now=now)
        with pytest.raises(auth.InvalidReviewerError):
            auth.invite(s, email="owner@example.org", name="Owner", now=now, role=Role.USER)
        # A new link for the same person is how a lost password is reset.
        assert auth.make_superadmin(s, email=" Owner@example.org", name="Owner", now=now)
        auth.make_superadmin(s, email="new@example.org", name="New", now=now, replace=True)
        roles = dict(s.execute(select(Reviewer.email, Reviewer.role)).tuples().all())
        assert roles == {"owner@example.org": "admin", "new@example.org": "superadmin"}
        s.rollback()
        s.add(
            Reviewer(
                email="b@example.org",
                name="B",
                role=Role.SUPERADMIN,
                active=True,
                failed_attempts=0,
            )
        )
        with pytest.raises(IntegrityError):  # the database refuses it as well
            s.flush()
        s.rollback()
