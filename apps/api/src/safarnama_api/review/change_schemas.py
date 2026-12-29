"""What our team sends and sees when adding or editing places and drives."""

from datetime import datetime
from typing import Annotated, Any, Self

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    HttpUrl,
    StringConstraints,
    model_validator,
)

from safarnama_api.domain.vocabulary import PlaceKind, ReviewBasis
from safarnama_api.review.schemas import Trimmed, check_evidence

# A box around Pakistan. It catches swapped numbers and typing mistakes, not borders.
SOUTH, NORTH, WEST, EAST = 23.0, 37.5, 60.5, 78.0

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Ref = Annotated[str, Field(max_length=320)]
Category = Annotated[
    str, StringConstraints(strip_whitespace=True, to_lower=True, min_length=1, max_length=100)
]


def _different(names: list[str]) -> list[str]:
    return list(dict.fromkeys(names))


Aliases = Annotated[list[Name], Field(max_length=10), AfterValidator(_different)]


class _In(BaseModel):
    model_config = ConfigDict(extra="forbid")


class NewRegion(_In):
    name: Name
    mountainous: bool


class _PlaceIn(_In):
    name: Name
    aliases: Aliases = []
    category: Category
    parent: str | None = None  # an attraction's destination
    region: str | None = None  # a destination's region, or a new one
    new_region: NewRegion | None = None
    basis: ReviewBasis
    source_url: Annotated[HttpUrl, Field(max_length=2000)] | None = None
    note: Annotated[str, Trimmed] | None = None

    @model_validator(mode="after")
    def _evidence(self) -> Self:
        check_evidence(self.basis, self.source_url)
        return self


class PlaceAddIn(_PlaceIn):
    kind: PlaceKind
    lat: float
    lon: float

    @model_validator(mode="after")
    def _in_pakistan(self) -> Self:
        if not (SOUTH <= self.lat <= NORTH and WEST <= self.lon <= EAST):
            raise ValueError(
                "The map point isn't in Pakistan. Check the latitude and longitude aren't swapped."
            )
        return self


class PlaceEditIn(_PlaceIn):
    ref: Ref


class VisibilityIn(_In):
    ref: Ref
    hidden: bool
    note: Annotated[str, Trimmed] | None = None

    @model_validator(mode="after")
    def _reason(self) -> Self:
        if self.hidden and self.note is None:
            raise ValueError("Say why it should be hidden.")
        return self


class DriveAddIn(_In):
    start: Ref
    end: Ref


class RefOut(BaseModel):
    ref: str


class RegionOption(BaseModel):
    slug: str
    name: str


class DestinationOption(BaseModel):
    slug: str
    name: str


class Options(BaseModel):
    regions: list[RegionOption]
    destinations: list[DestinationOption]
    categories: list[str]


class PastChange(BaseModel):
    values: dict[str, Any]
    editor: str
    note: str | None
    source_url: str | None
    created_at: datetime


class PlaceProfile(BaseModel):
    ref: str
    kind: PlaceKind
    name: str
    aliases: list[str]
    category: str | None
    region: str
    parent: str | None
    hidden: bool
    history: list[PastChange]  # newest first
