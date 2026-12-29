"""Detours from the engine's table of times. Coordinates are made up."""

import json
from typing import Any

import httpx
import pytest

from safarnama_api.routing.types import Point
from safarnama_api.routing.valhalla import ValhallaProvider

BEFORE, STOP, AFTER = Point(1, 1), Point(1, 1.1), Point(1, 1.2)


def _cell(time: float | None, lon: float = 1.1) -> dict[str, Any]:
    return {"time": time, "distance": 1, "end_lat": 1, "end_lon": lon}


def _detour(response: httpx.Response | Exception) -> int | None:
    def answer(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        assert [p["lon"] for p in body["sources"]] == [1, 1.1]
        assert [p["lon"] for p in body["targets"]] == [1.1, 1.2]
        if isinstance(response, Exception):
            raise response
        return response

    provider = ValhallaProvider(
        "http://engine.test",
        timeout_seconds=1,
        map_data_date=None,
        transport=httpx.MockTransport(answer),
    )
    return provider.detour_seconds(BEFORE, STOP, AFTER)


def _table(there: dict[str, Any], direct: float | None = 500, back: float | None = 400) -> Any:
    rows = [[there, _cell(direct)], [_cell(0), _cell(back)]]
    return httpx.Response(200, json={"sources_to_targets": rows})


def test_detour_is_the_extra_time() -> None:
    assert _detour(_table(_cell(300))) == 200
    assert _detour(_table(_cell(50))) == 0  # never negative


@pytest.mark.parametrize(
    "response",
    [
        _table(_cell(None)),
        _table(_cell(300), direct=None),
        _table(_cell(300), back=None),
        _table(_cell(300, lon=1.11)),  # the nearest road is about 1 km from the stop
        httpx.Response(400, json={"error_code": 154}),
        httpx.Response(200, json={"sources_to_targets": [[]]}),
        httpx.Response(200, text="not json"),
        httpx.ReadTimeout("slow"),
    ],
)
def test_a_detour_that_cannot_be_checked_is_unknown(response: httpx.Response | Exception) -> None:
    assert _detour(response) is None
