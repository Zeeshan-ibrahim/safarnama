from safarnama_api.routing.report import Stop
from safarnama_api.routing.types import Point
from safarnama_api.stops.cli import longest_gap_km, render_leg
from safarnama_api.stops.types import NearbyStop, StopKind


def _fuel(name: str | None, along: int) -> NearbyStop:
    return NearbyStop("osm:node/1", StopKind.FUEL, "fuel", name, None, Point(0, 0), 50, along)


def test_longest_gap_counts_both_ends() -> None:
    stops = [_fuel("A", 30_000), _fuel("B", 40_000)]
    assert longest_gap_km(stops, 100_000) == 60
    assert longest_gap_km(stops, 45_000) == 30


def test_leg_table() -> None:
    a, b = Stop("Start", Point(0, 0)), Stop("End", Point(0, 1))
    text = render_leg(a, b, 100_000, [_fuel("A|B", 30_000), _fuel(None, 40_000)])
    assert "## Start to End (100 km)" in text
    assert "| fuel | 2 | 60 km | A/B |" in text
    assert "| stay | 0 |  |  |" in text
