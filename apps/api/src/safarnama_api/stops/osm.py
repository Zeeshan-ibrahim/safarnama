"""Reads stops from an OpenStreetMap file. `classify` holds the rules and is pure."""

import re
from collections import Counter
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path

from safarnama_api.routing.types import Point
from safarnama_api.stops.types import OsmStop, StopKind

# Checked in order: the first match wins.
_KINDS: tuple[tuple[str, str, StopKind], ...] = (
    ("amenity", "fuel", StopKind.FUEL),
    ("amenity", "charging_station", StopKind.CHARGING),
    ("highway", "services", StopKind.REST_AREA),
    ("highway", "rest_area", StopKind.REST_AREA),
    # Not "hostel": in Pakistan these are nearly all student hostels.
    ("tourism", "hotel", StopKind.STAY),
    ("tourism", "guest_house", StopKind.STAY),
    ("tourism", "motel", StopKind.STAY),
    ("amenity", "restaurant", StopKind.FOOD),
    ("amenity", "fast_food", StopKind.FOOD),
    ("amenity", "cafe", StopKind.FOOD),
    ("amenity", "food_court", StopKind.FOOD),
    ("tourism", "viewpoint", StopKind.VIEWPOINT),
    ("tourism", "attraction", StopKind.ATTRACTION),
    ("tourism", "museum", StopKind.ATTRACTION),
    ("place", "city", StopKind.TOWN),
    ("place", "town", StopKind.TOWN),
)
TAGS = tuple((key, value) for key, value, _ in _KINDS)

# Useful on the road even when nobody has recorded a name.
_NAME_OPTIONAL = {StopKind.FUEL, StopKind.CHARGING, StopKind.REST_AREA}
_DETAILS = ("brand", "cuisine", "opening_hours", "website", "stars")
_QID = re.compile(r"^Q[1-9][0-9]*$")
_MAX_NAME = 200

# Most "viewpoints" in the map data are homes, offices and junctions, some with a person's
# name and address. Keep only those named after scenery.
_SCENERY = re.compile(
    r"view|scenic|panoram|lookout|sunset|sunrise|peak|\btop\b|\bpass\b|lake|valley|waterfall"
    r"|abshar|glacier|meadow|cliff|hill|mountain|\bsar\b|\bcones\b|bridge|\bdam\b|\bfort\b"
    r"|نظار|چوٹی|جھیل|درہ",
    re.IGNORECASE,
)
_NUMBER = r"\s*(#|no\b\.?|number\b)\s*[-\w]*\d"
_HOME = re.compile(rf"\b(h|house|flat|street|st){_NUMBER}", re.IGNORECASE)


@dataclass
class Extraction:
    stops: list[OsmStop] = field(default_factory=list)
    skipped: Counter[str] = field(default_factory=Counter)


@dataclass(frozen=True)
class Classified:
    kind: StopKind
    subtype: str
    name: str | None
    local_name: str | None
    wikidata_id: str | None
    details: dict[str, str]


def _text(tags: Mapping[str, str], key: str) -> str | None:
    value = " ".join(tags.get(key, "").split())
    return value[:_MAX_NAME] or None


def classify(tags: Mapping[str, str]) -> Classified | str | None:
    """The stop these tags describe, the reason it was skipped, or None if it isn't a stop."""
    match = next(((v, kind) for k, v, kind in _KINDS if tags.get(k) == v), None)
    if match is None:
        return None
    subtype, kind = match
    if tags.get("disused") == "yes" or tags.get("abandoned") == "yes":
        return "closed down"
    if tags.get("access") in {"private", "no"}:
        return "not open to the public"
    own = _text(tags, "name")
    name = _text(tags, "name:en") or own or _text(tags, "brand")
    if name is None and kind not in _NAME_OPTIONAL:
        return "no name"
    if any(_HOME.search(text) for text in (name, own) if text):
        return "named after a home address"
    wikidata = tags.get("wikidata", "")
    if (
        kind is StopKind.VIEWPOINT
        and not wikidata
        and not any(_SCENERY.search(text) for text in (name, own) if text)
    ):
        return "viewpoint not named after scenery"
    if kind is StopKind.ATTRACTION and not (wikidata or tags.get("wikipedia")):
        return "attraction without a Wikipedia or Wikidata entry"
    return Classified(
        kind=kind,
        subtype=subtype,
        name=name,
        local_name=own if own != name else None,
        wikidata_id=wikidata if _QID.match(wikidata) else None,
        details={k: v for k in _DETAILS if (v := _text(tags, k)) is not None},
    )


def extract(path: Path) -> Extraction:
    # Imported here: only the import command needs it, not the API.
    import osmium

    result = Extraction()
    found: list[tuple[str, Classified, list[int], Point | None]] = []
    for obj in osmium.FileProcessor(str(path)).with_filter(osmium.filter.TagFilter(*TAGS)):
        stop = classify({tag.k: tag.v for tag in obj.tags})
        if stop is None:
            continue
        if isinstance(stop, str):
            result.skipped[stop] += 1
        elif isinstance(obj, osmium.osm.Node):
            spot = Point(obj.location.lat, obj.location.lon)
            found.append((f"node/{obj.id}", stop, [], spot))
        elif isinstance(obj, osmium.osm.Way):
            found.append((f"way/{obj.id}", stop, [n.ref for n in obj.nodes], None))
        else:
            result.skipped["complex shape"] += 1

    # A second pass for the corners of buildings is far quicker than indexing every point.
    corners = {ref for _, _, refs, _ in found for ref in refs}
    located: dict[int, tuple[float, float]] = {}
    if corners:
        nodes = osmium.FileProcessor(str(path), osmium.osm.NODE)
        for node in nodes.with_filter(osmium.filter.IdFilter(corners)):
            assert isinstance(node, osmium.osm.Node)  # noqa: S101 - only nodes are read
            located[node.id] = (node.location.lat, node.location.lon)

    for osm_key, stop, refs, own_point in found:
        point = own_point or _middle([located[ref] for ref in refs if ref in located])
        if point is None:
            result.skipped["no location"] += 1
            continue
        result.stops.append(
            OsmStop(
                osm_key=osm_key,
                kind=stop.kind,
                subtype=stop.subtype,
                name=stop.name,
                local_name=stop.local_name,
                wikidata_id=stop.wikidata_id,
                details=stop.details,
                point=point,
            )
        )
    return result


def _middle(corners: list[tuple[float, float]]) -> Point | None:
    """The middle of the outline, for buildings and grounds."""
    if not corners:
        return None
    lats, lons = [lat for lat, _ in corners], [lon for _, lon in corners]
    return Point((min(lats) + max(lats)) / 2, (min(lons) + max(lons)) / 2)
