"""Re-check real places against Wikidata so that names and coordinates are not invented.

`compare` is pure and unit-tested. `fetch_entities` performs the network call and is
only used by the CLI.
"""

import json
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import Any

from safarnama_api.importer.schema import PlaceIn

API = "https://www.wikidata.org/w/api.php"
USER_AGENT = "safarnama-data-verifier/0.1 (data provenance check)"
PAKISTAN_QID = "Q843"
COORD_TOLERANCE_DEG = 0.0001  # ~11 m; allows 4-5 decimal rounding


@dataclass(frozen=True)
class Mismatch:
    slug: str
    field: str
    expected: str
    found: str


def _claim_values(entity: dict[str, Any], prop: str) -> list[Any]:
    out = []
    for claim in entity.get("claims", {}).get(prop, []):
        snak = claim.get("mainsnak", {})
        if snak.get("snaktype") == "value":
            out.append(snak["datavalue"]["value"])
    return out


def compare(place: PlaceIn, entity: dict[str, Any] | None) -> list[Mismatch]:
    if place.wikidata_id is None:
        return [Mismatch(place.slug, "wikidata_id", "a QID", "none")]
    if entity is None or "missing" in entity:
        return [Mismatch(place.slug, "wikidata_id", place.wikidata_id, "entity not found")]
    problems: list[Mismatch] = []
    label = entity.get("labels", {}).get("en", {}).get("value")
    if label != place.canonical_name:
        problems.append(Mismatch(place.slug, "canonical_name", str(label), place.canonical_name))
    wd_aliases = {a["value"] for a in entity.get("aliases", {}).get("en", [])}
    for alias in place.aliases:
        if alias not in wd_aliases:
            problems.append(Mismatch(place.slug, "alias", "a Wikidata English alias", alias))
    countries = {v.get("id") for v in _claim_values(entity, "P17")}
    if PAKISTAN_QID not in countries:
        problems.append(
            Mismatch(place.slug, "country", PAKISTAN_QID, ",".join(sorted(map(str, countries))))
        )
    coords = _claim_values(entity, "P625")
    if place.location is not None:
        matches = any(
            abs(c["latitude"] - place.location.lat) <= COORD_TOLERANCE_DEG
            and abs(c["longitude"] - place.location.lon) <= COORD_TOLERANCE_DEG
            for c in coords
        )
        if not matches:
            found = "; ".join(f"{c['latitude']},{c['longitude']}" for c in coords) or "none"
            problems.append(
                Mismatch(
                    place.slug,
                    "location",
                    found,
                    f"{place.location.lat},{place.location.lon}",
                )
            )
    elif coords:
        problems.append(Mismatch(place.slug, "location", "coordinates available", "null"))
    return problems


def fetch_entities(qids: list[str], *, timeout: float = 15.0) -> dict[str, dict[str, Any]]:
    entities: dict[str, dict[str, Any]] = {}
    for start in range(0, len(qids), 50):
        chunk = qids[start : start + 50]
        query = urllib.parse.urlencode(
            {
                "action": "wbgetentities",
                "ids": "|".join(chunk),
                "props": "labels|aliases|claims",
                "languages": "en",
                "format": "json",
            }
        )
        # Fixed https endpoint (API constant), so the scheme cannot be file: or custom.
        request = urllib.request.Request(  # noqa: S310
            f"{API}?{query}", headers={"User-Agent": USER_AGENT}
        )
        with urllib.request.urlopen(request, timeout=timeout) as response:  # noqa: S310
            payload = json.load(response)
        entities.update(payload.get("entities", {}))
        time.sleep(0.5)
    return entities
