"""Shared setup for tests that need a migrated database. Only ever used on `<db>_test`."""

from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session

from safarnama_api.importer.load import load_files
from safarnama_api.importer.validate import validate_paths

from ..importer_helpers import FIXTURE

API_DIR = Path(__file__).resolve().parents[2]


def alembic_config(url: str) -> Config:
    cfg = Config(str(API_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(API_DIR / "migrations"))
    cfg.attributes["database_url"] = url
    return cfg


@contextmanager
def migrated_engine(url: str) -> Iterator[Engine]:
    cfg = alembic_config(url)
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")
    eng = create_engine(url)
    try:
        yield eng
    finally:
        eng.dispose()
        command.downgrade(cfg, "base")


def load_fixture(engine: Engine) -> None:
    report = validate_paths([FIXTURE])
    assert report.ok
    with Session(engine) as session, session.begin():
        load_files(session, report.files)
