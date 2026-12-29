"""`safarnama-stops`: import stops from the map file, and report what lies along a route."""

import argparse
import sys
from collections import Counter
from collections.abc import Sequence
from datetime import UTC, date, datetime
from itertools import pairwise
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from safarnama_api.config import get_settings
from safarnama_api.importer.load import LoadRefusedError, ensure_local_database
from safarnama_api.routing.report import Stop, build_sections
from safarnama_api.routing.service import plan_route
from safarnama_api.routing.types import ResolvedLeg, RouteProvider
from safarnama_api.routing.valhalla import ValhallaProvider
from safarnama_api.stops.load import SuspiciousExtractionError, replace_stops
from safarnama_api.stops.nearby import find_nearby
from safarnama_api.stops.osm import extract
from safarnama_api.stops.types import NearbyStop, StopKind

REPORT_DISTANCE_METERS = 1000


def _load(pbf: Path, map_date: date, database_url: str) -> int:
    extraction = extract(pbf)
    engine = create_engine(database_url)
    try:
        with Session(engine) as session, session.begin():
            replace_stops(session, extraction, map_date)
    except SuspiciousExtractionError as exc:
        print(f"nothing changed: {exc}", file=sys.stderr)
        return 1
    finally:
        engine.dispose()
    print(f"loaded {len(extraction.stops)} stops, map data from {map_date}")
    for kind, count in Counter(s.kind for s in extraction.stops).most_common():
        print(f"  {kind:12} {count}")
    print("skipped:")
    for reason, count in extraction.skipped.most_common():
        print(f"  {reason:50} {count}")
    return 0


def longest_gap_km(stops: Sequence[NearbyStop], route_meters: int) -> int:
    """The longest stretch without a stop, counting from the start and to the end."""
    marks = [0, *sorted(s.meters_along_route for s in stops), route_meters]
    return round(max(b - a for a, b in pairwise(marks)) / 1000)


def render_leg(start: Stop, end: Stop, meters: int, stops: Sequence[NearbyStop]) -> str:
    out = [
        f"## {start.name} to {end.name} ({meters / 1000:.0f} km)",
        "",
        "| Kind | Found | Longest stretch without one | Examples, in travel order |",
        "|---|---|---|---|",
    ]
    for kind in StopKind:
        found = [s for s in stops if s.kind is kind]
        named = [s.name.replace("|", "/") for s in found if s.name]
        step = max(1, len(named) // 4)
        gap = f"{longest_gap_km(found, meters)} km" if found else ""
        out.append(f"| {kind} | {len(found)} | {gap} | {', '.join(named[::step][:4])} |")
    return "\n".join(out)


def _report(
    provider: RouteProvider, config: Path, places: list[Path], database_url: str, output: Path
) -> int:
    legs: dict[tuple[str, str], tuple[Stop, Stop]] = {}
    for journey in build_sections(config, places)[0].journeys:
        for a, b in pairwise(journey):
            legs[(a.name, b.name)] = (a, b)
    parts = [
        "# Stops report",
        "",
        "What the map data has along our sample drives, for review. Internal only.",
        "",
        f"- Counts stops within {REPORT_DISTANCE_METERS} m of the road in a **straight line**."
        " Some can't be reached from it, for example beside a motorway with no exit.",
        f"- Map data: {provider.info().map_source}, dated {provider.info().map_data_date}",
    ]
    engine = create_engine(database_url)
    try:
        with Session(engine) as session:
            for a, b in legs.values():
                leg = plan_route(
                    provider,
                    [a.point, b.point],
                    max_road_gap_meters=get_settings().routing_max_road_gap_meters,
                    now=datetime.now(UTC),
                ).legs[0]
                if not isinstance(leg, ResolvedLeg):
                    continue
                stops = find_nearby(
                    session,
                    leg.path.line,
                    route_meters=leg.path.distance_meters,
                    kinds=set(StopKind),
                    max_distance_meters=REPORT_DISTANCE_METERS,
                )
                parts += ["", render_leg(a, b, leg.path.distance_meters, stops)]
    finally:
        engine.dispose()
    output.write_text("\n".join(parts) + "\n")
    print(f"wrote {output}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="safarnama-stops")
    sub = parser.add_subparsers(dest="command", required=True)
    load = sub.add_parser("load", help="replace the stops in a LOCAL database")
    load.add_argument("--map", type=Path, required=True)
    load.add_argument("--map-date", type=date.fromisoformat, required=True)
    report = sub.add_parser("report", help="write what lies along the sample drives")
    report.add_argument("--config", type=Path, required=True)
    report.add_argument("--output", type=Path, required=True)
    report.add_argument("places", nargs="+", type=Path)
    for cmd in (load, report):
        cmd.add_argument("--database-url", required=True)
    args = parser.parse_args(argv)
    try:
        ensure_local_database(args.database_url)
    except LoadRefusedError as exc:
        print(f"refused: {exc}", file=sys.stderr)
        return 2
    if args.command == "load":
        return _load(args.map, args.map_date, args.database_url)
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
        return _report(provider, args.config, args.places, args.database_url, args.output)
    finally:
        provider.close()


if __name__ == "__main__":
    raise SystemExit(main())
