from collections.abc import Sequence
from dataclasses import dataclass

from geoalchemy2 import Geometry
from pydantic import BaseModel, Field
from sqlalchemy import cast, func, select
from sqlalchemy.orm import Session

from safarnama_api.domain.vocabulary import PlaceKind
from safarnama_api.persistence.models import Place, Region, RouteStop
from safarnama_api.places import search
from safarnama_api.places.search import Kind, KnownPlace
from safarnama_api.routing.types import Point
from safarnama_api.stops.types import StopKind

# Farther than this from any town, "the nearest town" would be misleading.
NEAREST_METERS = 50_000


class PlaceOption(BaseModel):
    ref: str
    kind: Kind
    name: str
    local_name: str | None
    category: str | None
    region: str | None
    near: str | None  # a city close to a small town
    exact: bool  # the whole name or another name of the place was typed


class Position(BaseModel):
    """Where someone is. Used once to find a town, and never stored or logged."""

    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)


@dataclass(frozen=True)
class PlaceService:
    session: Session
    include_synthetic: bool = False

    def search(self, query: str, limit: int) -> list[PlaceOption]:
        known = self._known()
        return [
            _option(known, p, search.is_exact(p, query)) for p in search.search(known, query, limit)
        ]

    def lookup(self, refs: Sequence[str]) -> list[PlaceOption]:
        """The places with these refs, in the order asked for. Unknown ones are left out."""
        known = self._all()
        by_ref = {p.ref: p for p in known}
        return [_option(known, by_ref[ref], True) for ref in refs if ref in by_ref]

    def nearest(self, position: Position) -> PlaceOption | None:
        known = self._known()
        place = search.nearest(known, Point(position.lat, position.lon), NEAREST_METERS)
        return _option(known, place, True) if place else None

    def _known(self) -> list[KnownPlace]:
        return search.without_duplicates(self._all())

    def _all(self) -> list[KnownPlace]:
        point = cast(Place.location, Geometry)
        own = self.session.execute(
            select(Place, Region.name, func.ST_Y(point), func.ST_X(point))
            .join(Region, Place.region_id == Region.id)
            .where(
                Place.location.is_not(None),
                Place.hidden.is_(False),
                Place.is_synthetic.in_([False, self.include_synthetic]),
            )
        )
        places = [
            KnownPlace(
                ref=f"place:{place.slug}",
                kind="attraction" if place.kind == PlaceKind.ATTRACTION else "destination",
                name=place.canonical_name,
                local_name=None,
                category=place.category,
                region=region,
                aliases=tuple(place.aliases),
                point=Point(lat, lon),
            )
            for place, region, lat, lon in own
        ]
        point = cast(RouteStop.location, Geometry)
        towns = self.session.execute(
            select(
                RouteStop.osm_key,
                RouteStop.subtype,
                RouteStop.name,
                RouteStop.local_name,
                func.ST_Y(point),
                func.ST_X(point),
            ).where(RouteStop.kind == StopKind.TOWN.value)
        )
        return places + [
            KnownPlace(
                ref=f"osm:{key}",
                kind="city" if subtype == "city" else "town",
                name=name,
                local_name=local_name,
                category=None,
                region=None,
                aliases=(),
                point=Point(lat, lon),
            )
            for key, subtype, name, local_name, lat, lon in towns
        ]


def _option(known: Sequence[KnownPlace], place: KnownPlace, exact: bool) -> PlaceOption:
    return PlaceOption(
        ref=place.ref,
        kind=place.kind,
        name=place.name,
        local_name=place.local_name,
        category=place.category,
        region=place.region,
        near=search.nearby_city(known, place),
        exact=exact,
    )
