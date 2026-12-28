"""Migrations and loading against a real PostGIS database. Run with `pytest -m integration`.

Tests run against a dedicated `<db>_test` database (see conftest.py) and reset it with
`downgrade base` / `upgrade head`, so the development database is never touched.
"""

from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, create_engine, func, inspect, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from safarnama_api.importer.load import load_files
from safarnama_api.importer.validate import validate_paths
from safarnama_api.persistence.models import ImportBatch, Place, PlaceTag, SeasonalWindow

from ..importer_helpers import FIXTURE

pytestmark = pytest.mark.integration

API_DIR = Path(__file__).resolve().parents[2]
TABLES = {
    "import_batches",
    "data_sources",
    "regions",
    "tags",
    "places",
    "place_tags",
    "seasonal_windows",
}


@pytest.fixture
def db_url(test_db_url: str) -> str:
    return test_db_url


def _alembic(url: str) -> Config:
    cfg = Config(str(API_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(API_DIR / "migrations"))
    cfg.attributes["database_url"] = url
    return cfg


@pytest.fixture
def engine(db_url: str) -> Iterator[Engine]:
    cfg = _alembic(db_url)
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")
    eng = create_engine(db_url)
    yield eng
    eng.dispose()
    command.downgrade(cfg, "base")


def _load(engine: Engine) -> None:
    report = validate_paths([FIXTURE])
    assert report.ok
    with Session(engine) as session, session.begin():
        load_files(session, report.files)


def test_migration_round_trip(db_url: str) -> None:
    cfg = _alembic(db_url)
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")
    eng = create_engine(db_url)
    try:
        assert set(inspect(eng).get_table_names()) >= TABLES
        command.downgrade(cfg, "base")
        assert not TABLES & set(inspect(eng).get_table_names())
        command.upgrade(cfg, "head")
        assert set(inspect(eng).get_table_names()) >= TABLES
    finally:
        eng.dispose()
        command.downgrade(cfg, "base")


def test_models_match_migration(engine: Engine, db_url: str) -> None:
    command.check(_alembic(db_url))  # raises if autogenerate would produce changes


def test_load_fixture_and_reload_is_idempotent(engine: Engine) -> None:
    _load(engine)
    with Session(engine) as s:
        first = (
            s.scalar(select(func.count(Place.id))),
            s.scalar(select(func.count(SeasonalWindow.id))),
            s.scalar(select(func.count()).select_from(PlaceTag)),
        )
    _load(engine)
    with Session(engine) as s:
        second = (
            s.scalar(select(func.count(Place.id))),
            s.scalar(select(func.count(SeasonalWindow.id))),
            s.scalar(select(func.count()).select_from(PlaceTag)),
        )
        batches = s.scalar(select(func.count(ImportBatch.id)))
    assert first == (6, 3, 8)
    assert second == first
    assert batches == 2  # every load is audited


def test_loaded_records_keep_provenance_and_synthetic_flag(engine: Engine) -> None:
    _load(engine)
    with Session(engine) as s:
        lake = s.scalars(select(Place).where(Place.slug == "fictional-lake-a1")).one()
        assert lake.is_synthetic is True
        assert lake.parent is not None and lake.parent.slug == "fictional-town-a"
        assert lake.verification_status == "verified"
        assert lake.visit_duration_min_minutes == 60
        assert {t.slug for t in lake.tags} == {"lakes", "photography"}
        lat, lon = s.execute(
            text(
                "SELECT ST_Y(location::geometry), ST_X(location::geometry) "
                "FROM places WHERE slug = 'fictional-lake-a1'"
            )
        ).one()
        assert (lat, lon) == (0.12, 0.11)
        pass_ = s.scalars(select(Place).where(Place.slug == "fictional-pass-a3")).one()
        assert pass_.location is None and pass_.location_source_id is None
        fort = s.scalars(select(Place).where(Place.slug == "fictional-fort-a2")).one()
        assert [(w.start_month, w.end_month) for w in fort.seasonal_windows] == [(11, 3)]


@pytest.mark.parametrize(
    ("sql", "constraint"),
    [
        (
            "UPDATE places SET parent_id = NULL WHERE slug = 'fictional-lake-a1'",
            "parent_matches_kind",
        ),
        (
            "UPDATE places SET visit_duration_min_minutes = 500 WHERE slug = 'fictional-lake-a1'",
            "visit_duration_range",
        ),
        (
            "UPDATE places SET location_source_id = NULL WHERE slug = 'fictional-lake-a1'",
            "location_has_source",
        ),
        (
            "UPDATE places SET verified_at = NULL WHERE slug = 'fictional-lake-a1'",
            "verified_requires_timestamp",
        ),
        ("UPDATE places SET confidence = 'certain' WHERE slug = 'fictional-lake-a1'", "confidence"),
        ("UPDATE seasonal_windows SET start_month = 13", "start_month"),
        ("UPDATE regions SET coverage_status = 'everywhere'", "coverage_status"),
    ],
)
def test_database_constraints_reject_invalid_rows(
    engine: Engine, sql: str, constraint: str
) -> None:
    _load(engine)
    with Session(engine) as s, pytest.raises(IntegrityError, match=constraint):
        s.execute(text(sql))
        s.flush()
