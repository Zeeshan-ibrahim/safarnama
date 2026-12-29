"""Routing rules: split points into legs, reject misleading answers, keep provenance."""

from collections.abc import Sequence
from datetime import datetime
from itertools import pairwise

from safarnama_api.routing.types import (
    Leg,
    Point,
    ResolvedLeg,
    RoadGaps,
    Route,
    RouteProvenance,
    RouteProvider,
    RoutingError,
    UnresolvedLeg,
    UnresolvedReason,
    straight_line_meters,
)

MAX_POINTS = 25


class InvalidRouteRequestError(ValueError):
    """The points cannot form a route."""


def _validate(points: Sequence[Point]) -> None:
    if len(points) < 2:
        raise InvalidRouteRequestError("a route needs at least two points")
    if len(points) > MAX_POINTS:
        raise InvalidRouteRequestError(f"a route can have at most {MAX_POINTS} points")
    if any(a == b for a, b in pairwise(points)):
        raise InvalidRouteRequestError("the same point appears twice in a row")


def _leg(provider: RouteProvider, start: Point, end: Point, max_road_gap_meters: int) -> Leg:
    try:
        path = provider.drive(start, end)
    except RoutingError as exc:
        return UnresolvedLeg(start, end, exc.reason)
    gaps = RoadGaps(
        straight_line_meters(start, path.line[0]), straight_line_meters(end, path.line[-1])
    )
    if max(gaps.start_meters, gaps.end_meters) > max_road_gap_meters:
        return UnresolvedLeg(start, end, UnresolvedReason.NO_ROAD_NEARBY, gaps)
    return ResolvedLeg(start, end, path, gaps)


def plan_route(
    provider: RouteProvider, points: Sequence[Point], *, max_road_gap_meters: int, now: datetime
) -> Route:
    """Route through the points in order. A failed leg never hides the others."""
    _validate(points)
    legs: list[Leg] = []
    unavailable = False
    for start, end in pairwise(points):
        if unavailable:
            # Don't wait for a timeout on every remaining leg.
            legs.append(UnresolvedLeg(start, end, UnresolvedReason.ROUTING_UNAVAILABLE))
            continue
        leg = _leg(provider, start, end, max_road_gap_meters)
        unavailable = (
            isinstance(leg, UnresolvedLeg) and leg.reason is UnresolvedReason.ROUTING_UNAVAILABLE
        )
        legs.append(leg)
    return Route(tuple(legs), RouteProvenance(provider.info(), now))
