"""Routing rules, with a fake provider. No engine needed."""

import math
from datetime import UTC, date, datetime

import pytest

from safarnama_api.routing.service import MAX_POINTS, InvalidRouteRequestError, plan_route
from safarnama_api.routing.types import (
    DrivenPath,
    EngineInfo,
    Point,
    ResolvedLeg,
    Route,
    RoutingError,
    UnresolvedLeg,
    UnresolvedReason,
    straight_line_meters,
)

NOW = datetime(2026, 12, 29, tzinfo=UTC)
INFO = EngineInfo("Fake", "1", "Fictional map", date(2026, 12, 1))
A, B, C, D = (Point(0, lon / 10) for lon in range(4))


class FakeProvider:
    """Answers with a direct line, unless told to fail or stop short for an end point."""

    def __init__(
        self,
        failures: dict[Point, UnresolvedReason] | None = None,
        stops_at: dict[Point, Point] | None = None,
    ) -> None:
        self.failures = failures or {}
        self.stops_at = stops_at or {}
        self.calls: list[tuple[Point, Point]] = []

    def drive(self, start: Point, end: Point) -> DrivenPath:
        self.calls.append((start, end))
        if end in self.failures:
            raise RoutingError(self.failures[end])
        return DrivenPath(12_000, 900, (start, self.stops_at.get(end, end)))

    def info(self) -> EngineInfo:
        return INFO


def plan(provider: FakeProvider, *points: Point) -> Route:
    return plan_route(provider, points, max_road_gap_meters=1000, now=NOW)


def test_totals_are_the_sum_of_the_legs() -> None:
    route = plan(FakeProvider(), A, B, C, D)
    assert [(leg.start, leg.end) for leg in route.legs] == [(A, B), (B, C), (C, D)]
    assert route.total_distance_meters == 36_000
    assert route.total_duration_seconds == 2_700


def test_one_failed_leg_keeps_the_others_but_removes_totals() -> None:
    route = plan(FakeProvider({C: UnresolvedReason.NO_ROUTE}), A, B, C, D)
    assert [type(leg) for leg in route.legs] == [ResolvedLeg, UnresolvedLeg, ResolvedLeg]
    failed = route.legs[1]
    assert isinstance(failed, UnresolvedLeg) and failed.reason is UnresolvedReason.NO_ROUTE
    assert route.total_distance_meters is None
    assert route.total_duration_seconds is None


def test_route_that_stops_short_is_rejected() -> None:
    # 0.05 degrees of longitude at the equator is about 5.6 km.
    leg = plan(FakeProvider(stops_at={B: Point(0, 0.05)}), A, B).legs[0]
    assert isinstance(leg, UnresolvedLeg)
    assert leg.reason is UnresolvedReason.NO_ROAD_NEARBY
    assert leg.gaps is not None and leg.gaps.end_meters == pytest.approx(5_560, abs=10)


@pytest.mark.parametrize(("limit", "resolved"), [(5_560, True), (5_559, False)])
def test_gap_limit_is_inclusive(limit: int, resolved: bool) -> None:
    provider = FakeProvider(stops_at={B: Point(0, 0.05)})
    leg = plan_route(provider, (A, B), max_road_gap_meters=limit, now=NOW).legs[0]
    assert isinstance(leg, ResolvedLeg) is resolved


def test_unavailable_engine_is_not_asked_again() -> None:
    provider = FakeProvider({B: UnresolvedReason.ROUTING_UNAVAILABLE})
    route = plan(provider, A, B, C, D)
    assert len(provider.calls) == 1
    assert {leg.reason for leg in route.legs if isinstance(leg, UnresolvedLeg)} == {
        UnresolvedReason.ROUTING_UNAVAILABLE
    }
    assert len(route.legs) == 3


def test_route_says_where_it_came_from() -> None:
    provenance = plan(FakeProvider(), A, B).provenance
    assert (provenance.engine, provenance.calculated_at) == (INFO, NOW)


@pytest.mark.parametrize(
    ("points", "message"),
    [
        ((), "at least two"),
        ((A,), "at least two"),
        ((A, B, B), "twice in a row"),
        (tuple(Point(0, n / 10) for n in range(MAX_POINTS + 1)), "at most"),
    ],
)
def test_impossible_requests_are_refused(points: tuple[Point, ...], message: str) -> None:
    provider = FakeProvider()
    with pytest.raises(InvalidRouteRequestError, match=message):
        plan(provider, *points)
    assert provider.calls == []


def test_returning_to_an_earlier_point_is_allowed() -> None:
    assert len(plan(FakeProvider(), A, B, A).legs) == 2


@pytest.mark.parametrize(("lat", "lon"), [(91, 0), (0, 181), (math.nan, 0), (0, math.inf)])
def test_invalid_coordinates_are_refused(lat: float, lon: float) -> None:
    with pytest.raises(ValueError, match="invalid coordinates"):
        Point(lat, lon)


def test_straight_line_distance() -> None:
    assert straight_line_meters(A, A) == 0
    assert straight_line_meters(Point(0, 0), Point(1, 0)) == pytest.approx(111_195, abs=5)
