"""Finds somewhere to start from or go to: our own places and the map's towns."""

from collections.abc import Iterator
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from safarnama_api.api.routes.discovery import ErrorResponse
from safarnama_api.config import Settings, get_settings
from safarnama_api.db import Database
from safarnama_api.places.service import PlaceOption, PlaceService, Position

router = APIRouter(
    prefix="/places",
    tags=["places"],
    responses={status.HTTP_503_SERVICE_UNAVAILABLE: {"model": ErrorResponse}},
)


def get_service(
    request: Request, settings: Annotated[Settings, Depends(get_settings)]
) -> Iterator[PlaceService]:
    database: Database = request.app.state.database
    with database.session() as session:
        yield PlaceService(session, include_synthetic=settings.include_synthetic_data)


Service = Annotated[PlaceService, Depends(get_service)]


@router.get("/search")
def search_places(
    service: Service,
    q: Annotated[str, Query(min_length=1, max_length=100, description="Part of a name.")],
    limit: Annotated[int, Query(ge=1, le=20)] = 6,
) -> list[PlaceOption]:
    """Best match first."""
    return service.search(q, limit)


@router.get("/lookup")
def look_up_places(
    service: Service, ref: Annotated[list[str], Query(min_length=1, max_length=10)]
) -> list[PlaceOption]:
    """Names for refs from a link. Unknown refs are left out."""
    return service.lookup(ref)


@router.post("/nearest", responses={status.HTTP_404_NOT_FOUND: {"model": ErrorResponse}})
def nearest_place(service: Service, position: Position) -> PlaceOption:
    """The town closest to a position. A POST, so that the position isn't in any address."""
    place = service.nearest(position)
    if place is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="no_town_nearby")
    return place
