"""Runs against the local routing engine: `make test-routing`.

Distances are checked loosely: map updates change them slightly.
"""

import os
from collections.abc import Iterator
from datetime import UTC, datetime

import pytest

from safarnama_api.routing.service import plan_route
from safarnama_api.routing.types import Point, ResolvedLeg, Route, UnresolvedLeg, UnresolvedReason
from safarnama_api.routing.valhalla import ValhallaProvider

pytestmark = pytest.mark.routing

LAHORE = Point(31.549722, 74.343611)
ISLAMABAD = Point(33.698889, 73.036944)
NARAN = Point(34.909, 73.65)
KARIMABAD = Point(36.326, 74.6597)


@pytest.fixture(scope="module")
def engine() -> Iterator[ValhallaProvider]:
    url = os.environ.get("SAFARNAMA_ROUTING_URL")
    if not url:
        pytest.fail("SAFARNAMA_ROUTING_URL must be set for routing tests")
    provider = ValhallaProvider(url, timeout_seconds=10, map_data_date=None)
    yield provider
    provider.close()


def _plan(engine: ValhallaProvider, *points: Point) -> Route:
    return plan_route(engine, points, max_road_gap_meters=1000, now=datetime.now(UTC))


def test_first_route_is_resolved(engine: ValhallaProvider) -> None:
    route = _plan(engine, LAHORE, ISLAMABAD, NARAN, KARIMABAD)
    legs = [leg for leg in route.legs if isinstance(leg, ResolvedLeg)]
    assert len(legs) == 3
    assert 280_000 < legs[0].path.distance_meters < 420_000
    assert len(legs[0].path.line) > 100
    assert route.total_distance_meters == sum(leg.path.distance_meters for leg in legs)
    assert route.provenance.engine.version


@pytest.mark.parametrize(
    ("point", "reason"),
    [
        (Point(23.5, 64.5), UnresolvedReason.NO_ROAD_NEARBY),  # Arabian Sea
        (Point(35.88, 76.51), UnresolvedReason.NO_ROUTE),  # high Karakoram
        (Point(36.46, 74.80), UnresolvedReason.NO_ROAD_NEARBY),  # glacier: route stops short
    ],
)
def test_unreachable_points(
    engine: ValhallaProvider, point: Point, reason: UnresolvedReason
) -> None:
    leg = _plan(engine, ISLAMABAD, point).legs[0]
    assert isinstance(leg, UnresolvedLeg)
    assert leg.reason is reason
