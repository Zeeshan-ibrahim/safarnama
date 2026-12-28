"""Deterministic destination filtering. Works on loaded places; runs no queries itself.

The catalogue is one small curated set, so filtering in memory keeps the rules in one
testable place. Move filters into SQL if the catalogue outgrows that.
"""

import unicodedata
from collections.abc import Iterable
from dataclasses import dataclass, field

from safarnama_api.discovery.schemas import MatchReason
from safarnama_api.domain.seasons import SeasonStatus, destination_season, place_season
from safarnama_api.persistence.models import Place


@dataclass(frozen=True)
class SearchFilters:
    q: str | None = None
    tags: tuple[str, ...] = ()  # any of these
    month: int | None = None


@dataclass(frozen=True)
class SearchHit:
    destination: Place
    season_status: SeasonStatus | None = None
    reasons: list[MatchReason] = field(default_factory=list)


def normalise(value: str) -> str:
    """Case- and accent-insensitive form used for name search."""
    decomposed = unicodedata.normalize("NFKD", value)
    return "".join(c for c in decomposed if not unicodedata.combining(c)).casefold().strip()


def by_name(place: Place) -> tuple[str, str]:
    return (normalise(place.canonical_name), place.slug)


def _reason(filter_: str, value: str, place: Place) -> MatchReason:
    return MatchReason.model_validate(
        {
            "filter": filter_,
            "value": value,
            "place_slug": place.slug,
            "place_name": place.canonical_name,
        }
    )


def _month_status(place: Place, month: int) -> SeasonStatus:
    return place_season(((w.start_month, w.end_month) for w in place.seasonal_windows), month)


def match(destination: Place, filters: SearchFilters) -> SearchHit | None:
    """Every given filter must be met, by the destination or any of its attractions."""
    attractions = sorted(destination.attractions, key=by_name)
    places = [destination, *attractions]
    reasons: list[MatchReason] = []

    if filters.q:
        needle = normalise(filters.q)
        found = [
            _reason("q", filters.q, p)
            for p in places
            if any(needle in normalise(name) for name in (p.canonical_name, *p.aliases))
        ]
        if not found:
            return None
        reasons += found

    if filters.tags:
        found = [
            _reason("tag", tag.slug, p)
            for p in places
            for tag in sorted(p.tags, key=lambda t: t.slug)
            if tag.slug in filters.tags
        ]
        if not found:
            return None
        reasons += found

    season = None
    if filters.month is not None:
        statuses = [_month_status(p, filters.month) for p in places]
        season = destination_season(statuses[0], statuses[1:])
        if season is SeasonStatus.OUTSIDE_STATED_SEASON:
            return None
        if season is SeasonStatus.IN_STATED_SEASON:
            reasons += [
                _reason("month", str(filters.month), p)
                for p, status in zip(places, statuses, strict=True)
                if status is SeasonStatus.IN_STATED_SEASON
            ]

    return SearchHit(destination, season, reasons)


def search(destinations: Iterable[Place], filters: SearchFilters) -> list[SearchHit]:
    """Matches in a stable order: stated in-season first, then by name."""
    hits = [hit for d in destinations if (hit := match(d, filters)) is not None]
    return sorted(
        hits,
        key=lambda h: (h.season_status is SeasonStatus.NOT_STATED, by_name(h.destination)),
    )
