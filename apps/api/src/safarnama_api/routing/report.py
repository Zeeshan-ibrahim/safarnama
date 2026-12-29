"""`safarnama-route-report`: sample legs for people to review. Prints Markdown."""

import argparse
import sys
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

import yaml
from pydantic import BaseModel, ConfigDict, Field

from safarnama_api.config import get_settings
from safarnama_api.domain.vocabulary import PlaceKind
from safarnama_api.importer.validate import validate_paths
from safarnama_api.routing.service import plan_route
from safarnama_api.routing.types import (
    Leg,
    Point,
    ResolvedLeg,
    Route,
    RouteProvider,
    UnresolvedReason,
)
from safarnama_api.routing.valhalla import ValhallaProvider

REASONS = {
    UnresolvedReason.NO_ROAD_NEARBY: "No drivable road close enough",
    UnresolvedReason.NO_ROUTE: "No drivable connection",
    UnresolvedReason.ROUTING_UNAVAILABLE: "Routing engine unavailable",
}


class _Model(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ReportPoint(_Model):
    name: str
    lat: float
    lon: float
    source: str | None


class ReportConfig(_Model):
    points: dict[str, ReportPoint]
    journeys: list[list[str]] = Field(min_length=1)


@dataclass(frozen=True)
class Stop:
    name: str
    point: Point


@dataclass(frozen=True)
class Section:
    title: str
    journeys: list[list[Stop]]


def build_sections(config_path: Path, place_files: Sequence[Path]) -> list[Section]:
    config = ReportConfig.model_validate(yaml.safe_load(config_path.read_text()))
    report = validate_paths(list(place_files))
    if not report.ok:
        raise ValueError("place files have validation errors: run `make data-validate`")
    places = [p for f in report.files for p in f.data.places]
    stops = {slug: Stop(p.name, Point(p.lat, p.lon)) for slug, p in config.points.items()}
    for p in places:
        if p.location is not None:
            stops[p.slug] = Stop(p.canonical_name, Point(p.location.lat, p.location.lon))
    unknown = sorted({s for journey in config.journeys for s in journey} - set(stops))
    if unknown:
        raise ValueError(f"no coordinates for: {', '.join(unknown)}")
    attractions = [
        [stops[p.parent], stops[p.slug]]
        for p in places
        if p.kind is PlaceKind.ATTRACTION and p.parent in stops and p.slug in stops
    ]
    return [
        Section("Journeys", [[stops[s] for s in journey] for journey in config.journeys]),
        Section("From each destination to its attractions", attractions),
    ]


def duration_text(seconds: int) -> str:
    minutes = round(seconds / 60)
    return f"{minutes // 60} h {minutes % 60:02d} min" if minutes >= 60 else f"{minutes} min"


def _speed_text(leg: ResolvedLeg) -> str:
    if leg.path.duration_seconds == 0:
        return ""
    return f"{leg.path.distance_meters / leg.path.duration_seconds * 3.6:.0f} km/h"


def _row(start: Stop, end: Stop, leg: Leg) -> str:
    gap = "" if leg.gaps is None else f"{leg.gaps.start_meters} m / {leg.gaps.end_meters} m"
    if isinstance(leg, ResolvedLeg):
        km = f"{leg.path.distance_meters / 1000:.1f} km"
        cells = [km, duration_text(leg.path.duration_seconds), _speed_text(leg)]
        cells += [gap, "Route found"]
    else:
        cells = ["", "", "", gap, REASONS[leg.reason]]
    return "| " + " | ".join([start.name, end.name, *cells, ""]) + " |"


def render(sections: Sequence[Section], routes: Sequence[Sequence[Route]], max_gap: int) -> str:
    every = [route for group in routes for route in group]
    legs = [leg for route in every for leg in route.legs]
    provenance = every[0].provenance
    engine = provenance.engine
    found = sum(isinstance(leg, ResolvedLeg) for leg in legs)
    out = [
        "# Route report",
        "",
        "Sample drives for review. **Estimates only, not travel advice.** Times ignore traffic,"
        " weather, road closures and breaks, and nobody has checked them locally.",
        "",
        f"- **Calculated:** {provenance.calculated_at:%Y-%m-%d %H:%M} UTC",
        f"- **Engine:** {engine.engine} {engine.version or '(version unknown)'}",
        f"- **Map data:** {engine.map_source}, dated {engine.map_data_date or 'unknown'}",
        f"- **Result:** {found} of {len(legs)} legs found",
        "",
        "**Road gap** is the straight-line distance between each place and where the route starts"
        f" and ends. Over {max_gap} m, the route is rejected.",
        "",
        "**For local drivers:** write your usual driving time without breaks, and anything wrong"
        " with the route. High average speeds on mountain roads need the closest look.",
    ]
    for section, group in zip(sections, routes, strict=True):
        out += [
            "",
            f"## {section.title}",
            "",
            "| From | To | Distance | Drive time | Average speed | Road gap (from / to) | Result |"
            " Driver check |",
            "|---|---|---|---|---|---|---|---|",
        ]
        for stops, route in zip(section.journeys, group, strict=True):
            out += [
                _row(a, b, leg) for a, b, leg in zip(stops, stops[1:], route.legs, strict=False)
            ]
            distance, duration = route.total_distance_meters, route.total_duration_seconds
            if len(route.legs) > 1:
                total = (
                    ["Not available", "", "", "", "A leg is missing"]
                    if distance is None or duration is None
                    else [f"{distance / 1000:.1f} km", duration_text(duration), "", "", ""]
                )
                ends = [f"**Total:** {stops[0].name}", stops[-1].name]
                out.append("| " + " | ".join([*ends, *total, ""]) + " |")
    return "\n".join(out) + "\n"


def run(
    provider: RouteProvider, sections: Sequence[Section], *, max_gap: int, now: datetime
) -> str:
    routes = [
        [
            plan_route(provider, [s.point for s in stops], max_road_gap_meters=max_gap, now=now)
            for stops in section.journeys
        ]
        for section in sections
    ]
    return render(sections, routes, max_gap)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="safarnama-route-report")
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("places", nargs="+", type=Path)
    args = parser.parse_args(argv)
    settings = get_settings()
    provider = ValhallaProvider(
        str(settings.routing_url) if settings.routing_url else None,
        timeout_seconds=settings.routing_timeout_seconds,
        map_data_date=settings.routing_map_date,
    )
    try:
        if provider.info().version is None:
            print("the routing engine isn't running: try `make routing-up`", file=sys.stderr)
            return 1
        sections = build_sections(args.config, args.places)
        text = run(
            provider,
            sections,
            max_gap=settings.routing_max_road_gap_meters,
            now=datetime.now(UTC),
        )
    except ValueError as exc:
        print(f"cannot build the report: {exc}", file=sys.stderr)
        return 1
    finally:
        provider.close()
    args.output.write_text(text)
    print(f"wrote {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
