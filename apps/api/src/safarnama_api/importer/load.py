"""Load validated import files into PostgreSQL. Idempotent: upserts by stable key."""

import ipaddress
from collections import Counter
from urllib.parse import urlsplit

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from safarnama_api.domain.vocabulary import PlaceKind
from safarnama_api.importer.schema import ImportFile, PlaceIn, Provenance
from safarnama_api.importer.validate import LoadedFile
from safarnama_api.persistence.models import (
    DataSource,
    ImportBatch,
    Place,
    PlaceTag,
    Region,
    SeasonalWindow,
    Tag,
)
from safarnama_api.review.apply import apply_all_places
from safarnama_api.review.changes import apply_all_changes

LOCAL_HOSTS = {"localhost"}


class LoadRefusedError(Exception):
    """Raised when loading would be unsafe or would change an existing record's nature."""


def ensure_local_database(url: str) -> None:
    """Only local databases may be written to by the importer."""
    host = urlsplit(url).hostname or ""
    if host in LOCAL_HOSTS:
        return
    try:
        if ipaddress.ip_address(host).is_loopback:
            return
    except ValueError:
        pass
    raise LoadRefusedError(f"refusing to load into non-local database host '{host or '(none)'}'")


def _point(place: PlaceIn) -> str | None:
    if place.location is None:
        return None
    return f"SRID=4326;POINT({place.location.lon} {place.location.lat})"


def _provenance(prov: Provenance, sources: dict[str, DataSource]) -> dict[str, object]:
    return {
        "source_id": sources[prov.source].id,
        "data_type": prov.data_type.value,
        "verified_at": prov.verified_at,
        "confidence": prov.confidence.value,
        "verification_status": prov.verification_status.value,
    }


def load_files(session: Session, files: list[LoadedFile]) -> dict[str, Counter[str]]:
    """Load files in one transaction. The caller commits. Returns per-file counts."""
    results: dict[str, Counter[str]] = {}
    # Regions and tags first, so cross-file references resolve.
    for f in files:
        for r in f.data.regions:
            _upsert_region(
                session, r.slug, r.name, r.coverage_status.value, f.data.batch.is_synthetic
            )
        for t in f.data.tags:
            tag = session.scalar(select(Tag).where(Tag.slug == t.slug))
            if tag is None:
                session.add(Tag(slug=t.slug, label=t.label))
            else:
                tag.label = t.label
    session.flush()
    # Destinations before attractions, across all files, so parents exist.
    for kind in (PlaceKind.DESTINATION, PlaceKind.ATTRACTION):
        for f in files:
            results.setdefault(f.path, Counter())
            _load_places(session, f, kind, results[f.path])
    for f in files:
        _load_windows(session, f.data, results[f.path])
        session.add(
            ImportBatch(
                name=f.data.batch.name,
                file_sha256=f.sha256,
                is_synthetic=f.data.batch.is_synthetic,
                collected_at=f.data.batch.collected_at,
                record_counts=dict(results[f.path]),
            )
        )
    session.flush()
    # The files just reset every place, so put our team's work back.
    apply_all_changes(session)
    apply_all_places(session)
    return results


def _upsert_region(session: Session, slug: str, name: str, status: str, synthetic: bool) -> None:
    region = session.scalar(select(Region).where(Region.slug == slug))
    if region is None:
        session.add(Region(slug=slug, name=name, coverage_status=status, is_synthetic=synthetic))
        return
    if region.is_synthetic != synthetic:
        raise LoadRefusedError(f"region '{slug}' exists with a different synthetic flag")
    region.name = name
    region.coverage_status = status


def _sources(session: Session, data: ImportFile) -> dict[str, DataSource]:
    out: dict[str, DataSource] = {}
    for s in data.sources:
        row = session.scalar(select(DataSource).where(DataSource.key == s.key))
        fields = {
            "name": s.name,
            "source_type": s.source_type.value,
            "url": s.url,
            "license": s.license,
            "accessed_at": s.accessed_at,
        }
        if row is None:
            row = DataSource(key=s.key, **fields)
            session.add(row)
        else:
            for k, v in fields.items():
                setattr(row, k, v)
        out[s.key] = row
    session.flush()
    return out


def _load_places(session: Session, f: LoadedFile, kind: PlaceKind, counts: Counter[str]) -> None:
    data = f.data
    sources = _sources(session, data)
    regions = {r.slug: r for r in session.scalars(select(Region))}
    tags = {t.slug: t for t in session.scalars(select(Tag))}
    for p in data.places:
        if p.kind is not kind:
            continue
        parent_id = None
        if p.parent is not None:
            parent = session.scalar(select(Place).where(Place.slug == p.parent))
            if parent is None:
                raise LoadRefusedError(f"parent '{p.parent}' of '{p.slug}' not found")
            parent_id = parent.id
        vd = p.visit_duration
        fields: dict[str, object] = {
            "kind": p.kind.value,
            "parent_id": parent_id,
            "region_id": regions[p.region].id,
            "canonical_name": p.canonical_name,
            "aliases": list(p.aliases),
            "category": p.category,
            "wikidata_id": p.wikidata_id,
            "location": _point(p),
            "location_source_id": sources[p.location.source].id if p.location else None,
            "visit_duration_min_minutes": vd.min_minutes if vd else None,
            "visit_duration_max_minutes": vd.max_minutes if vd else None,
            "visit_duration_source_id": sources[vd.source].id if vd else None,
            "is_synthetic": data.batch.is_synthetic,
            **_provenance(p.provenance, sources),
        }
        row = session.scalar(select(Place).where(Place.slug == p.slug))
        if row is None:
            row = Place(slug=p.slug, **fields)
            session.add(row)
            counts["places_created"] += 1
        else:
            if row.is_synthetic != data.batch.is_synthetic:
                raise LoadRefusedError(f"place '{p.slug}' exists with a different synthetic flag")
            for k, v in fields.items():
                setattr(row, k, v)
            counts["places_updated"] += 1
        session.flush()
        session.execute(delete(PlaceTag).where(PlaceTag.place_id == row.id))
        for slug in p.tags:
            session.add(PlaceTag(place_id=row.id, tag_id=tags[slug].id))
    session.flush()


def _load_windows(session: Session, data: ImportFile, counts: Counter[str]) -> None:
    sources = _sources(session, data)
    slugs = [p.slug for p in data.places]
    if not slugs:
        return
    # Not dict(result): a Result has .keys(), so dict() would treat it as a mapping.
    rows = session.execute(select(Place.slug, Place.id).where(Place.slug.in_(slugs))).all()
    ids = {slug: place_id for slug, place_id in rows}
    # Windows are owned by the place's file: replace them wholesale on each load.
    session.execute(delete(SeasonalWindow).where(SeasonalWindow.place_id.in_(ids.values())))
    for w in data.seasonal_windows:
        session.add(
            SeasonalWindow(
                place_id=ids[w.place],
                start_month=w.start_month,
                end_month=w.end_month,
                access_note=w.access_note,
                is_synthetic=data.batch.is_synthetic,
                **_provenance(w.provenance, sources),
            )
        )
        counts["seasonal_windows"] += 1
    session.flush()
