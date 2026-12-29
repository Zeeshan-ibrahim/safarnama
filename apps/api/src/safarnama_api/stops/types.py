from collections.abc import Mapping
from dataclasses import dataclass, field
from enum import StrEnum

from safarnama_api.routing.types import Point


class StopKind(StrEnum):
    FUEL = "fuel"
    CHARGING = "charging"
    FOOD = "food"
    REST_AREA = "rest_area"
    VIEWPOINT = "viewpoint"
    ATTRACTION = "attraction"
    STAY = "stay"
    TOWN = "town"


@dataclass(frozen=True)
class OsmStop:
    """One usable stop read from OpenStreetMap."""

    osm_key: str  # e.g. "node/123". Stays the same between map updates.
    kind: StopKind
    subtype: str  # OpenStreetMap's own value, e.g. "guest_house"
    name: str | None
    local_name: str | None
    wikidata_id: str | None
    details: Mapping[str, str]
    point: Point


@dataclass(frozen=True)
class NearbyStop:
    ref: str  # "osm:node/123" or "place:baltit-fort"
    kind: StopKind
    subtype: str | None
    name: str | None
    local_name: str | None
    point: Point
    # Straight line to the nearest part of the route. Not a driving distance: the stop
    # may be across a river or beside a motorway with no exit.
    meters_from_route: int
    # Approximate position, for ordering and spacing stops.
    meters_along_route: int
    details: Mapping[str, str] = field(default_factory=dict)
