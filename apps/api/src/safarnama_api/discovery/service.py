"""Loads catalogue records and turns them into discovery views."""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from functools import cached_property
from typing import Any
from uuid import UUID

from geoalchemy2 import Geometry
from sqlalchemy import cast, func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from safarnama_api.discovery import schemas as out
from safarnama_api.discovery.search import SearchFilters, SearchHit, by_name, search
from safarnama_api.domain.freshness import Freshness, assess_freshness
from safarnama_api.domain.vocabulary import DataType, PlaceKind, VerificationStatus
from safarnama_api.freshness_config import FreshnessConfig
from safarnama_api.persistence.models import DataSource, Place, Region, SeasonalWindow, Tag
from safarnama_api.pictures.service import PictureOut, pictures_by_place
from safarnama_api.pictures.store import PictureStore

Coordinates = dict[UUID, tuple[float, float]]


class UnknownFilterError(Exception):
    """A filter names a region or tag that does not exist (or is hidden)."""

    def __init__(self, field: str, value: str) -> None:
        super().__init__(f"unknown {field}: {value}")
        self.field = field
        self.value = value


@dataclass(frozen=True)
class DiscoveryService:
    session: Session
    freshness: FreshnessConfig
    now: datetime
    include_synthetic: bool = False
    store: PictureStore | None = None

    @cached_property
    def _pictures(self) -> dict[str, list[PictureOut]]:
        return pictures_by_place(self.session, self.store)

    # --- Queries ---

    def list_regions(self) -> list[out.RegionWithCount]:
        rows = self.session.execute(
            select(Place.region_id, func.count())
            .where(Place.kind == PlaceKind.DESTINATION, *self._visible(Place))
            .group_by(Place.region_id)
        ).all()
        counts = {region_id: count for region_id, count in rows}
        regions = self.session.scalars(
            select(Region).where(*self._visible(Region)).order_by(Region.name, Region.slug)
        )
        return [
            out.RegionWithCount(
                **self._region(r).model_dump(), destination_count=counts.get(r.id, 0)
            )
            for r in regions
        ]

    def list_tags(self) -> list[out.TagOut]:
        """Tags used by at least one visible place, so every tag returns something."""
        tags = self.session.scalars(
            select(Tag)
            .where(Tag.id.in_(select(Tag.id).join(Place.tags).where(*self._visible(Place))))
            .order_by(Tag.label, Tag.slug)
        )
        return [_tag(t) for t in tags]

    def search_destinations(
        self, *, region: str | None, filters: SearchFilters, limit: int, offset: int
    ) -> out.DestinationPage:
        query = self._destinations()
        if region is not None:
            region_id = self.session.scalar(
                select(Region.id).where(Region.slug == region, *self._visible(Region))
            )
            if region_id is None:
                raise UnknownFilterError("region", region)
            query = query.where(Place.region_id == region_id)
        if filters.tags:
            known = {t.slug for t in self.list_tags()}
            for tag in filters.tags:
                if tag not in known:
                    raise UnknownFilterError("tag", tag)
        hits = search(self.session.scalars(query), filters)
        return out.DestinationPage(
            items=[self._summary(hit) for hit in hits[offset : offset + limit]],
            total=len(hits),
            limit=limit,
            offset=offset,
        )

    def get_destination(self, slug: str) -> out.DestinationDetail | None:
        place = self.session.scalar(self._destinations().where(Place.slug == slug))
        if place is None:
            return None
        attractions = sorted(place.attractions, key=by_name)
        coordinates = self._coordinates([place, *attractions])
        return out.DestinationDetail(
            **self._base(place),
            region=self._region(place.region),
            location=self._location(place, coordinates),
            seasonal_windows=self._windows(place),
            attractions=[
                out.AttractionOut(
                    **self._base(a),
                    location=self._location(a, coordinates),
                    visit_duration=self._visit_duration(a),
                    seasonal_windows=self._windows(a),
                )
                for a in attractions
            ],
        )

    def _visible(self, model: type[Place] | type[Region]) -> list[Any]:
        shown = [Place.hidden.is_(False)] if model is Place else []
        return shown if self.include_synthetic else [*shown, model.is_synthetic.is_(False)]

    def _destinations(self) -> Any:
        # An attraction always shares its destination's synthetic flag (import validation).
        attractions = selectinload(Place.attractions.and_(Place.hidden.is_(False)))
        return (
            select(Place)
            .where(Place.kind == PlaceKind.DESTINATION, *self._visible(Place))
            .options(
                joinedload(Place.region),
                *(
                    option
                    for load in (selectinload, attractions.selectinload)
                    for option in (
                        load(Place.tags),
                        load(Place.source),
                        load(Place.seasonal_windows).selectinload(SeasonalWindow.source),
                    )
                ),
            )
        )

    def _coordinates(self, places: Iterable[Place]) -> Coordinates:
        point = cast(Place.location, Geometry("POINT", srid=4326))
        rows = self.session.execute(
            select(Place.id, func.ST_Y(point), func.ST_X(point)).where(
                Place.id.in_([p.id for p in places]), Place.location.is_not(None)
            )
        ).all()
        return {place_id: (lat, lon) for place_id, lat, lon in rows}

    # --- Views ---

    def _summary(self, hit: SearchHit) -> out.DestinationSummary:
        place = hit.destination
        return out.DestinationSummary(
            **self._base(place),
            region=self._region(place.region),
            attraction_count=len(place.attractions),
            season_status=hit.season_status,
            match_reasons=hit.reasons,
        )

    def _base(self, place: Place) -> dict[str, Any]:
        return {
            "slug": place.slug,
            "pictures": self._pictures.get(place.slug, []),
            "name": place.canonical_name,
            "aliases": list(place.aliases),
            "category": place.category,
            "tags": [_tag(t) for t in sorted(place.tags, key=lambda t: t.slug)],
            "is_synthetic": place.is_synthetic,
            "provenance": self._provenance(place),
        }

    def _region(self, region: Region) -> out.RegionOut:
        return out.RegionOut.model_validate(region, from_attributes=True)

    def _provenance(self, record: Place | SeasonalWindow) -> out.ProvenanceOut:
        verified = record.verification_status == VerificationStatus.VERIFIED
        return out.ProvenanceOut.model_validate(
            {
                "source": _source(record.source),
                "verification_status": record.verification_status,
                "verified_at": record.verified_at,
                "confidence": record.confidence,
                "freshness": self._freshness(
                    DataType(record.data_type), record.verified_at if verified else None
                ),
            }
        )

    def _freshness(self, data_type: DataType, verified_at: datetime | None) -> Freshness:
        policy = self.freshness.policies[data_type]
        return assess_freshness(
            review_after_days=policy.review_after_days,
            stale_after_days=policy.stale_after_days,
            verified_at=verified_at,
            now=self.now,
        )

    def _location(self, place: Place, coordinates: Coordinates) -> out.LocationOut | None:
        if place.id not in coordinates or place.location_source is None:
            return None
        lat, lon = coordinates[place.id]
        return out.LocationOut(lat=lat, lon=lon, source=_source(place.location_source))

    def _visit_duration(self, place: Place) -> out.VisitDurationOut | None:
        low, high = place.visit_duration_min_minutes, place.visit_duration_max_minutes
        if low is None or high is None or place.visit_duration_source is None:
            return None
        return out.VisitDurationOut(
            min_minutes=low,
            max_minutes=high,
            source=_source(place.visit_duration_source),
            # Durations have no verification date of their own; the place's is not theirs.
            freshness=self._freshness(DataType.VISIT_DURATION, None),
        )

    def _windows(self, place: Place) -> list[out.SeasonalWindowOut]:
        return [
            out.SeasonalWindowOut(
                start_month=w.start_month,
                end_month=w.end_month,
                access_note=w.access_note,
                provenance=self._provenance(w),
            )
            for w in sorted(
                place.seasonal_windows, key=lambda w: (w.start_month, w.end_month, w.source.key)
            )
        ]


def _tag(tag: Tag) -> out.TagOut:
    return out.TagOut(slug=tag.slug, label=tag.label)


def _source(source: DataSource) -> out.SourceOut:
    return out.SourceOut.model_validate(source, from_attributes=True)
