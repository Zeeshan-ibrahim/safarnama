"""Invites, sign-in and sessions. All people here are made up."""

from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import Engine, delete, select
from sqlalchemy.orm import Session

from safarnama_api.config import Settings, get_settings
from safarnama_api.persistence.models import Reviewer, ReviewerSession
from safarnama_api.review import auth
from safarnama_api.review.cli import main

from ..conftest import make_client
from .helpers import migrated_engine

pytestmark = pytest.mark.integration

EMAIL, PASSWORD = "person@example.org", "a made-up test phrase"
NOW = datetime(2026, 12, 29, 12, tzinfo=UTC)


@pytest.fixture(scope="module")
def engine(test_db_url: str) -> Iterator[Engine]:
    with migrated_engine(test_db_url) as eng:
        yield eng


@pytest.fixture
def db(engine: Engine) -> Iterator[Session]:
    with Session(engine) as s:
        yield s
        s.rollback()
        s.execute(delete(Reviewer))
        s.commit()


@pytest.fixture
def client(db: Session, test_db_url: str) -> Iterator[TestClient]:
    settings = Settings(environment="test", database_url=SecretStr(test_db_url))
    with make_client(settings) as c:
        yield c


def _invite(db: Session, now: datetime = NOW) -> str:
    return auth.invite(db, email=" Person@Example.org ", name="Person", now=now)


def _join(db: Session) -> str:
    token = auth.accept_invite(db, token=_invite(db), password=PASSWORD, now=NOW)
    assert token
    return token


def _sign_in(db: Session, password: str = PASSWORD, now: datetime = NOW) -> str | None:
    return auth.sign_in(db, email=EMAIL.upper(), password=password, now=now)


def test_whole_flow_over_http(client: TestClient, db: Session) -> None:
    invite = _invite(db, datetime.now(UTC))
    db.commit()
    body = {"token": invite, "password": PASSWORD}
    assert (
        client.post("/review/set-password", json={**body, "password": "short"}).status_code == 422
    )
    assert client.post("/review/set-password", json=body).status_code == 200
    again = client.post("/review/set-password", json=body)
    assert (again.status_code, again.json()["detail"]) == (404, "invite_not_valid")

    wrong = client.post("/review/sign-in", json={"email": EMAIL, "password": "wrong"})
    nobody = client.post("/review/sign-in", json={"email": "x@example.org", "password": "wrong"})
    assert (wrong.status_code, wrong.json()) == (nobody.status_code, nobody.json())
    assert wrong.status_code == 401

    signed = client.post("/review/sign-in", json={"email": EMAIL, "password": PASSWORD})
    headers = {"Authorization": f"Bearer {signed.json()['token']}"}
    assert client.get("/review/me", headers=headers).json() == {
        "name": "Person",
        "email": EMAIL,
        "role": "reviewer",
    }
    assert client.get("/review/items", headers=headers).status_code == 200
    assert client.post("/review/sign-out", headers=headers).status_code == 204
    assert client.get("/review/me", headers=headers).status_code == 401


def test_everything_else_needs_a_sign_in(client: TestClient) -> None:
    """Checks every review endpoint, so a new one can't be left open by accident."""
    public = {"/review/sign-in", "/review/sign-up", "/review/set-password", "/review/sign-out"}
    paths = client.get("/openapi.json").json()["paths"]
    found = [
        (method, path)
        for path, methods in paths.items()
        if path.startswith("/review") and path not in public
        for method in methods
    ]
    assert len(found) >= 5
    for method, path in found:
        path = path.replace("{person_id}", "00000000-0000-0000-0000-000000000000")
        for headers in ({}, {"Authorization": "Bearer made-up"}):
            response = client.request(method, path, headers=headers)
            assert (response.status_code, response.json()["detail"]) == (401, "not_signed_in")


def test_nothing_secret_is_stored(db: Session) -> None:
    invite = _invite(db)
    session = auth.accept_invite(db, token=invite, password=PASSWORD, now=NOW)
    reviewer = db.scalars(select(Reviewer)).one()
    held = db.scalars(select(ReviewerSession.token_hash)).all()
    assert reviewer.password_hash and PASSWORD not in reviewer.password_hash
    assert session not in held
    assert reviewer.email == EMAIL


def test_invites_and_sessions_expire(db: Session) -> None:
    late = NOW + auth.INVITE_LIFETIME
    assert auth.accept_invite(db, token=_invite(db), password=PASSWORD, now=late) is None
    token = _join(db)
    assert auth.current_reviewer(db, token, NOW + auth.SESSION_LIFETIME - timedelta(seconds=1))
    assert auth.current_reviewer(db, token, NOW + auth.SESSION_LIFETIME) is None


def test_too_many_wrong_passwords_lock_the_account_for_a_while(db: Session) -> None:
    _join(db)
    for _ in range(auth.MAX_ATTEMPTS):
        assert _sign_in(db, "wrong") is None
    assert _sign_in(db) is None
    assert _sign_in(db, now=NOW + auth.LOCK_TIME)


def test_a_new_invite_or_disabling_ends_access(db: Session) -> None:
    first = _join(db)
    second_invite = _invite(db)
    assert auth.current_reviewer(db, first, NOW) is None
    assert _sign_in(db) is None
    second = auth.accept_invite(db, token=second_invite, password=PASSWORD, now=NOW)
    assert second and auth.current_reviewer(db, second, NOW)
    assert auth.disable(db, EMAIL)
    assert auth.current_reviewer(db, second, NOW) is None
    assert _sign_in(db) is None
    assert not auth.disable(db, "nobody@example.org")


def test_command_line(
    db: Session,
    test_db_url: str,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    monkeypatch.setenv("SAFARNAMA_DATABASE_URL", test_db_url)
    get_settings.cache_clear()
    try:
        invite = ["invite", "--name", "Person", "--web-url", "https://example.org/", "--email"]
        assert main([*invite, EMAIL]) == 0
        out = capsys.readouterr().out
        assert "https://example.org/review/set-password#" in out
        password = str(test_db_url).split(":")[2].split("@")[0]
        assert f":{password}@" not in out
        assert main([*invite, "not-an-email"]) == 1
        assert main(["superadmin", *invite[1:], EMAIL]) == 0
        assert main(["superadmin", *invite[1:], "other@example.org"]) == 1
        assert "already the superadmin" in capsys.readouterr().err
        assert main(["superadmin", "--replace", *invite[1:], "other@example.org"]) == 0
        assert main(["disable", "--email", EMAIL]) == 0
        assert main(["list"]) == 0
        assert "blocked" in capsys.readouterr().out
    finally:
        get_settings.cache_clear()
