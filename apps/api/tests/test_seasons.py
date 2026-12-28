import pytest

from safarnama_api.domain.seasons import (
    SeasonStatus,
    destination_season,
    place_season,
    window_includes,
)

IN = SeasonStatus.IN_STATED_SEASON
OUT = SeasonStatus.OUTSIDE_STATED_SEASON
UNKNOWN = SeasonStatus.NOT_STATED


@pytest.mark.parametrize(
    ("window", "months"),
    [
        ((5, 10), {5, 6, 7, 8, 9, 10}),
        ((11, 3), {11, 12, 1, 2, 3}),
        ((7, 7), {7}),
        ((1, 12), set(range(1, 13))),
    ],
)
def test_window_includes_exactly_its_months(window: tuple[int, int], months: set[int]) -> None:
    assert {m for m in range(1, 13) if window_includes(window, m)} == months


def test_place_without_windows_is_not_stated() -> None:
    assert place_season([], 7) is UNKNOWN


def test_any_window_is_enough() -> None:
    assert place_season([(1, 2), (6, 8)], 7) is IN
    assert place_season([(1, 2), (6, 8)], 4) is OUT


@pytest.mark.parametrize(
    ("own", "attractions", "expected"),
    [
        (OUT, [IN], OUT),  # an unreachable town rules out its attractions
        (IN, [OUT], IN),
        (UNKNOWN, [OUT, IN], IN),
        (UNKNOWN, [OUT, OUT], UNKNOWN),  # says nothing about the town itself
        (UNKNOWN, [], UNKNOWN),
    ],
)
def test_destination_season(
    own: SeasonStatus, attractions: list[SeasonStatus], expected: SeasonStatus
) -> None:
    assert destination_season(own, attractions) is expected
