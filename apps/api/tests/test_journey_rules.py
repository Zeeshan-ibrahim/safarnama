import pytest
from pydantic import ValidationError

from safarnama_api.journey import rules
from safarnama_api.journey.schemas import JourneyIn
from safarnama_api.routing.types import Point
from safarnama_api.stops.types import NearbyStop, StopKind


def _stop(ref: str, along: int, kind: StopKind = StopKind.FUEL, name: str | None = None):  # type: ignore[no-untyped-def]
    return NearbyStop(ref, kind, "example", name or ref, None, Point(0, 0), 50, along)


@pytest.mark.parametrize(
    ("total", "expected"),
    [(0, []), (119, []), (120, []), (125, [62.5]), (240, [120]), (300, [100, 200])],
)
def test_no_stretch_is_longer_than_the_limit(total: int, expected: list[float]) -> None:
    assert rules.targets(total, 120) == expected


def test_candidates_are_the_right_kind_and_closest_first() -> None:
    stops = [_stop("far", 90), _stop("a", 45), _stop("b", 52), _stop("food", 50, StopKind.FOOD)]
    assert [s.ref for s in rules.candidates(stops, {StopKind.FUEL}, 50, 20)] == ["b", "a"]


def test_options_must_be_easy_to_reach() -> None:
    stops = [_stop("no-exit", 50), _stop("unknown", 50), _stop("edge", 70), _stop("good", 55)]
    detours = {"no-exit": 11, "edge": 1, "good": 1}
    assert [s.ref for s in rules.best_options(stops, detours, 50, 20)] == ["good", "edge"]


def test_one_place_on_both_sides_of_the_road_is_offered_once() -> None:
    stops = [
        _stop("a", 50_000, name="Example Oil"),
        _stop("b", 50_900, name="Example Oil"),
        _stop("c", 58_000, name="Example Oil"),
    ]
    options = rules.best_options(stops, {"a": 0, "b": 0, "c": 0}, 50_000, 20_000)
    assert [s.ref for s in options] == ["a", "c"]


def test_fuel_gaps_include_both_ends() -> None:
    gaps = rules.fuel_gaps([_stop("a", 110_000), _stop("b", 150_000)], 260_000)
    assert [(g.start_meters, g.end_meters) for g in gaps] == [(0, 110_000), (150_000, 260_000)]
    assert rules.fuel_gaps([], 100_000) == []
    assert len(rules.fuel_gaps([_stop("food", 60_000, StopKind.FOOD)], 120_000)) == 1


def test_sights_near_either_end_are_not_on_the_way() -> None:
    assert [rules.is_on_the_way(_stop("a", m), 50_000) for m in (5000, 25_000, 45_000)] == [
        False,
        True,
        False,
    ]


def test_positions_on_a_line() -> None:
    line = [Point(0, lon / 10) for lon in range(11)]
    positions = rules.LinePositions(line, 200_000)  # the engine's distance, not the line's
    assert positions.at(-5) == line[0]
    assert positions.at(100_100) == line[5]
    assert positions.at(999_999) == line[10]


@pytest.mark.parametrize(
    "body",
    [
        {"stops": [{"ref": "place:a"}]},
        {"stops": [{"ref": "place:a"}, {"ref": "place:a"}]},
        {"stops": [{"ref": "place:a"}, {"ref": "nonsense"}]},
        {"stops": [{"ref": "place:a"}, {"ref": "place:b", "nights": 31}]},
        {"stops": [{"ref": "place:a"}, {"ref": "place:b"}], "month": 13},
        {"stops": [{"ref": f"place:p{n}"} for n in range(11)]},
    ],
)
def test_impossible_journeys_are_refused(body: dict[str, object]) -> None:
    with pytest.raises(ValidationError):
        JourneyIn.model_validate(body)
