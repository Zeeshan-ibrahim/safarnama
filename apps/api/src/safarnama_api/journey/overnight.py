"""Chooses where to spend the night on a new journey. The traveller can change it all.

The numbers are our own starting points, not travel facts. See docs/DECISIONS.md.
"""

import math
from collections.abc import Sequence
from dataclasses import dataclass

from sqlalchemy import text
from sqlalchemy.orm import Session

from safarnama_api.journey.rules import LONG_DAY_MINUTES, targets
from safarnama_api.journey.schemas import Style

# How much driving to plan for one day. Mountain times are too short until our team has
# confirmed them, which is one more reason to keep exploring days light.
DAY_MINUTES = {Style.DIRECT: LONG_DAY_MINUTES, Style.EXPLORE: 4 * 60}
NEAR_ROUTE_METERS = 25_000  # Islamabad is this far from its motorway
STAY_METERS = 5000
MIN_STAYS = 3  # places to stay on our map
OWN_PLACE_BONUS = 45  # minutes: we know what there is to see
STAYS_BONUS = 15  # minutes, each time the number of places to stay doubles
MAX_STAYS_BONUS = 120


@dataclass(frozen=True)
class NightStop:
    ref: str
    ours: bool
    fraction: float  # how far along the route
    stays: int


def nights_at(ours: bool, style: Style) -> int:
    """Exploring leaves a full day at places where we list things to see."""
    return 2 if ours and style is Style.EXPLORE else 1


def choose(stops: Sequence[NightStop], minutes: int, style: Style) -> list[NightStop]:
    """One stop for each night, as evenly spaced as the places allow."""
    ends = targets(minutes, DAY_MINUTES[style])
    if not ends:
        return []
    window = minutes / (len(ends) + 1) / 2
    chosen: list[NightStop] = []
    for end in ends:

        def cost(stop: NightStop, end: float = end) -> float:
            bonus = min(MAX_STAYS_BONUS, STAYS_BONUS * math.log2(1 + stop.stays))
            away = abs(stop.fraction * minutes - end)
            return away - bonus - (OWN_PLACE_BONUS if stop.ours else 0)

        near = [
            s
            for s in stops
            if s.stays >= MIN_STAYS
            and abs(s.fraction * minutes - end) < window
            and (not chosen or s.fraction > chosen[-1].fraction)
        ]
        if near:
            chosen.append(min(near, key=lambda s: (cost(s), s.ref)))
    return chosen


_QUERY = text("""
WITH line AS MATERIALIZED (SELECT ST_GeomFromText(:line, 4326) AS geom),
towns AS (
    SELECT 'place:' || slug AS ref, TRUE AS ours, location FROM places
    WHERE kind = 'destination' AND (:include_synthetic OR NOT is_synthetic)
    UNION ALL
    SELECT 'osm:' || osm_key, FALSE, location FROM route_stops t
    WHERE kind = 'town' AND subtype = 'city' AND NOT EXISTS (
        SELECT 1 FROM places p
        WHERE p.kind = 'destination' AND ST_DWithin(p.location, t.location, :stay_meters)
    )
)
SELECT t.ref, t.ours, ST_LineLocatePoint(line.geom, t.location::geometry) AS fraction,
       (SELECT count(*) FROM route_stops s
        WHERE s.kind = 'stay' AND ST_DWithin(s.location, t.location, :stay_meters)) AS stays
FROM towns t CROSS JOIN line
WHERE ST_DWithin(t.location, line.geom::geography, :near_route)
ORDER BY fraction, t.ref
""")


def find(session: Session, line: str, *, include_synthetic: bool) -> list[NightStop]:
    """Our destinations and the map's cities close to a route, given as WKT."""
    rows = session.execute(
        _QUERY,
        {
            "line": line,
            "include_synthetic": include_synthetic,
            "near_route": NEAR_ROUTE_METERS,
            "stay_meters": STAY_METERS,
        },
    )
    return [NightStop(r.ref, r.ours, r.fraction, r.stays) for r in rows]
