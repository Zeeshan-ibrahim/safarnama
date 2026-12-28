"""Database sessions for requests, and the readiness probe."""

from dataclasses import dataclass

import psycopg
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from safarnama_api.config import Settings


@dataclass(frozen=True)
class DatabaseStatus:
    ok: bool
    postgis_version: str | None = None
    error: str | None = None


class DatabaseNotConfiguredError(Exception):
    """No database URL is set."""


class Database:
    """Owns the connection pool. Connects on first use, so the app starts without one."""

    def __init__(self, settings: Settings) -> None:
        self._engine = None
        if settings.database_url is not None:
            url = make_url(settings.database_url.get_secret_value())
            self._engine = create_engine(
                url.set(drivername="postgresql+psycopg"),
                pool_pre_ping=True,
                connect_args={"connect_timeout": settings.database_connect_timeout_seconds},
            )

    def session(self) -> Session:
        if self._engine is None:
            raise DatabaseNotConfiguredError
        return Session(self._engine)

    def dispose(self) -> None:
        if self._engine is not None:
            self._engine.dispose()


def check_database(settings: Settings) -> DatabaseStatus:
    if settings.database_url is None:
        return DatabaseStatus(ok=False, error="database_not_configured")
    try:
        with (
            psycopg.connect(
                settings.database_url.get_secret_value(),
                connect_timeout=settings.database_connect_timeout_seconds,
            ) as conn,
            conn.cursor() as cur,
        ):
            cur.execute("SELECT postgis_version()")
            row = cur.fetchone()
    except psycopg.errors.UndefinedFunction:
        return DatabaseStatus(ok=False, error="postgis_not_installed")
    except psycopg.Error:
        # Do not leak connection details (host, user) to API clients.
        return DatabaseStatus(ok=False, error="database_unavailable")
    return DatabaseStatus(ok=True, postgis_version=str(row[0]) if row else None)
