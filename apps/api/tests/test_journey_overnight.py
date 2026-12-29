from safarnama_api.journey.overnight import NightStop, choose, nights_at
from safarnama_api.journey.schemas import Style


def _stop(ref: str, fraction: float, stays: int = 10, ours: bool = False) -> NightStop:
    return NightStop(ref, ours, fraction, stays)


def _refs(stops: list[NightStop], minutes: int, style: Style) -> list[str]:
    return [s.ref for s in choose(stops, minutes, style)]


def test_a_day_that_is_short_enough_needs_no_night() -> None:
    stops = [_stop("a", 0.5)]
    assert _refs(stops, 480, Style.DIRECT) == []
    assert _refs(stops, 240, Style.EXPLORE) == []


def test_exploring_spreads_the_drive_over_more_days_than_going_direct() -> None:
    stops = [_stop("a", 0.33), _stop("b", 0.5), _stop("c", 0.66)]
    assert _refs(stops, 600, Style.DIRECT) == ["b"]
    assert _refs(stops, 600, Style.EXPLORE) == ["a", "c"]


def test_prefers_our_places_and_towns_with_more_places_to_stay() -> None:
    assert _refs([_stop("city", 0.5), _stop("ours", 0.45, ours=True)], 600, Style.DIRECT) == [
        "ours"
    ]
    assert _refs([_stop("few", 0.5, 3), _stop("many", 0.48, 60)], 600, Style.DIRECT) == ["many"]


def test_leaves_a_night_out_rather_than_sending_people_where_there_is_nowhere_to_stay() -> None:
    assert _refs([_stop("empty", 0.5, 2), _stop("early", 0.05)], 600, Style.DIRECT) == []


def test_stops_stay_in_travel_order() -> None:
    chosen = choose([_stop(str(i), i / 20) for i in range(1, 20)], 1500, Style.EXPLORE)
    assert [s.fraction for s in chosen] == sorted({s.fraction for s in chosen})


def test_two_nights_only_when_exploring_one_of_our_places() -> None:
    assert nights_at(True, Style.EXPLORE) == 2
    assert nights_at(True, Style.DIRECT) == nights_at(False, Style.EXPLORE) == 1
