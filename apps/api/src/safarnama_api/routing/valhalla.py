"""Adapter for a Valhalla routing engine holding OpenStreetMap data."""

import logging
from datetime import date
from typing import Any

import httpx
from pydantic import BaseModel, Field, ValidationError

from safarnama_api.routing.types import (
    DrivenPath,
    EngineInfo,
    Point,
    RoutingError,
    UnresolvedReason,
    straight_line_meters,
)

logger = logging.getLogger(__name__)

MAP_SOURCE = "© OpenStreetMap contributors (ODbL)"

# How far a suggested stop may be from the road that leads to it.
MAX_STOP_GAP_METERS = 300

# Valhalla's own codes. Anything not listed means the engine could not do its job.
_REASONS = {
    170: UnresolvedReason.NO_ROUTE,  # locations are in unconnected regions
    171: UnresolvedReason.NO_ROAD_NEARBY,  # no suitable edges near location
    442: UnresolvedReason.NO_ROUTE,  # no path could be found for input
}


class _Summary(BaseModel):
    length: float = Field(ge=0, allow_inf_nan=False)  # kilometres
    time: float = Field(ge=0, allow_inf_nan=False)  # seconds


class _Leg(BaseModel):
    shape: str
    summary: _Summary


class _Trip(BaseModel):
    legs: list[_Leg] = Field(min_length=1, max_length=1)


class _Cell(BaseModel):
    time: float | None = Field(ge=0, allow_inf_nan=False)
    end_lat: float | None = None
    end_lon: float | None = None


class _MatrixResponse(BaseModel):
    sources_to_targets: list[list[_Cell]]


class _RouteResponse(BaseModel):
    trip: _Trip


def decode_polyline6(encoded: str) -> tuple[Point, ...]:
    """Google's polyline algorithm at six decimal places, as Valhalla returns it."""
    values: list[int] = []
    shift = current = 0
    for char in encoded:
        chunk = ord(char) - 63
        if not 0 <= chunk <= 63:
            raise ValueError("invalid character in route line")
        current |= (chunk & 0x1F) << shift
        shift += 5
        if chunk < 0x20:
            values.append(~(current >> 1) if current & 1 else current >> 1)
            shift = current = 0
    if shift or len(values) % 2:
        raise ValueError("route line is cut short")
    lat = lon = 0
    points = []
    for d_lat, d_lon in zip(values[::2], values[1::2], strict=True):
        lat += d_lat
        lon += d_lon
        points.append(Point(lat / 1e6, lon / 1e6))
    return tuple(points)


class ValhallaProvider:
    def __init__(
        self,
        base_url: str | None,
        *,
        timeout_seconds: float,
        map_data_date: date | None,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self._map_data_date = map_data_date
        self._version: str | None = None
        self._client = (
            None
            if base_url is None
            else httpx.Client(base_url=base_url, timeout=timeout_seconds, transport=transport)
        )

    def close(self) -> None:
        if self._client is not None:
            self._client.close()

    def drive(self, start: Point, end: Point) -> DrivenPath:
        response = self._send(
            "POST",
            "/route",
            {
                "locations": [{"lat": p.lat, "lon": p.lon, "type": "break"} for p in (start, end)],
                "costing": "auto",
                "units": "kilometers",
                "directions_type": "none",
            },
        )
        if response.status_code != httpx.codes.OK:
            raise RoutingError(_failure_reason(response))
        try:
            leg = _RouteResponse.model_validate_json(response.content).trip.legs[0]
            line = decode_polyline6(leg.shape)
        except (ValidationError, ValueError) as exc:
            logger.error("routing engine returned an unusable route: %s", type(exc).__name__)
            raise RoutingError(UnresolvedReason.ROUTING_UNAVAILABLE) from exc
        if not line:
            logger.error("routing engine returned a route without a line")
            raise RoutingError(UnresolvedReason.ROUTING_UNAVAILABLE)
        return DrivenPath(round(leg.summary.length * 1000), round(leg.summary.time), line)

    def detour_seconds(self, before: Point, stop: Point, after: Point) -> int | None:
        def at(*points: Point) -> list[dict[str, float]]:
            return [{"lat": p.lat, "lon": p.lon} for p in points]

        try:
            response = self._send(
                "POST",
                "/sources_to_targets",
                {"sources": at(before, stop), "targets": at(stop, after), "costing": "auto"},
            )
            if response.status_code != httpx.codes.OK:
                return None
            table = _MatrixResponse.model_validate_json(response.content).sources_to_targets
            (there, direct), (_, back) = table
        except (RoutingError, ValidationError, ValueError):
            # A suggestion that can't be checked is left out.
            return None
        if there.time is None or direct.time is None or back.time is None:
            return None
        # The engine starts from the nearest road, which may not be where the stop is.
        if there.end_lat is None or there.end_lon is None:
            return None
        if straight_line_meters(stop, Point(there.end_lat, there.end_lon)) > MAX_STOP_GAP_METERS:
            return None
        return max(0, round(there.time + back.time - direct.time))

    def info(self) -> EngineInfo:
        if self._version is None:
            try:
                version = self._send("GET", "/status").json().get("version")
                self._version = version if isinstance(version, str) else None
            except (RoutingError, ValueError, AttributeError):
                pass  # The version is a detail: a route is still worth returning without it.
        return EngineInfo("Valhalla", self._version, MAP_SOURCE, self._map_data_date)

    def _send(self, method: str, path: str, body: dict[str, Any] | None = None) -> httpx.Response:
        if self._client is None:
            raise RoutingError(UnresolvedReason.ROUTING_UNAVAILABLE)
        for attempt in (1, 2):
            try:
                return self._client.request(method, path, json=body)
            except httpx.ConnectError as exc:
                # One retry, for connection failures only.
                if attempt == 2:
                    logger.error("routing engine cannot be reached")
                    raise RoutingError(UnresolvedReason.ROUTING_UNAVAILABLE) from exc
            except httpx.HTTPError as exc:
                logger.error("routing request failed: %s", type(exc).__name__)
                raise RoutingError(UnresolvedReason.ROUTING_UNAVAILABLE) from exc
        raise AssertionError("unreachable")


def _failure_reason(response: httpx.Response) -> UnresolvedReason:
    try:
        code = response.json().get("error_code")
    except (ValueError, AttributeError):
        code = None
    reason = _REASONS.get(code) if isinstance(code, int) else None
    if reason is None:
        logger.error("routing engine error: http %s, code %s", response.status_code, code)
        return UnresolvedReason.ROUTING_UNAVAILABLE
    return reason
