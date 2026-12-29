"""Response models for the discovery API."""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

from safarnama_api.domain.freshness import Freshness
from safarnama_api.domain.seasons import SeasonStatus
from safarnama_api.domain.vocabulary import (
    Confidence,
    CoverageStatus,
    SourceType,
    VerificationStatus,
)
from safarnama_api.pictures.service import PictureOut


class SourceOut(BaseModel):
    name: str
    source_type: SourceType
    url: str | None
    license: str | None
    accessed_at: date | None


class ProvenanceOut(BaseModel):
    source: SourceOut
    verification_status: VerificationStatus
    verified_at: datetime | None
    confidence: Confidence
    freshness: Freshness


class RegionOut(BaseModel):
    slug: str
    name: str
    coverage_status: CoverageStatus
    is_synthetic: bool


class RegionWithCount(RegionOut):
    destination_count: int


class TagOut(BaseModel):
    slug: str
    label: str


class LocationOut(BaseModel):
    lat: float
    lon: float
    source: SourceOut


class VisitDurationOut(BaseModel):
    min_minutes: int
    max_minutes: int
    source: SourceOut
    freshness: Freshness


class SeasonalWindowOut(BaseModel):
    start_month: int
    end_month: int
    access_note: str | None
    provenance: ProvenanceOut


class PlaceOut(BaseModel):
    pictures: list[PictureOut]  # the main one first; empty when we have none
    """Fields shared by destinations and attractions. `null` means no source states it."""

    slug: str
    name: str
    aliases: list[str]
    category: str | None
    tags: list[TagOut]
    is_synthetic: bool
    provenance: ProvenanceOut


class MatchReason(BaseModel):
    """Which place satisfied which filter: the destination itself or one of its attractions."""

    filter: Literal["q", "tag", "month"]
    value: str
    place_slug: str
    place_name: str


class DestinationSummary(PlaceOut):
    region: RegionOut
    attraction_count: int
    # Only set when a month was requested.
    season_status: SeasonStatus | None
    match_reasons: list[MatchReason]


class DestinationPage(BaseModel):
    items: list[DestinationSummary]
    total: int
    limit: int
    offset: int


class AttractionOut(PlaceOut):
    location: LocationOut | None
    visit_duration: VisitDurationOut | None
    seasonal_windows: list[SeasonalWindowOut]


class DestinationDetail(PlaceOut):
    region: RegionOut
    location: LocationOut | None
    seasonal_windows: list[SeasonalWindowOut]
    attractions: list[AttractionOut]
