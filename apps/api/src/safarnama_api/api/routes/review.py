"""Internal endpoints for our own reviewers. Off unless SAFARNAMA_REVIEW_ENABLED is set.

There is no sign-in yet, so this must only ever be switched on locally.
"""

from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from safarnama_api.config import Settings, get_settings
from safarnama_api.db import Database
from safarnama_api.review.schemas import Item, ItemDetail, ReviewIn
from safarnama_api.review.service import (
    InvalidReviewError,
    NoRouteError,
    ReviewService,
    UnknownItemError,
)
from safarnama_api.routing.valhalla import ValhallaProvider
from safarnama_api.stops.types import StopKind


def _enabled(settings: Annotated[Settings, Depends(get_settings)]) -> None:
    if not settings.review_enabled:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="review_disabled")


router = APIRouter(prefix="/review", tags=["review"], dependencies=[Depends(_enabled)])

Ref = Annotated[str, Query(max_length=320)]


def get_service(
    request: Request, settings: Annotated[Settings, Depends(get_settings)]
) -> Iterator[ReviewService]:
    database: Database = request.app.state.database
    provider = ValhallaProvider(
        str(settings.routing_url) if settings.routing_url else None,
        timeout_seconds=settings.routing_timeout_seconds,
        map_data_date=settings.routing_map_date,
    )
    try:
        with database.session() as session:
            yield ReviewService(
                session=session,
                provider=provider,
                now=datetime.now(UTC),
                max_road_gap_meters=settings.routing_max_road_gap_meters,
                include_synthetic=settings.include_synthetic_data,
            )
    finally:
        provider.close()


Service = Annotated[ReviewService, Depends(get_service)]


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, detail="item_not_found")


@router.get("/items")
def list_items(service: Service) -> list[Item]:
    """Every destination, attraction and drive, with its review status."""
    return service.items()


@router.get("/stops")
def list_stops(service: Service, drive: Ref, kind: StopKind) -> list[Item]:
    """Stops of one kind near a drive, in travel order."""
    try:
        return service.stops(drive, kind)
    except UnknownItemError as exc:
        raise _not_found() from exc
    except NoRouteError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, detail=exc.reason.value) from exc


@router.get("/item")
def get_item(service: Service, ref: Ref) -> ItemDetail:
    try:
        return service.detail(ref)
    except UnknownItemError as exc:
        raise _not_found() from exc


@router.post("/item", status_code=status.HTTP_204_NO_CONTENT)
def save_review(service: Service, review: ReviewIn) -> None:
    """Record an answer. Confirmed values are used straight away."""
    try:
        service.save(review)
    except UnknownItemError as exc:
        raise _not_found() from exc
    except InvalidReviewError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)) from exc
    service.session.commit()
