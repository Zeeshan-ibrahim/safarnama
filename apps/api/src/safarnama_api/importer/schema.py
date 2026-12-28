"""Typed schema for travel-data import files (format v1, documented in data/README.md).

Shape and per-field rules live here. Rules that span records (references, duplicates,
synthetic consistency) live in `validate.py`.
"""

from datetime import date, datetime
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from safarnama_api.domain.vocabulary import (
    Confidence,
    CoverageStatus,
    DataType,
    PlaceKind,
    SourceType,
    VerificationStatus,
)

Slug = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=150)]
Key = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9][A-Za-z0-9_.-]*$", max_length=200)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
WikidataId = Annotated[str, StringConstraints(pattern=r"^Q[1-9][0-9]*$")]
Month = Annotated[int, Field(ge=1, le=12)]


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class Batch(_Strict):
    name: Name
    is_synthetic: bool
    collected_at: date | None = None
    notes: str | None = None


class Source(_Strict):
    key: Key
    name: Annotated[str, StringConstraints(min_length=1, max_length=300)]
    source_type: SourceType
    url: str | None = None
    license: str | None = None
    accessed_at: date | None = None


class RegionIn(_Strict):
    slug: Slug
    name: Name
    coverage_status: CoverageStatus


class TagIn(_Strict):
    slug: Slug
    label: Name


class Location(_Strict):
    lat: Annotated[float, Field(ge=-90, le=90)]
    lon: Annotated[float, Field(ge=-180, le=180)]
    source: Key


class VisitDuration(_Strict):
    min_minutes: Annotated[int, Field(gt=0)]
    max_minutes: Annotated[int, Field(gt=0)]
    source: Key

    @model_validator(mode="after")
    def _range(self) -> Self:
        if self.min_minutes > self.max_minutes:
            raise ValueError("visit_duration.min_minutes must be <= max_minutes")
        return self


class Provenance(_Strict):
    source: Key
    data_type: DataType
    verified_at: datetime | None = None
    confidence: Confidence
    verification_status: VerificationStatus

    @model_validator(mode="after")
    def _verified_has_timestamp(self) -> Self:
        if self.verification_status is VerificationStatus.VERIFIED and self.verified_at is None:
            raise ValueError("verification_status 'verified' requires verified_at")
        if self.verified_at is not None and self.verified_at.tzinfo is None:
            raise ValueError("verified_at must include a timezone")
        return self


class PlaceIn(_Strict):
    slug: Slug
    kind: PlaceKind
    parent: Slug | None = None
    region: Slug
    canonical_name: Name
    aliases: list[Name] = Field(default_factory=list)
    category: Annotated[str, StringConstraints(max_length=100)] | None = None
    wikidata_id: WikidataId | None = None
    location: Location | None = None
    visit_duration: VisitDuration | None = None
    tags: list[Slug] = Field(default_factory=list)
    provenance: Provenance

    @model_validator(mode="after")
    def _kind_rules(self) -> Self:
        if self.kind is PlaceKind.ATTRACTION and self.parent is None:
            raise ValueError("an attraction needs a parent destination")
        if self.kind is PlaceKind.DESTINATION:
            if self.parent is not None:
                raise ValueError("a destination cannot have a parent")
            if self.visit_duration is not None:
                raise ValueError("visit_duration applies to attractions only")
        expected = (
            DataType.ATTRACTION_PROFILE
            if self.kind is PlaceKind.ATTRACTION
            else DataType.DESTINATION_PROFILE
        )
        if self.provenance.data_type is not expected:
            raise ValueError(f"provenance.data_type must be '{expected}' for a {self.kind}")
        return self


class SeasonalWindowIn(_Strict):
    place: Slug
    start_month: Month
    end_month: Month
    access_note: Annotated[str, StringConstraints(max_length=500)] | None = None
    provenance: Provenance

    @model_validator(mode="after")
    def _data_type(self) -> Self:
        if self.provenance.data_type is not DataType.SEASONAL_ACCESS:
            raise ValueError("seasonal window provenance.data_type must be 'seasonal_access'")
        return self


class ImportFile(_Strict):
    format_version: Literal[1]
    batch: Batch
    sources: list[Source] = Field(default_factory=list)
    regions: list[RegionIn] = Field(default_factory=list)
    tags: list[TagIn] = Field(default_factory=list)
    places: list[PlaceIn] = Field(default_factory=list)
    seasonal_windows: list[SeasonalWindowIn] = Field(default_factory=list)
