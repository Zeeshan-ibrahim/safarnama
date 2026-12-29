"""Plans a journey: routes, suggestions and warnings. Nothing is saved."""

from collections.abc import Iterable, Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime
from itertools import pairwise
from typing import Protocol

from geoalchemy2 import Geometry
from sqlalchemy import cast, func, select, text
from sqlalchemy.orm import Session, selectinload

from safarnama_api.domain.seasons import SeasonStatus, place_season
from safarnama_api.domain.vocabulary import PlaceKind, VerificationStatus
from safarnama_api.journey import overnight, rules
from safarnama_api.journey import schemas as out
from safarnama_api.persistence.models import Place, Region, RouteStop
from safarnama_api.review.apply import DriveCheck, drive_checks
from safarnama_api.review.schemas import Access
from safarnama_api.routing.service import plan_route
from safarnama_api.routing.types import (
    Point,
    ResolvedLeg,
    RouteProvider,
    RoutingError,
    UnresolvedLeg,
)
from safarnama_api.stops.nearby import find_nearby
from safarnama_api.stops.types import NearbyStop, StopKind

NEAR_ROUTE_METERS = 1000
NEAR_DESTINATION_METERS = 10_000
NEAR_STAY_METERS = 5000
NEAR_ATTRACTION_METERS = 20_000
MAX_NEARBY = 10
PASS_CATEGORY = "mountain pass"  # noqa: S105
PASS_METERS = 500
# A town from the map counts as one of our checked drive ends within this distance.
SAME_TOWN_METERS = 5000
# The engine's times are far too short on these roads until our team has checked them.
MOUNTAIN_REGIONS = frozenset({"hunza-gilgit", "naran-kaghan", "skardu-shigar-khaplu"})
NEAR_MOUNTAIN_PLACE_METERS = 5000

_REST = {StopKind.FOOD, StopKind.REST_AREA}
_SIGHTS = {StopKind.VIEWPOINT, StopKind.ATTRACTION}
_LEG_KINDS = _REST | _SIGHTS | {StopKind.FUEL}


class JourneyEngine(RouteProvider, Protocol):
    def detour_seconds(self, before: Point, stop: Point, after: Point) -> int | None:
        """Extra time to go before → stop → after, compared with before → after.

        None when the stop can't be reached by road or the engine has no answer.
        """
        ...


class UnknownStopError(Exception):
    """A stop doesn't exist, or has no location to route to."""


@dataclass(frozen=True)
class _Waypoint:
    info: out.StopInfo
    point: Point
    nights: int
    slug: str | None  # how our checked drives name this place


@dataclass(frozen=True)
class JourneyService:
    session: Session
    engine: JourneyEngine
    now: datetime
    max_road_gap_meters: int
    include_synthetic: bool = False
    mountain_regions: frozenset[str] = field(default=MOUNTAIN_REGIONS)

    def plan(self, journey: out.JourneyIn) -> out.JourneyOut:
        waypoints = [self._waypoint(s) for s in journey.stops]
        try:
            route = plan_route(
                self.engine,
                [w.point for w in waypoints],
                max_road_gap_meters=self.max_road_gap_meters,
                now=self.now,
            )
        except ValueError as exc:
            # Two different stops at exactly the same point.
            raise UnknownStopError(str(exc)) from exc
        checks = drive_checks(self.session)
        legs: list[out.LegOut] = []
        warnings: list[out.WarningOut] = []
        for index, leg in enumerate(route.legs):
            start, end = waypoints[index], waypoints[index + 1]
            check = _check(checks, start, end)
            legs.append(self._leg(leg, start, end, check, journey.style))
            if isinstance(leg, ResolvedLeg) and legs[-1].reason is None:
                warnings += self._leg_warnings(index, leg, legs[-1], check, journey.month)
            elif check is not None and check.problem:
                warnings.append(out.WarningOut(type=out.WarningType.DRIVE_PROBLEM, leg=index))
        warnings += _long_days(waypoints, legs)
        info = route.provenance.engine
        return out.JourneyOut(
            stops=[self._stop(w, w is waypoints[-1]) for w in waypoints],
            legs=legs,
            totals=_totals(legs),
            warnings=warnings,
            source=out.RouteSource(
                engine=info.engine,
                engine_version=info.version,
                map_source=info.map_source,
                map_date=info.map_data_date,
                calculated_at=route.provenance.calculated_at,
            ),
        )

    def add(self, request: out.AddIn) -> out.AddOut:
        """Puts a new stop where it adds the least driving, never before the start or
        after the destination. The traveller can move it."""
        journey = request.journey
        new = self._waypoint(out.StopIn(ref=request.ref))
        points = [self._waypoint(s).point for s in journey.stops]
        legs = list(pairwise(points))
        drives = {d for a, b in legs for d in ((a, b), (a, new.point), (new.point, b))}
        with ThreadPoolExecutor(max_workers=8) as pool:
            seconds = dict(zip(drives, pool.map(self._drive_seconds, drives), strict=True))
        known = []
        for leg, (a, b) in enumerate(legs):
            there, back = seconds[a, new.point], seconds[new.point, b]
            if there is not None and back is not None:
                known.append((there + back - (seconds[a, b] or 0), leg))
        # Without any road there is no best place. The plan then says which leg is missing.
        index = min(known)[1] + 1 if known else len(points) - 1
        stops = [*journey.stops]
        stops.insert(index, out.StopIn(ref=request.ref))
        return out.AddOut(
            index=index, journey=self.plan(journey.model_copy(update={"stops": stops}))
        )

    def _drive_seconds(self, ends: tuple[Point, Point]) -> int | None:
        # The engine's quick table has no answers for long drives, so this asks for routes.
        try:
            return self.engine.drive(*ends).duration_seconds
        except RoutingError:
            return None

    def suggest(self, trip: out.TripIn) -> out.TripOut:
        """Adds nights on the way, so that no day has too much driving."""
        ends = [self._waypoint(out.StopIn(ref=ref)) for ref in (trip.start, trip.destination)]
        try:
            route = plan_route(
                self.engine,
                [w.point for w in ends],
                max_road_gap_meters=self.max_road_gap_meters,
                now=self.now,
            )
        except ValueError as exc:
            raise UnknownStopError(str(exc)) from exc
        (leg,) = route.legs
        if isinstance(leg, UnresolvedLeg):
            return out.TripOut(reason=out.LegReason(leg.reason.value))
        start, destination = ends
        check = _check(drive_checks(self.session), start, destination)
        if check is not None and check.access is Access.NO_ROAD:
            return out.TripOut(reason=out.LegReason.NO_ROAD_CONFIRMED)
        confirmed = check.drive_minutes if check is not None else None
        minutes = confirmed or round(leg.path.duration_seconds / 60)
        near = [
            s
            for s in overnight.find(
                self.session,
                _line(leg).split(";")[1],
                include_synthetic=self.include_synthetic,
            )
            if s.ref not in (trip.start, trip.destination)
        ]
        nights = [
            out.StopIn(ref=s.ref, nights=overnight.nights_at(s.ours, trip.style))
            for s in overnight.choose(near, minutes, trip.style)
        ][: out.MAX_STOPS - 2]
        ours = destination.info.kind == "destination"
        return out.TripOut(
            stops=[
                out.StopIn(ref=trip.start),
                *nights,
                out.StopIn(ref=trip.destination, nights=overnight.nights_at(ours, trip.style)),
            ]
        )

    # --- Stops ---

    def _waypoint(self, stop: out.StopIn) -> _Waypoint:
        source, key = stop.ref.split(":", 1)
        if source == "place":
            point = cast(Place.location, Geometry)
            query = select(Place, func.ST_Y(point), func.ST_X(point)).where(
                Place.slug == key,
                Place.location.is_not(None),
                Place.is_synthetic.in_([False, self.include_synthetic]),
            )
            row = self.session.execute(query).one_or_none()
            if row is None:
                raise UnknownStopError(stop.ref)
            place, lat, lon = row
            return _Waypoint(_place_info(place, lat, lon), Point(lat, lon), stop.nights, place.slug)
        point = cast(RouteStop.location, Geometry)
        found = self.session.execute(
            select(RouteStop, func.ST_Y(point), func.ST_X(point)).where(RouteStop.osm_key == key)
        ).one_or_none()
        if found is None:
            raise UnknownStopError(stop.ref)
        osm, lat, lon = found
        info = out.StopInfo(
            ref=stop.ref,
            kind=StopKind(osm.kind),
            subtype=osm.subtype,
            name=osm.name,
            local_name=osm.local_name,
            location=out.LatLon(lat=lat, lon=lon),
        )
        slug = self._checked_slug(Point(lat, lon)) if osm.kind == StopKind.TOWN else None
        return _Waypoint(info, Point(lat, lon), stop.nights, slug)

    def _checked_slug(self, point: Point) -> str | None:
        """Our name for this town, if it is an end of a drive that our team checks."""
        slug: str | None = self.session.scalar(
            text("""
                SELECT slug FROM (
                    SELECT split_part(ref, ':', 2) AS slug, start_location AS location FROM drives
                    UNION SELECT split_part(ref, ':', 3), end_location FROM drives
                ) ends
                WHERE ST_DWithin(location, CAST(:point AS geography), :meters)
                ORDER BY ST_Distance(location, CAST(:point AS geography)), slug LIMIT 1
            """),
            {"point": _wkt(point), "meters": SAME_TOWN_METERS},
        )
        return slug

    def _stop(self, waypoint: _Waypoint, last: bool) -> out.JourneyStop:
        stays: list[out.StopInfo] = []
        attractions: list[out.StopInfo] = []
        if waypoint.nights or last:
            stays = self._around(waypoint, StopKind.STAY, NEAR_STAY_METERS)
            attractions = self._around(waypoint, StopKind.ATTRACTION, NEAR_ATTRACTION_METERS)
        return out.JourneyStop(
            **waypoint.info.model_dump(),
            nights=waypoint.nights,
            stays=stays,
            attractions=attractions,
        )

    def _around(self, waypoint: _Waypoint, kind: StopKind, meters: int) -> list[out.StopInfo]:
        # A tiny line: the search works on lines.
        here = waypoint.point
        found = find_nearby(
            self.session,
            [here, Point(here.lat, here.lon + 0.00001)],
            route_meters=1,
            kinds={kind},
            max_distance_meters=meters,
            include_synthetic=self.include_synthetic,
        )
        found.sort(key=lambda s: (s.meters_from_route, s.ref))
        return [_info(s) for s in found if s.ref != waypoint.info.ref][:MAX_NEARBY]

    # --- Legs ---

    def _leg(
        self,
        leg: ResolvedLeg | UnresolvedLeg,
        start: _Waypoint,
        end: _Waypoint,
        check: DriveCheck | None,
        style: out.Style,
    ) -> out.LegOut:
        result = out.LegOut(from_ref=start.info.ref, to_ref=end.info.ref)
        if check is not None and check.access is Access.NO_ROAD:
            result.reason = out.LegReason.NO_ROAD_CONFIRMED
            return result
        if isinstance(leg, UnresolvedLeg):
            result.reason = out.LegReason(leg.reason.value)
            return result
        confirmed = check.drive_minutes if check is not None else None
        result.distance_meters = leg.path.distance_meters
        result.drive_minutes = confirmed or max(1, round(leg.path.duration_seconds / 60))
        result.time_basis = out.TimeBasis.CONFIRMED if confirmed else out.TimeBasis.ESTIMATE
        result.access = check.access if check is not None else None
        result.line = [(p.lon, p.lat) for p in leg.path.line]
        used = {start.info.ref, end.info.ref}
        self._suggest(result, leg, style, used)
        result.destinations = self._destinations(leg, used)
        return result

    def _destinations(self, leg: ResolvedLeg, used: set[str]) -> list[out.StopInfo]:
        """Our own destinations close to the road, as ideas for another stop."""
        point = cast(Place.location, Geometry)
        line = func.ST_GeogFromText(_line(leg))
        rows = self.session.execute(
            select(Place, func.ST_Y(point), func.ST_X(point))
            .where(
                Place.kind == PlaceKind.DESTINATION,
                Place.is_synthetic.in_([False, self.include_synthetic]),
                func.ST_DWithin(Place.location, line, NEAR_DESTINATION_METERS),
            )
            .order_by(func.ST_LineLocatePoint(cast(line, Geometry), point), Place.slug)
        )
        found = [_place_info(place, lat, lon) for place, lat, lon in rows]
        return [info for info in found if info.ref not in used]

    def _nearby(self, leg: ResolvedLeg, kinds: set[StopKind]) -> list[NearbyStop]:
        if len(leg.path.line) < 2:
            return []
        return find_nearby(
            self.session,
            leg.path.line,
            route_meters=leg.path.distance_meters,
            kinds=kinds,
            max_distance_meters=NEAR_ROUTE_METERS,
            include_synthetic=self.include_synthetic,
        )

    def _suggest(
        self, result: out.LegOut, leg: ResolvedLeg, style: out.Style, used: set[str]
    ) -> None:
        meters, minutes = leg.path.distance_meters, result.drive_minutes or 0
        stops = [s for s in self._nearby(leg, _LEG_KINDS) if s.ref not in used]

        # Where breaks are due, in metres. Time is assumed to pass evenly along the leg.
        due = [
            (t / minutes * meters, "rest", _REST, rules.BREAK_EVERY_MINUTES / minutes * meters / 3)
            for t in rules.targets(minutes, rules.BREAK_EVERY_MINUTES)
        ]
        due += [
            (t, "fuel", {StopKind.FUEL}, rules.FUEL_EVERY_METERS / 3)
            for t in rules.targets(meters, rules.FUEL_EVERY_METERS)
        ]
        chosen = [rules.candidates(stops, kinds, at, window) for at, _, kinds, window in due]
        sights = [
            s
            for s in stops
            if style is out.Style.EXPLORE and s.kind in _SIGHTS and rules.is_on_the_way(s, meters)
        ]
        # Our own places first, then those closest to the road.
        sights.sort(key=lambda s: (not s.ref.startswith("place:"), s.meters_from_route, s.ref))
        sights = sights[: rules.CHECKED]

        detours = self._detours(leg, [s for group in [*chosen, sights] for s in group])
        for (at, purpose, _, window), group in zip(due, chosen, strict=True):
            options = rules.best_options(group, detours, at, window)
            if options:
                result.breaks.append(
                    out.Break(
                        purpose="rest" if purpose == "rest" else "fuel",
                        meters_from_leg_start=round(at),
                        options=[_suggestion(s, detours) for s in options],
                    )
                )
        result.breaks.sort(key=lambda b: b.meters_from_leg_start)
        easy = [s for s in sights if detours.get(s.ref, 9999) <= rules.MAX_SIGHT_DETOUR_MINUTES][
            : rules.MAX_SIGHTS
        ]
        easy.sort(key=lambda s: s.meters_along_route)
        result.sights = [_suggestion(s, detours) for s in easy]

    def _detours(self, leg: ResolvedLeg, stops: Iterable[NearbyStop]) -> dict[str, int]:
        """Real extra minutes, by stop. Being close to a road doesn't mean having an exit."""
        unique = {s.ref: s for s in stops}
        if not unique:
            return {}
        line = rules.LinePositions(leg.path.line, leg.path.distance_meters)

        def look_up(stop: NearbyStop) -> int | None:
            before = line.at(stop.meters_along_route - rules.ANCHOR_METERS)
            after = line.at(stop.meters_along_route + rules.ANCHOR_METERS)
            return self.engine.detour_seconds(before, stop.point, after)

        with ThreadPoolExecutor(max_workers=8) as pool:
            seconds = pool.map(look_up, unique.values())
            return {
                ref: round(s / 60) for ref, s in zip(unique, seconds, strict=True) if s is not None
            }

    # --- Warnings ---

    def _leg_warnings(
        self,
        index: int,
        leg: ResolvedLeg,
        result: out.LegOut,
        check: DriveCheck | None,
        month: int | None,
    ) -> list[out.WarningOut]:
        kinds = out.WarningType
        found = self._passes(index, leg, month)
        if result.access is Access.JEEP:
            found.append(out.WarningOut(type=kinds.JEEP_NEEDED, leg=index))
        if check is not None and check.problem:
            found.append(out.WarningOut(type=kinds.DRIVE_PROBLEM, leg=index))
        if result.time_basis is out.TimeBasis.ESTIMATE and self._in_mountains(leg):
            found.append(out.WarningOut(type=kinds.MOUNTAIN_ESTIMATE, leg=index))
        for gap in rules.fuel_gaps(self._nearby(leg, {StopKind.FUEL}), leg.path.distance_meters):
            found.append(
                out.WarningOut(
                    type=kinds.NO_FUEL_LISTED,
                    leg=index,
                    from_meters=gap.start_meters,
                    to_meters=gap.end_meters,
                )
            )
        return found

    def _passes(self, index: int, leg: ResolvedLeg, month: int | None) -> list[out.WarningOut]:
        """Passes on the road, unless our team confirmed they are open in that month."""
        point = cast(Place.location, Geometry)
        rows = self.session.execute(
            select(Place, func.ST_Y(point), func.ST_X(point))
            .options(selectinload(Place.seasonal_windows))
            .where(
                Place.category == PASS_CATEGORY,
                Place.is_synthetic.in_([False, self.include_synthetic]),
                func.ST_DWithin(Place.location, func.ST_GeogFromText(_line(leg)), PASS_METERS),
            )
            .order_by(Place.slug)
        ).all()
        found = []
        for place, lat, lon in rows:
            windows = [
                (w.start_month, w.end_month)
                for w in place.seasonal_windows
                if w.verification_status == VerificationStatus.VERIFIED
                and place.verification_status == VerificationStatus.VERIFIED
            ]
            if not windows:
                kind = out.WarningType.PASS_NOT_CONFIRMED
            elif month is None:
                kind = out.WarningType.PASS_SEASONAL
            elif place_season(windows, month) is SeasonStatus.IN_STATED_SEASON:
                continue
            else:
                kind = out.WarningType.PASS_OUT_OF_SEASON
            found.append(
                out.WarningOut(
                    type=kind,
                    leg=index,
                    place_ref=f"place:{place.slug}",
                    place_name=place.canonical_name,
                    location=out.LatLon(lat=lat, lon=lon),
                    seasons=[out.Season(start_month=a, end_month=b) for a, b in windows],
                )
            )
        return found

    def _in_mountains(self, leg: ResolvedLeg) -> bool:
        return bool(
            self.session.scalar(
                select(
                    select(Place.id)
                    .join(Region)
                    .where(
                        Region.slug.in_(self.mountain_regions),
                        func.ST_DWithin(
                            Place.location,
                            func.ST_GeogFromText(_line(leg)),
                            NEAR_MOUNTAIN_PLACE_METERS,
                        ),
                    )
                    .exists()
                )
            )
        )


def _wkt(point: Point) -> str:
    return f"SRID=4326;POINT({point.lon} {point.lat})"


def _line(leg: ResolvedLeg) -> str:
    points = leg.path.line if len(leg.path.line) > 1 else leg.path.line * 2
    return "SRID=4326;LINESTRING(" + ",".join(f"{p.lon} {p.lat}" for p in points) + ")"


def _place_info(place: Place, lat: float, lon: float) -> out.StopInfo:
    return out.StopInfo(
        ref=f"place:{place.slug}",
        kind=StopKind.ATTRACTION if place.kind == PlaceKind.ATTRACTION else "destination",
        subtype=place.category,
        name=place.canonical_name,
        local_name=None,
        location=out.LatLon(lat=lat, lon=lon),
    )


def _info(stop: NearbyStop) -> out.StopInfo:
    return out.StopInfo(
        ref=stop.ref,
        kind=stop.kind,
        subtype=stop.subtype,
        name=stop.name,
        local_name=stop.local_name,
        location=out.LatLon(lat=stop.point.lat, lon=stop.point.lon),
    )


def _suggestion(stop: NearbyStop, detours: dict[str, int]) -> out.Suggestion:
    return out.Suggestion(
        **_info(stop).model_dump(),
        detour_minutes=detours[stop.ref],
        meters_from_leg_start=stop.meters_along_route,
    )


def _check(
    checks: dict[tuple[str, str], DriveCheck], start: _Waypoint, end: _Waypoint
) -> DriveCheck | None:
    """Our team's answer for this drive. An answer for one direction serves both."""
    if start.slug is None or end.slug is None:
        return None
    return checks.get((start.slug, end.slug)) or checks.get((end.slug, start.slug))


def _basis(legs: Sequence[out.LegOut]) -> out.TimeBasis:
    confirmed = all(leg.time_basis is out.TimeBasis.CONFIRMED for leg in legs)
    return out.TimeBasis.CONFIRMED if confirmed else out.TimeBasis.ESTIMATE


def _totals(legs: Sequence[out.LegOut]) -> out.Totals | None:
    """None if any leg is missing: a partial sum would look like the whole journey."""
    distances = [leg.distance_meters for leg in legs if leg.distance_meters is not None]
    minutes = [leg.drive_minutes for leg in legs if leg.drive_minutes is not None]
    if len(distances) != len(legs) or len(minutes) != len(legs):
        return None
    return out.Totals(
        distance_meters=sum(distances), drive_minutes=sum(minutes), time_basis=_basis(legs)
    )


def _long_days(waypoints: Sequence[_Waypoint], legs: Sequence[out.LegOut]) -> list[out.WarningOut]:
    """Too much driving between two nights. Days with a missing leg can't be judged."""
    found = []
    first = 0
    for index in range(len(legs)):
        if index < len(legs) - 1 and not waypoints[index + 1].nights:
            continue
        minutes = [leg.drive_minutes for leg in legs[first : index + 1]]
        known = sum(m for m in minutes if m is not None)
        if known > rules.LONG_DAY_MINUTES:
            found.append(
                out.WarningOut(type=out.WarningType.LONG_DAY, leg=first, drive_minutes=known)
            )
        first = index + 1
    return found
