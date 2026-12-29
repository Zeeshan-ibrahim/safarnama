import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import psycopg
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import OperationalError, ProgrammingError

from safarnama_api.api.routes import (
    changes,
    discovery,
    health,
    journeys,
    pictures,
    places,
    review,
    team,
    trips,
)
from safarnama_api.config import Settings, get_settings
from safarnama_api.db import Database, DatabaseNotConfiguredError

logger = logging.getLogger(__name__)


def _unavailable(code: str) -> JSONResponse:
    # Log and return the code only: driver messages can contain the host and user.
    logger.error("database request failed: %s", code)
    return JSONResponse({"detail": code}, status_code=status.HTTP_503_SERVICE_UNAVAILABLE)


def _not_configured(_request: Request, _exc: Exception) -> JSONResponse:
    return _unavailable("database_not_configured")


def _operational_error(_request: Request, _exc: Exception) -> JSONResponse:
    return _unavailable("database_unavailable")


def _programming_error(_request: Request, exc: Exception) -> JSONResponse:
    if isinstance(exc, ProgrammingError) and isinstance(exc.orig, psycopg.errors.UndefinedTable):
        return _unavailable("database_not_migrated")
    raise exc


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    database = Database(settings)

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        yield
        database.dispose()

    app = FastAPI(title="Safarnama API", version="0.1.0", lifespan=lifespan)
    app.state.database = database
    if settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_methods=["GET"],
            allow_headers=["*"],
        )
    # Route lines are long lists of numbers, which shrink a lot.
    app.add_middleware(GZipMiddleware, minimum_size=10_000)
    app.add_exception_handler(DatabaseNotConfiguredError, _not_configured)
    app.add_exception_handler(OperationalError, _operational_error)
    app.add_exception_handler(ProgrammingError, _programming_error)
    app.include_router(health.router)
    app.include_router(discovery.router)
    app.include_router(journeys.router)
    app.include_router(places.router)
    app.include_router(review.router)
    app.include_router(team.router)
    app.include_router(changes.router)
    app.include_router(pictures.router)
    app.include_router(trips.router)
    return app


app = create_app()
