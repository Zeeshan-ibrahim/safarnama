"""Read-only discovery endpoints over the curated place catalogue."""

from collections.abc import Iterator
from datetime import UTC, datetime
from functools import lru_cache
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, StringConstraints

from safarnama_api.config import Settings, get_settings
from safarnama_api.db import Database
from safarnama_api.discovery.schemas import (
    DestinationDetail,
    DestinationPage,
    RegionWithCount,
    TagOut,
)
from safarnama_api.discovery.search import SearchFilters
from safarnama_api.discovery.service import DiscoveryService, UnknownFilterError
from safarnama_api.freshness_config import FreshnessConfig, load_freshness_config
from safarnama_api.pictures.store import picture_store


class ErrorResponse(BaseModel):
    detail: str


router = APIRouter(
    tags=["discovery"],
    responses={status.HTTP_503_SERVICE_UNAVAILABLE: {"model": ErrorResponse}},
)

Slug = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=150)]


@lru_cache
def get_freshness_config() -> FreshnessConfig:
    return load_freshness_config()


def get_service(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
    freshness: Annotated[FreshnessConfig, Depends(get_freshness_config)],
) -> Iterator[DiscoveryService]:
    database: Database = request.app.state.database
    with database.session() as session:
        yield DiscoveryService(
            session=session,
            freshness=freshness,
            now=datetime.now(UTC),
            include_synthetic=settings.include_synthetic_data,
            store=picture_store(settings),
        )


Service = Annotated[DiscoveryService, Depends(get_service)]


@router.get("/regions")
def list_regions(service: Service) -> list[RegionWithCount]:
    """All regions, including unsupported ones, with their coverage status."""
    return service.list_regions()


@router.get("/tags")
def list_tags(service: Service) -> list[TagOut]:
    """Interest tags in use. Empty until the tag list is agreed."""
    return service.list_tags()


@router.get("/destinations")
def search_destinations(
    service: Service,
    q: Annotated[
        str | None,
        Query(max_length=100, description="Name or alias, of a destination or its attractions."),
    ] = None,
    region: Annotated[Slug | None, Query(description="Region slug.")] = None,
    tag: Annotated[
        list[Slug] | None, Query(max_length=20, description="Repeatable. Matches any given tag.")
    ] = None,
    month: Annotated[
        int | None,
        Query(
            ge=1,
            le=12,
            description=(
                "Leaves out destinations stated to be out of season. Those with no season"
                " data are kept and marked `not_stated`."
            ),
        ),
    ] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0, le=10_000)] = 0,
) -> DestinationPage:
    """Search destinations. Results must meet every filter given."""
    filters = SearchFilters(q=(q or "").strip() or None, tags=tuple(tag or ()), month=month)
    try:
        return service.search_destinations(
            region=region, filters=filters, limit=limit, offset=offset
        )
    except UnknownFilterError as exc:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, detail=f"unknown_{exc.field}"
        ) from exc


@router.get("/destinations/{slug}", responses={status.HTTP_404_NOT_FOUND: {"model": ErrorResponse}})
def get_destination(service: Service, slug: str) -> DestinationDetail:
    """One destination with its attractions, sources and freshness."""
    destination = service.get_destination(slug)
    if destination is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="destination_not_found")
    return destination
