"""Ranks places by name. Pure functions: no database.

Our own places and the map's towns are a few hundred short names, so they are compared in
memory, which also makes accents and capitals irrelevant.
"""

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from typing import Literal

from safarnama_api.discovery.search import normalise
from safarnama_api.routing.types import Point, straight_line_meters

Kind = Literal["destination", "attraction", "city", "town"]

# Two records with one name this close are the same town.
SAME_TOWN_METERS = 10_000
# How far away a city can be and still help to tell two small towns apart.
NEAR_CITY_METERS = 80_000
IN_CITY_METERS = 20_000
_KIND_ORDER: dict[Kind, int] = {"destination": 0, "city": 1, "town": 2, "attraction": 3}


@dataclass(frozen=True)
class KnownPlace:
    ref: str  # "place:naran" or "osm:node/123"
    kind: Kind
    name: str
    local_name: str | None
    category: str | None
    region: str | None
    aliases: tuple[str, ...]
    point: Point


def without_duplicates(places: Iterable[KnownPlace]) -> list[KnownPlace]:
    """Our own record of a town wins over the map's, and a city over a town."""
    kept: dict[str, list[KnownPlace]] = {}
    result = []
    for place in sorted(places, key=lambda p: (_KIND_ORDER[p.kind], p.ref)):
        names = [normalise(n) for n in (place.name, *place.aliases)]
        twins = kept.get(names[0], [])
        if any(straight_line_meters(place.point, t.point) <= SAME_TOWN_METERS for t in twins):
            continue
        for name in names:
            kept.setdefault(name, []).append(place)
        result.append(place)
    return result


def _rank(place: KnownPlace, needle: str) -> int | None:
    name = normalise(place.name)
    others = [normalise(n) for n in (*place.aliases, place.local_name) if n]
    if name == needle:
        return 0
    if needle in others:
        return 1
    if name.startswith(needle):
        return 2
    if any(needle in other for other in others):
        return 3
    if needle in name:
        return 4
    # "Hunza" is a region to us, and people still expect to find it.
    if place.kind == "destination" and place.region and needle in normalise(place.region):
        return 5
    return None


def is_exact(place: KnownPlace, query: str) -> bool:
    return _rank(place, normalise(query)) in (0, 1)


def search(places: Iterable[KnownPlace], query: str, limit: int) -> list[KnownPlace]:
    needle = normalise(query)
    if not needle:
        return []
    ranked = [(rank, p) for p in places if (rank := _rank(p, needle)) is not None]
    ranked.sort(key=lambda r: (r[0], _KIND_ORDER[r[1].kind], normalise(r[1].name), r[1].ref))
    return [place for _, place in ranked[:limit]]


def nearest(places: Iterable[KnownPlace], point: Point, max_meters: int) -> KnownPlace | None:
    """The closest town. In or beside a city, that is the city and not one of its suburbs."""
    towns = sorted(
        (meters, p.ref, p)
        for p in places
        if p.kind != "attraction" and (meters := straight_line_meters(point, p.point)) <= max_meters
    )
    cities = [p for meters, _, p in towns if p.kind == "city" and meters <= IN_CITY_METERS]
    return cities[0] if cities else towns[0][2] if towns else None


def nearby_city(places: Sequence[KnownPlace], town: KnownPlace) -> str | None:
    """A city to tell a small town by. Several towns share names such as Khanpur."""
    if town.kind != "town":
        return None
    cities = [p for p in places if p.kind == "city"]
    city = nearest(cities, town.point, NEAR_CITY_METERS)
    return city.name if city else None
