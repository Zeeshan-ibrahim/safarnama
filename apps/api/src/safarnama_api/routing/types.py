"""Routing vocabulary. Knows nothing about any particular routing engine."""

import math
from dataclasses import dataclass
from datetime import date, datetime
from enum import StrEnum
from typing import Protocol


@dataclass(frozen=True)
class Point:
    lat: float
    lon: float

    def __post_init__(self) -> None:
        # Written so that NaN fails too.
        if not (-90 <= self.lat <= 90 and -180 <= self.lon <= 180):
            raise ValueError(f"invalid coordinates: {self.lat}, {self.lon}")


class UnresolvedReason(StrEnum):
    NO_ROAD_NEARBY = "no_road_nearby"
    NO_ROUTE = "no_route"
    ROUTING_UNAVAILABLE = "routing_unavailable"


class RoutingError(Exception):
    """A provider could not route a leg."""

    def __init__(self, reason: UnresolvedReason) -> None:
        super().__init__(reason.value)
        self.reason = reason


@dataclass(frozen=True)
class DrivenPath:
    """What a provider returns for one leg."""

    distance_meters: int
    duration_seconds: int
    line: tuple[Point, ...]


@dataclass(frozen=True)
class EngineInfo:
    engine: str
    version: str | None
    map_source: str
    map_data_date: date | None


class RouteProvider(Protocol):
    def drive(self, start: Point, end: Point) -> DrivenPath:
        """Raises RoutingError when there is no usable answer."""
        ...

    def info(self) -> EngineInfo: ...


@dataclass(frozen=True)
class RoadGaps:
    """Straight-line metres from each requested point to where the route starts and ends.

    Only for judging whether the route reaches the points. Never a driving distance.
    """

    start_meters: int
    end_meters: int


@dataclass(frozen=True)
class ResolvedLeg:
    start: Point
    end: Point
    path: DrivenPath
    gaps: RoadGaps


@dataclass(frozen=True)
class UnresolvedLeg:
    start: Point
    end: Point
    reason: UnresolvedReason
    gaps: RoadGaps | None = None  # set when a route was found but stopped short


Leg = ResolvedLeg | UnresolvedLeg


@dataclass(frozen=True)
class RouteProvenance:
    engine: EngineInfo
    calculated_at: datetime


@dataclass(frozen=True)
class Route:
    legs: tuple[Leg, ...]
    provenance: RouteProvenance

    def _resolved(self) -> list[ResolvedLeg] | None:
        resolved = [leg for leg in self.legs if isinstance(leg, ResolvedLeg)]
        return resolved if len(resolved) == len(self.legs) else None

    @property
    def total_distance_meters(self) -> int | None:
        """None unless every leg is resolved: a partial sum would look like the whole trip."""
        legs = self._resolved()
        return None if legs is None else sum(leg.path.distance_meters for leg in legs)

    @property
    def total_duration_seconds(self) -> int | None:
        """Driving time only: no traffic, weather, closures or breaks."""
        legs = self._resolved()
        return None if legs is None else sum(leg.path.duration_seconds for leg in legs)


def straight_line_meters(a: Point, b: Point) -> int:
    lat1, lat2 = math.radians(a.lat), math.radians(b.lat)
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin(math.radians(b.lon - a.lon) / 2) ** 2
    )
    return round(2 * 6_371_000 * math.asin(math.sqrt(min(1.0, h))))
