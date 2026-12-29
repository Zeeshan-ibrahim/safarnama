"""Endpoints for our team to add and edit places and drives."""

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from safarnama_api.api.routes.review import (
    CurrentReviewer,
    Ref,
    enabled,
    get_reviewer,
    get_service,
)
from safarnama_api.config import Settings, get_settings
from safarnama_api.review.change_schemas import (
    DriveAddIn,
    Options,
    PlaceAddIn,
    PlaceEditIn,
    PlaceProfile,
    RefOut,
    VisibilityIn,
)
from safarnama_api.review.changes import ChangeService
from safarnama_api.review.service import InvalidReviewError, ReviewService, UnknownItemError
from safarnama_api.routing.types import RouteProvider
from safarnama_api.routing.valhalla import ValhallaProvider

router = APIRouter(
    prefix="/review",
    tags=["changes"],
    dependencies=[Depends(enabled), Depends(get_reviewer)],
)

AppSettings = Annotated[Settings, Depends(get_settings)]


def get_engine(settings: AppSettings) -> Iterator[RouteProvider]:
    engine = ValhallaProvider(
        str(settings.routing_url) if settings.routing_url else None,
        timeout_seconds=settings.routing_timeout_seconds,
        map_data_date=settings.routing_map_date,
    )
    try:
        yield engine
    finally:
        engine.close()


def get_changes(
    reviewer: CurrentReviewer,
    reviews: Annotated[ReviewService, Depends(get_service)],
    engine: Annotated[RouteProvider, Depends(get_engine)],
    settings: AppSettings,
) -> ChangeService:
    return ChangeService(
        session=reviews.session,
        reviews=reviews,
        editor=reviewer,
        engine=engine,
        now=datetime.now(UTC),
        max_road_gap_meters=settings.routing_max_road_gap_meters,
    )


Changes = Annotated[ChangeService, Depends(get_changes)]


@contextmanager
def _saving(changes: ChangeService) -> Iterator[None]:
    try:
        yield
    except UnknownItemError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="item_not_found") from exc
    except InvalidReviewError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)) from exc
    changes.session.commit()


@router.get("/options")
def get_options(changes: Changes) -> Options:
    return changes.options()


@router.get("/place")
def get_place(changes: Changes, ref: Ref) -> PlaceProfile:
    with _saving(changes):
        return changes.profile(ref)


@router.post("/places")
def add_place(changes: Changes, body: PlaceAddIn) -> RefOut:
    with _saving(changes):
        ref = changes.add_place(body)
    return RefOut(ref=ref)


@router.post("/place", status_code=status.HTTP_204_NO_CONTENT)
def edit_place(changes: Changes, body: PlaceEditIn) -> None:
    """Changes a name, other names, type, region or destination."""
    with _saving(changes):
        changes.edit_place(body)


@router.post("/place/visibility", status_code=status.HTTP_204_NO_CONTENT)
def set_visibility(changes: Changes, body: VisibilityIn) -> None:
    with _saving(changes):
        changes.set_hidden(body)


@router.post("/drives")
def add_drive(changes: Changes, body: DriveAddIn) -> RefOut:
    """Works without a routing engine too. The drive then has no computer estimate yet."""
    with _saving(changes):
        ref = changes.add_drive(body)
    return RefOut(ref=ref)
