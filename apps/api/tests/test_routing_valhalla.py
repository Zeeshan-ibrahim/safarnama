"""Valhalla adapter. Fixtures are real answers from Valhalla 3.9.3.

Map data in the fixtures © OpenStreetMap contributors (ODbL).
"""

import json
from collections.abc import Callable
from datetime import date
from pathlib import Path
from typing import Any

import httpx
import pytest

from safarnama_api.routing.types import Point, RoutingError, UnresolvedReason
from safarnama_api.routing.valhalla import ValhallaProvider, decode_polyline6

FIXTURES = Path(__file__).parent / "fixtures" / "valhalla"
A, B = Point(33.698889, 73.036944), Point(33.72, 73.06)
UNAVAILABLE = UnresolvedReason.ROUTING_UNAVAILABLE


def provider(handler: Callable[[httpx.Request], httpx.Response]) -> ValhallaProvider:
    return ValhallaProvider(
        "http://engine.test",
        timeout_seconds=1,
        map_data_date=date(2026, 12, 28),
        transport=httpx.MockTransport(handler),
    )


def answering(status: int, content: bytes | str) -> ValhallaProvider:
    return provider(lambda _: httpx.Response(status, content=content))


def reason(p: ValhallaProvider) -> UnresolvedReason:
    with pytest.raises(RoutingError) as caught:
        p.drive(A, B)
    return caught.value.reason


def test_real_route_is_converted() -> None:
    raw = (FIXTURES / "route.json").read_bytes()
    summary = json.loads(raw)["trip"]["legs"][0]["summary"]
    requests: list[dict[str, Any]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(json.loads(request.content))
        return httpx.Response(200, content=raw)

    path = provider(handler).drive(A, B)
    assert path.distance_meters == round(summary["length"] * 1000)
    assert path.duration_seconds == round(summary["time"])
    assert abs(path.line[0].lat - A.lat) < 0.01 and abs(path.line[-1].lon - B.lon) < 0.01
    assert [(p["lat"], p["lon"]) for p in requests[0]["locations"]] == [
        (A.lat, A.lon),
        (B.lat, B.lon),
    ]
    assert (requests[0]["costing"], requests[0]["units"]) == ("auto", "kilometers")


def test_real_no_road_answer() -> None:
    content = (FIXTURES / "no_road_nearby.json").read_bytes()
    assert reason(answering(400, content)) is UnresolvedReason.NO_ROAD_NEARBY


@pytest.mark.parametrize(
    ("code", "expected"),
    [
        (170, UnresolvedReason.NO_ROUTE),
        (442, UnresolvedReason.NO_ROUTE),
        (199, UNAVAILABLE),
        ("171", UNAVAILABLE),
        (None, UNAVAILABLE),
    ],
)
def test_engine_error_codes(code: object, expected: UnresolvedReason) -> None:
    assert reason(answering(400, json.dumps({"error_code": code}))) is expected


def _trip(**summary: object) -> str:
    leg = {"shape": "??AA", "summary": {"length": 1.0, "time": 60.0, **summary}}
    return json.dumps({"trip": {"legs": [leg]}})


@pytest.mark.parametrize(
    ("status", "content"),
    [
        (500, "<html>oops</html>"),
        (502, "[]"),
        (200, "not json"),
        (200, "{}"),
        (200, '{"trip": {"legs": []}}'),
        (200, _trip(length=-1)),
        (200, _trip(time=None)),
        (200, _trip().replace("??AA", "")),
        (200, _trip().replace("??AA", "?")),
        (200, _trip().replace("??AA", "? A")),
    ],
)
def test_unusable_answers_are_unavailable(status: int, content: str) -> None:
    assert reason(answering(status, content)) is UNAVAILABLE


def test_connection_failure_is_retried_once() -> None:
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        if len(calls) == 1:
            raise httpx.ConnectError("refused")
        return httpx.Response(200, content=_trip())

    assert provider(handler).drive(A, B).distance_meters == 1000
    assert len(calls) == 2


@pytest.mark.parametrize(("error", "attempts"), [(httpx.ConnectError, 2), (httpx.ReadTimeout, 1)])
def test_unreachable_or_slow_engine(
    error: type[httpx.TransportError], attempts: int, caplog: pytest.LogCaptureFixture
) -> None:
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        raise error("http://engine.test:8002 secret detail")

    assert reason(provider(handler)) is UNAVAILABLE
    assert len(calls) == attempts
    assert "engine.test" not in caplog.text


def test_no_address_means_unavailable() -> None:
    p = ValhallaProvider(None, timeout_seconds=1, map_data_date=None)
    assert reason(p) is UNAVAILABLE
    assert p.info().version is None


def test_engine_info_is_read_once_and_optional() -> None:
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        return httpx.Response(200, json={"version": "3.9.3"})

    p = provider(handler)
    assert p.info() == p.info()
    assert (p.info().version, p.info().map_data_date) == ("3.9.3", date(2026, 12, 28))
    assert "OpenStreetMap" in p.info().map_source
    assert len(calls) == 1
    assert answering(500, "oops").info().version is None


def test_decodes_known_line() -> None:
    # The example from Google's polyline documentation, read at six decimal places.
    line = decode_polyline6("_p~iF~ps|U_ulLnnqC_mqNvxq`@")
    assert [(p.lat, p.lon) for p in line] == [(3.85, -12.02), (4.07, -12.095), (4.3252, -12.6453)]
