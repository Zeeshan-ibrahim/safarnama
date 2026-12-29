from datetime import datetime
from typing import Annotated, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from safarnama_api.journey.schemas import MAX_STOPS, JourneyIn

Lon = Annotated[float, Field(ge=-180, le=180)]
Lat = Annotated[float, Field(ge=-90, le=90)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


class PreviewStop(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Annotated[str, Field(min_length=1, max_length=200)]
    position: tuple[Lon, Lat]


class Preview(BaseModel):
    """A small drawing of the journey, for lists."""

    model_config = ConfigDict(extra="forbid")

    stops: Annotated[list[PreviewStop], Field(min_length=2, max_length=MAX_STOPS)]
    # One line for each drive with a known road.
    lines: Annotated[
        list[Annotated[list[tuple[Lon, Lat]], Field(max_length=60)]],
        Field(max_length=MAX_STOPS),
    ]


class TripIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    journey: JourneyIn
    preview: Preview

    @model_validator(mode="after")
    def _same_stops(self) -> Self:
        if len(self.journey.stops) != len(self.preview.stops):
            raise ValueError("the preview shows other stops than the journey")
        return self


class TripChange(BaseModel):
    """Only what is given changes. A name of null brings back the title."""

    model_config = ConfigDict(extra="forbid")

    saved: Annotated[bool, Field(description="Recent journeys can be saved, not the reverse.")] = (
        False
    )
    name: Name | None = None


class TripOut(BaseModel):
    id: UUID
    saved: bool
    name: str | None
    title: str
    journey: JourneyIn
    preview: Preview
    updated_at: datetime
