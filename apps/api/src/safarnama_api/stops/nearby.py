"""Finds stops close to a route line."""

from collections.abc import Collection, Sequence

from sqlalchemy import bindparam, text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Session
from sqlalchemy.types import String

from safarnama_api.routing.types import Point
from safarnama_api.stops.types import NearbyStop, StopKind

MAX_DISTANCE_METERS = 20_000

# The line is cut into short pieces, and each piece looks up the stops near it. One lookup
# for a whole diagonal route would have to compare it with half the country.
_QUERY = text("""
WITH line AS MATERIALIZED (
    SELECT ST_GeomFromText(:line, 4326) AS geom
), pieces AS MATERIALIZED (
    SELECT ST_Subdivide(geom, 32)::geography AS geog FROM line
), near_osm AS (
    SELECT s.osm_key, MIN(ST_Distance(s.location, p.geog)) AS away
    FROM pieces p
    CROSS JOIN LATERAL (
        SELECT osm_key, location FROM route_stops
        WHERE ST_DWithin(location, p.geog, :distance) AND kind = ANY(:kinds)
        OFFSET 0
    ) s
    GROUP BY s.osm_key
), near_places AS (
    SELECT a.id, MIN(ST_Distance(a.location, p.geog)) AS away
    FROM pieces p JOIN places a ON ST_DWithin(a.location, p.geog, :distance)
    WHERE 'attraction' = ANY(:kinds) AND a.kind = 'attraction'
      AND (:include_synthetic OR NOT a.is_synthetic)
    GROUP BY a.id
), candidates AS (
    SELECT 'osm:' || s.osm_key AS ref, s.kind, s.subtype, s.name, s.local_name,
           s.wikidata_id, s.details, s.location::geometry AS geom, n.away, 1 AS priority
    FROM near_osm n JOIN route_stops s USING (osm_key)
    -- Leave out stops our team has marked as closed or not there.
    WHERE :include_rejected OR (
        SELECT r.outcome FROM reviews r WHERE r.ref = 'osm:' || s.osm_key
        ORDER BY r.id DESC LIMIT 1
    ) IS DISTINCT FROM 'problem'
    UNION ALL
    SELECT 'place:' || a.slug, 'attraction', a.category, a.canonical_name, NULL,
           a.wikidata_id, '{}'::jsonb, a.location::geometry, n.away, 0
    FROM near_places n JOIN places a USING (id)
), unique_stops AS (
    -- Our own record wins when both describe the same Wikidata entry.
    SELECT DISTINCT ON (COALESCE(wikidata_id, ref)) * FROM candidates
    ORDER BY COALESCE(wikidata_id, ref), priority, ref
)
SELECT c.ref, c.kind, c.subtype, c.name, c.local_name, c.details, c.away,
       ST_Y(c.geom) AS lat, ST_X(c.geom) AS lon,
       ST_LineLocatePoint(line.geom, c.geom) AS fraction
FROM unique_stops c CROSS JOIN line
ORDER BY fraction, away, c.ref
""").bindparams(bindparam("kinds", type_=ARRAY(String)))


def find_nearby(
    session: Session,
    line: Sequence[Point],
    *,
    route_meters: int,
    kinds: Collection[StopKind],
    max_distance_meters: int,
    include_synthetic: bool = False,
    include_rejected: bool = False,
) -> list[NearbyStop]:
    """Stops of the given kinds within a straight-line distance, in travel order."""
    if len(line) < 2:
        raise ValueError("a route line needs at least two points")
    if not 0 < max_distance_meters <= MAX_DISTANCE_METERS:
        raise ValueError(f"distance must be between 1 and {MAX_DISTANCE_METERS} metres")
    rows = session.execute(
        _QUERY,
        {
            "line": "LINESTRING(" + ",".join(f"{p.lon} {p.lat}" for p in line) + ")",
            "kinds": [kind.value for kind in kinds],
            "distance": max_distance_meters,
            "include_synthetic": include_synthetic,
            "include_rejected": include_rejected,
        },
    )
    return [
        NearbyStop(
            ref=r.ref,
            kind=StopKind(r.kind),
            subtype=r.subtype,
            name=r.name,
            local_name=r.local_name,
            point=Point(r.lat, r.lon),
            meters_from_route=round(r.away),
            meters_along_route=round(r.fraction * route_meters),
            details=r.details,
        )
        for r in rows
    ]
