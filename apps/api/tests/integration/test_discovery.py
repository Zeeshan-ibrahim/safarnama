"""Discovery endpoints against a migrated PostGIS database holding the fictional fixture."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import Engine, event, text

from safarnama_api.api.routes.discovery import get_freshness_config
from safarnama_api.config import Settings
from safarnama_api.freshness_config import FreshnessConfig

from ..conftest import make_client
from .helpers import load_fixture, migrated_engine

pytestmark = pytest.mark.integration


@pytest.fixture(scope="module")
def engine(test_db_url: str) -> Iterator[Engine]:
    with migrated_engine(test_db_url) as eng:
        load_fixture(eng)
        yield eng


def _settings(url: str, synthetic: bool) -> Settings:
    return Settings(
        environment="test", database_url=SecretStr(url), include_synthetic_data=synthetic
    )


@pytest.fixture(scope="module")
def client(engine: Engine, test_db_url: str) -> Iterator[TestClient]:
    with make_client(_settings(test_db_url, True)) as c:
        yield c


def _slugs(client: TestClient, query: str = "") -> list[str]:
    response = client.get(f"/destinations{query}")
    assert response.status_code == 200, response.text
    return [d["slug"] for d in response.json()["items"]]


def test_synthetic_records_are_hidden_everywhere_by_default(
    engine: Engine, test_db_url: str
) -> None:
    with make_client(_settings(test_db_url, False)) as c:
        assert c.get("/regions").json() == []
        assert c.get("/tags").json() == []
        assert c.get("/destinations").json()["total"] == 0
        assert c.get("/destinations/fictional-town-a").status_code == 404
        response = c.get("/destinations?region=fictional-region-alpha")
        assert (response.status_code, response.json()["detail"]) == (422, "unknown_region")


def test_regions_include_unsupported_ones(client: TestClient) -> None:
    regions = client.get("/regions").json()
    assert [(r["slug"], r["coverage_status"], r["destination_count"]) for r in regions] == [
        ("fictional-region-alpha", "supported", 1),
        ("fictional-region-beta", "unsupported", 1),
    ]
    assert all(r["is_synthetic"] for r in regions)


def test_tags_in_use(client: TestClient) -> None:
    slugs = [t["slug"] for t in client.get("/tags").json()]
    assert slugs == ["culture", "hiking", "lakes", "photography"]


@pytest.mark.parametrize(
    ("query", "expected"),
    [
        ("", ["fictional-town-a", "fictional-town-b"]),
        ("?q=%20%20", ["fictional-town-a", "fictional-town-b"]),
        ("?region=fictional-region-beta", ["fictional-town-b"]),
        ("?tag=lakes", ["fictional-town-a"]),
        ("?tag=lakes&tag=hiking", ["fictional-town-a", "fictional-town-b"]),
        ("?q=meadow", ["fictional-town-b"]),
        ("?q=meadow&tag=lakes", []),
        ("?month=7", ["fictional-town-a", "fictional-town-b"]),
        ("?limit=1&offset=1", ["fictional-town-b"]),
        ("?offset=5", []),
    ],
)
def test_search_filters(client: TestClient, query: str, expected: list[str]) -> None:
    assert _slugs(client, query) == expected


def test_total_counts_all_matches_not_just_the_page(client: TestClient) -> None:
    body = client.get("/destinations?limit=1").json()
    assert (len(body["items"]), body["total"], body["limit"], body["offset"]) == (1, 2, 1, 0)


def test_month_search_explains_itself(client: TestClient) -> None:
    first, second = client.get("/destinations?month=1").json()["items"]
    assert first["season_status"] == "in_stated_season"
    assert first["match_reasons"] == [
        {
            "filter": "month",
            "value": "1",
            "place_slug": "fictional-fort-a2",
            "place_name": "Fictional Fort A2",
        }
    ]
    assert (second["season_status"], second["match_reasons"]) == ("not_stated", [])


@pytest.mark.parametrize(
    "query",
    [
        "?month=0",
        "?month=13",
        "?limit=0",
        "?limit=101",
        "?offset=-1",
        "?region=Not%20A%20Slug",
        "?tag=no-such-tag",
        "?region=no-such-region",
        f"?q={'x' * 101}",
    ],
)
def test_invalid_filters_are_rejected(client: TestClient, query: str) -> None:
    assert client.get(f"/destinations{query}").status_code == 422


def test_detail_shows_provenance_and_missing_facts(client: TestClient) -> None:
    body = client.get("/destinations/fictional-town-a").json()
    assert body["region"]["coverage_status"] == "supported"
    assert (body["location"]["lat"], body["location"]["lon"]) == (0.1, 0.1)
    assert body["location"]["source"]["source_type"] == "synthetic"
    assert body["provenance"]["verification_status"] == "verified"
    # No freshness policy is agreed, so nothing may claim to be current.
    assert body["provenance"]["freshness"] == "not_assessed"

    fort, lake, pass_ = body["attractions"]
    assert fort["provenance"]["verified_at"] is None
    assert (lake["visit_duration"]["min_minutes"], lake["visit_duration"]["max_minutes"]) == (
        60,
        120,
    )
    assert lake["seasonal_windows"][0]["provenance"]["source"]["name"]
    assert pass_["location"] is None and pass_["visit_duration"] is None


def test_agreed_policy_is_applied_but_not_to_undated_durations(
    engine: Engine, test_db_url: str
) -> None:
    policy = {"review_after_days": 10_000, "stale_after_days": 20_000}
    config = FreshnessConfig.model_validate(
        {
            "version": 1,
            "policies": dict.fromkeys(
                ("destination_profile", "attraction_profile", "seasonal_access", "visit_duration"),
                policy,
            ),
        }
    )
    with make_client(_settings(test_db_url, True)) as c:
        c.app.dependency_overrides[get_freshness_config] = lambda: config  # type: ignore[attr-defined]
        body = c.get("/destinations/fictional-town-a").json()
    fort, lake, _ = body["attractions"]
    assert lake["provenance"]["freshness"] == "current"
    assert fort["provenance"]["freshness"] == "unverified"
    assert lake["visit_duration"]["freshness"] == "unverified"


@pytest.mark.parametrize("slug", ["no-such-place", "fictional-lake-a1"])
def test_unknown_or_non_destination_slug_is_404(client: TestClient, slug: str) -> None:
    response = client.get(f"/destinations/{slug}")
    assert (response.status_code, response.json()["detail"]) == (404, "destination_not_found")


def test_search_query_count_does_not_grow_with_results(client: TestClient) -> None:
    def count(query: str) -> int:
        seen: list[str] = []

        def record(_c: object, _cur: object, statement: str, *_: object) -> None:
            seen.append(statement)

        event.listen(Engine, "before_cursor_execute", record)
        try:
            _slugs(client, query)
        finally:
            event.remove(Engine, "before_cursor_execute", record)
        return len(seen)

    assert count("") == count("?q=town-that-does-not-exist") <= 12


def test_missing_tables_are_reported_clearly(test_db_url: str, engine: Engine) -> None:
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE tags RENAME TO tags_hidden"))
    try:
        with make_client(_settings(test_db_url, True)) as c:
            response = c.get("/tags")
    finally:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE tags_hidden RENAME TO tags"))
    assert (response.status_code, response.json()["detail"]) == (503, "database_not_migrated")
