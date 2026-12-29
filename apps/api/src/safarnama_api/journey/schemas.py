from datetime import date, datetime
from enum import StrEnum
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

from safarnama_api.review.schemas import Access
from safarnama_api.stops.types import StopKind

MAX_STOPS = 10


class Style(StrEnum):
    DIRECT = "direct"
    EXPLORE = "explore"


StopRef = Annotated[str, Field(max_length=160, pattern=r"^(place|osm):[a-z0-9/-]+$")]


class StopIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ref: StopRef
    nights: Annotated[int, Field(ge=0, le=30)] = 0


class JourneyIn(BaseModel):
    """The start, any stops on the way, and the destination, in order."""

    model_config = ConfigDict(extra="forbid")

    stops: Annotated[list[StopIn], Field(min_length=2, max_length=MAX_STOPS)]
    style: Style = Style.EXPLORE
    month: Annotated[int, Field(ge=1, le=12)] | None = None

    @model_validator(mode="after")
    def _moves(self) -> Self:
        if any(a.ref == b.ref for a, b in zip(self.stops, self.stops[1:], strict=False)):
            raise ValueError("the same stop appears twice in a row")
        return self


class AddIn(BaseModel):
    """A journey, and a place to add to it."""

    model_config = ConfigDict(extra="forbid")

    journey: JourneyIn
    ref: StopRef

    @model_validator(mode="after")
    def _has_room(self) -> Self:
        if len(self.journey.stops) >= MAX_STOPS:
            raise ValueError("the journey is full")
        if any(stop.ref == self.ref for stop in self.journey.stops):
            raise ValueError("the place is already on the journey")
        return self


class TripIn(BaseModel):
    """Where someone wants to go, before any stops are chosen."""

    model_config = ConfigDict(extra="forbid")

    start: StopRef
    destination: StopRef
    style: Style = Style.EXPLORE

    @model_validator(mode="after")
    def _moves(self) -> Self:
        if self.start == self.destination:
            raise ValueError("the start and the destination are the same")
        return self


class LatLon(BaseModel):
    lat: float
    lon: float


class StopInfo(BaseModel):
    ref: str
    kind: StopKind | Literal["destination"]
    subtype: str | None
    name: str | None
    local_name: str | None
    location: LatLon


class JourneyStop(StopInfo):
    nights: int
    # For overnight stops and the destination. Nearest first.
    stays: list[StopInfo]
    attractions: list[StopInfo]


class Suggestion(StopInfo):
    detour_minutes: int  # extra driving to go there and come back to the route
    meters_from_leg_start: int  # approximate


class Break(BaseModel):
    """A point where a stop is due, with places to choose from. The best comes first."""

    purpose: Literal["rest", "fuel"]
    meters_from_leg_start: int  # approximate
    options: list[Suggestion]


class LegReason(StrEnum):
    NO_ROAD_NEARBY = "no_road_nearby"
    NO_ROUTE = "no_route"
    ROUTING_UNAVAILABLE = "routing_unavailable"
    NO_ROAD_CONFIRMED = "no_road_confirmed"  # our team checked


class TripOut(BaseModel):
    """Stops to plan a journey with. Empty, with a reason, when there is no road."""

    reason: LegReason | None = None
    stops: list[StopIn] = []


class TimeBasis(StrEnum):
    CONFIRMED = "confirmed"  # our team checked the usual time
    ESTIMATE = "estimate"


class LegOut(BaseModel):
    from_ref: str
    to_ref: str
    # Set when there is no route. Then everything below is empty.
    reason: LegReason | None = None
    distance_meters: int | None = None
    drive_minutes: int | None = None  # without traffic, weather or breaks
    time_basis: TimeBasis | None = None
    access: Access | None = None  # None: not checked
    line: list[tuple[float, float]] = []  # lon, lat, as in GeoJSON
    breaks: list[Break] = []
    sights: list[Suggestion] = []
    destinations: list[StopInfo] = []  # ours, near the road, in travel order


class WarningType(StrEnum):
    PASS_NOT_CONFIRMED = "pass_not_confirmed"  # noqa: S105
    PASS_OUT_OF_SEASON = "pass_out_of_season"  # noqa: S105
    PASS_SEASONAL = "pass_seasonal"  # noqa: S105
    JEEP_NEEDED = "jeep_needed"
    DRIVE_PROBLEM = "drive_problem"
    MOUNTAIN_ESTIMATE = "mountain_estimate"
    NO_FUEL_LISTED = "no_fuel_listed"
    LONG_DAY = "long_day"


class Season(BaseModel):
    start_month: int
    end_month: int


class WarningOut(BaseModel):
    type: WarningType
    leg: int  # index in `legs`; for a long day, the day's first leg
    place_ref: str | None = None
    place_name: str | None = None
    location: LatLon | None = None
    seasons: list[Season] = []
    from_meters: int | None = None  # for no_fuel_listed: approximate, from the leg's start
    to_meters: int | None = None
    drive_minutes: int | None = None  # for long_day


class Totals(BaseModel):
    distance_meters: int
    drive_minutes: int
    time_basis: TimeBasis


class RouteSource(BaseModel):
    engine: str
    engine_version: str | None
    map_source: str
    map_date: date | None
    calculated_at: datetime


class JourneyOut(BaseModel):
    stops: list[JourneyStop]
    legs: list[LegOut]
    totals: Totals | None  # None unless every leg has a route
    warnings: list[WarningOut]
    source: RouteSource


class AddOut(BaseModel):
    """The journey with the new stop where it adds the least driving."""

    index: int  # of the new stop in `journey.stops`
    journey: JourneyOut
