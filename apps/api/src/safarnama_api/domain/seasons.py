"""Season matching. Missing data is reported as "not stated", never guessed."""

from collections.abc import Iterable
from enum import StrEnum

MonthWindow = tuple[int, int]  # (start_month, end_month), inclusive; may wrap the year


class SeasonStatus(StrEnum):
    IN_STATED_SEASON = "in_stated_season"
    OUTSIDE_STATED_SEASON = "outside_stated_season"
    NOT_STATED = "not_stated"


def window_includes(window: MonthWindow, month: int) -> bool:
    start, end = window
    if start <= end:
        return start <= month <= end
    return month >= start or month <= end


def place_season(windows: Iterable[MonthWindow], month: int) -> SeasonStatus:
    windows = list(windows)
    if not windows:
        return SeasonStatus.NOT_STATED
    if any(window_includes(w, month) for w in windows):
        return SeasonStatus.IN_STATED_SEASON
    return SeasonStatus.OUTSIDE_STATED_SEASON


def destination_season(own: SeasonStatus, attractions: Iterable[SeasonStatus]) -> SeasonStatus:
    """Combine a destination's own season with its attractions'.

    What is stated for the destination itself wins. Otherwise one attraction in season is
    enough. Attractions being out of season says nothing about the destination, so that
    stays "not stated".
    """
    if own is not SeasonStatus.NOT_STATED:
        return own
    if SeasonStatus.IN_STATED_SEASON in set(attractions):
        return SeasonStatus.IN_STATED_SEASON
    return SeasonStatus.NOT_STATED
