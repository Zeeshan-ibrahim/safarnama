"""How breaks are spaced and chosen. Pure functions, no database or routing engine.

The numbers are our own starting points, not travel facts. See docs/DECISIONS.md.
"""

import math
from collections.abc import Collection, Sequence
from dataclasses import dataclass
from itertools import pairwise

from safarnama_api.routing.types import Point, straight_line_meters
from safarnama_api.stops.types import NearbyStop, StopKind

BREAK_EVERY_MINUTES = 120
FUEL_EVERY_METERS = 150_000
FUEL_GAP_METERS = 100_000
LONG_DAY_MINUTES = 8 * 60
MAX_DETOUR_MINUTES = 10
MAX_SIGHT_DETOUR_MINUTES = 15
MAX_SIGHTS = 5
OPTIONS = 3  # to choose from at each break
CHECKED = 8  # candidates whose real detour is looked up
# How far before and after a stop the detour is measured, along the route.
ANCHOR_METERS = 10_000
# Sights closer than this to either end belong to that place, not to the drive.
NEAR_END_METERS = 10_000
# Two stops with one name this close are usually one place on both sides of the road.
SAME_PLACE_METERS = 2000


def targets(total: float, every: float) -> list[float]:
    """Evenly spaced points, so that no stretch is longer than `every`."""
    count = math.ceil(total / every) - 1
    return [total * k / (count + 1) for k in range(1, count + 1)]


def candidates(
    stops: Sequence[NearbyStop], kinds: Collection[StopKind], target: float, window: float
) -> list[NearbyStop]:
    """The stops closest to where a break is due, along the route."""
    near = [s for s in stops if s.kind in kinds and abs(s.meters_along_route - target) <= window]
    return sorted(near, key=lambda s: (abs(s.meters_along_route - target), s.ref))[:CHECKED]


def best_options(
    stops: Sequence[NearbyStop], detours: dict[str, int], target: float, window: float
) -> list[NearbyStop]:
    """Easy to reach first. Being at the edge of the window counts like 5 extra minutes."""
    easy = [s for s in stops if s.ref in detours and detours[s.ref] <= MAX_DETOUR_MINUTES]
    easy.sort(
        key=lambda s: (detours[s.ref] + 5 * abs(s.meters_along_route - target) / window, s.ref)
    )
    chosen: list[NearbyStop] = []
    for stop in easy:
        if len(chosen) < OPTIONS and not any(_same_place(stop, c) for c in chosen):
            chosen.append(stop)
    return chosen


def _same_place(a: NearbyStop, b: NearbyStop) -> bool:
    return a.name == b.name and (
        abs(a.meters_along_route - b.meters_along_route) <= SAME_PLACE_METERS
    )


def is_on_the_way(stop: NearbyStop, route_meters: int) -> bool:
    return NEAR_END_METERS <= stop.meters_along_route <= route_meters - NEAR_END_METERS


@dataclass(frozen=True)
class Gap:
    start_meters: int
    end_meters: int


def fuel_gaps(stops: Sequence[NearbyStop], route_meters: int) -> list[Gap]:
    """Long stretches where our map has no fuel. There may be fuel that it doesn't list."""
    marks = sorted(s.meters_along_route for s in stops if s.kind is StopKind.FUEL)
    return [Gap(a, b) for a, b in pairwise([0, *marks, route_meters]) if b - a > FUEL_GAP_METERS]


class LinePositions:
    """Finds points on a route line by distance from its start."""

    def __init__(self, line: Sequence[Point], route_meters: int) -> None:
        self._line = line
        self._marks = [0.0]
        for a, b in pairwise(line):
            self._marks.append(self._marks[-1] + straight_line_meters(a, b))
        # The line's own length differs slightly from the engine's distance.
        self._scale = self._marks[-1] / route_meters if route_meters else 0

    def at(self, meters: float) -> Point:
        """The line's own point at or before this distance, so it is always on the road."""
        wanted = min(max(meters, 0) * self._scale, self._marks[-1])
        index = 0
        low, high = 0, len(self._marks) - 1
        while low <= high:
            middle = (low + high) // 2
            if self._marks[middle] <= wanted:
                index, low = middle, middle + 1
            else:
                high = middle - 1
        return self._line[index]
