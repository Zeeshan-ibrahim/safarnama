"""Cross-record validation and data-quality reporting for import files.

Errors block loading. Warnings describe gaps (missing coordinates, unused sources) that
are reported honestly but don't block, because missing data must never be filled with
guesses.
"""

import hashlib
import unicodedata
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import UTC, datetime
from enum import StrEnum
from pathlib import Path

import yaml
from pydantic import ValidationError

from safarnama_api.domain.vocabulary import (
    Confidence,
    PlaceKind,
    SourceType,
    VerificationStatus,
)
from safarnama_api.importer.schema import ImportFile, PlaceIn, Provenance


class Severity(StrEnum):
    ERROR = "error"
    WARNING = "warning"


@dataclass(frozen=True)
class Issue:
    severity: Severity
    code: str
    file: str
    where: str
    message: str


@dataclass(frozen=True)
class LoadedFile:
    path: str
    sha256: str
    data: ImportFile


@dataclass
class Report:
    files: list[LoadedFile] = field(default_factory=list)
    issues: list[Issue] = field(default_factory=list)

    @property
    def errors(self) -> list[Issue]:
        return [i for i in self.issues if i.severity is Severity.ERROR]

    @property
    def warnings(self) -> list[Issue]:
        return [i for i in self.issues if i.severity is Severity.WARNING]

    @property
    def ok(self) -> bool:
        return not self.errors


def normalize_name(name: str) -> str:
    """Case-, accent- and whitespace-insensitive key for duplicate detection."""
    decomposed = unicodedata.normalize("NFKD", name)
    stripped = "".join(c for c in decomposed if not unicodedata.combining(c))
    return " ".join(stripped.casefold().split())


def read_file(path: Path) -> tuple[LoadedFile | None, list[Issue]]:
    raw = path.read_bytes()
    sha = hashlib.sha256(raw).hexdigest()
    try:
        content = yaml.safe_load(raw)
    except yaml.YAMLError as exc:
        return None, [Issue(Severity.ERROR, "yaml", str(path), "-", str(exc))]
    try:
        data = ImportFile.model_validate(content)
    except ValidationError as exc:
        return None, [
            Issue(
                Severity.ERROR,
                "schema",
                str(path),
                ".".join(str(p) for p in err["loc"]) or "-",
                err["msg"],
            )
            for err in exc.errors()
        ]
    return LoadedFile(str(path), sha, data), []


def validate_paths(paths: list[Path], *, now: datetime | None = None) -> Report:
    report = Report()
    for path in paths:
        loaded, issues = read_file(path)
        report.issues.extend(issues)
        if loaded:
            report.files.append(loaded)
    report.issues.extend(validate_files(report.files, now=now))
    return report


def validate_files(files: list[LoadedFile], *, now: datetime | None = None) -> list[Issue]:
    """Validate a set of files together; places may reference regions/tags in other files."""
    now = now or datetime.now(UTC)
    issues: list[Issue] = []

    def err(f: LoadedFile, where: str, code: str, msg: str) -> None:
        issues.append(Issue(Severity.ERROR, code, f.path, where, msg))

    def warn(f: LoadedFile, where: str, code: str, msg: str) -> None:
        issues.append(Issue(Severity.WARNING, code, f.path, where, msg))

    # Global indexes across all files.
    regions: dict[str, tuple[LoadedFile, bool]] = {}
    region_defs: dict[str, object] = {}
    tags: dict[str, object] = {}
    places: dict[str, tuple[LoadedFile, PlaceIn]] = {}
    source_defs: dict[str, object] = {}
    wikidata_ids: dict[str, str] = {}

    for f in files:
        synthetic = f.data.batch.is_synthetic
        for region in f.data.regions:
            if region.slug in region_defs and region_defs[region.slug] != region:
                err(f, f"regions.{region.slug}", "region_conflict", "region defined differently")
            region_defs[region.slug] = region
            regions[region.slug] = (f, synthetic)
        for tag in f.data.tags:
            if tag.slug in tags and tags[tag.slug] != tag:
                err(f, f"tags.{tag.slug}", "tag_conflict", "tag defined differently elsewhere")
            tags[tag.slug] = tag
        local_keys: set[str] = set()
        for source in f.data.sources:
            if source.key in local_keys:
                err(f, f"sources.{source.key}", "duplicate_source", "duplicate source key")
            local_keys.add(source.key)
            if source.key in source_defs and source_defs[source.key] != source:
                err(f, f"sources.{source.key}", "source_conflict", "source defined differently")
            source_defs[source.key] = source
        for place in f.data.places:
            if place.slug in places:
                err(f, f"places.{place.slug}", "duplicate_place", "place slug already used")
            places[place.slug] = (f, place)
            if place.wikidata_id:
                if place.wikidata_id in wikidata_ids:
                    err(
                        f,
                        f"places.{place.slug}",
                        "duplicate_wikidata",
                        f"{place.wikidata_id} already used by {wikidata_ids[place.wikidata_id]}",
                    )
                wikidata_ids[place.wikidata_id] = place.slug

    for f in files:
        data = f.data
        synthetic = data.batch.is_synthetic
        source_keys = {s.key for s in data.sources}
        used_sources: set[str] = set()

        def check_source(
            where: str,
            key: str,
            _f: LoadedFile = f,
            _keys: set[str] = source_keys,
            _used: set[str] = used_sources,
        ) -> None:
            _used.add(key)
            if key not in _keys:
                err(_f, where, "unknown_source", f"source '{key}' is not defined in this file")

        def check_provenance(
            where: str, prov: Provenance, _f: LoadedFile = f, _synthetic: bool = synthetic
        ) -> None:
            check_source(f"{where}.provenance", prov.source)
            if prov.verified_at is not None and prov.verified_at > now:
                err(_f, where, "future_verification", "verified_at is in the future")
            if not _synthetic and (
                prov.verification_status is not VerificationStatus.UNVERIFIED
                or prov.confidence is not Confidence.UNKNOWN
            ):
                err(
                    _f,
                    where,
                    "policy_not_set",
                    "real data must be 'unverified' with confidence 'unknown' until a "
                    "verification policy is agreed",
                )

        for source in data.sources:
            is_synth_source = source.source_type is SourceType.SYNTHETIC
            if synthetic and not is_synth_source:
                err(
                    f,
                    f"sources.{source.key}",
                    "synthetic_mismatch",
                    "synthetic batch may only use source_type 'synthetic'",
                )
            if not synthetic and is_synth_source:
                err(
                    f,
                    f"sources.{source.key}",
                    "synthetic_mismatch",
                    "real batch cannot use source_type 'synthetic'",
                )

        names_by_region: dict[str, dict[str, str]] = defaultdict(dict)
        for _, other in places.values():
            for n in [other.canonical_name, *other.aliases]:
                names_by_region[other.region].setdefault(normalize_name(n), other.slug)

        for place in data.places:
            where = f"places.{place.slug}"
            if place.region not in regions:
                err(f, where, "unknown_region", f"region '{place.region}' is not defined")
            elif regions[place.region][1] != synthetic:
                err(
                    f,
                    where,
                    "synthetic_mismatch",
                    "place and its region must both be synthetic or both real",
                )
            if synthetic and place.wikidata_id:
                err(
                    f,
                    where,
                    "synthetic_mismatch",
                    "synthetic places must not reference real Wikidata entities",
                )
            if not synthetic and not place.wikidata_id:
                err(f, where, "missing_wikidata", "real places need a wikidata_id")
            if place.parent is not None:
                parent = places.get(place.parent)
                if parent is None:
                    err(f, where, "unknown_parent", f"parent '{place.parent}' is not defined")
                else:
                    _, parent_place = parent
                    if parent_place.kind is not PlaceKind.DESTINATION:
                        err(f, where, "parent_not_destination", "parent must be a destination")
                    if parent_place.region != place.region:
                        err(
                            f,
                            where,
                            "parent_region_mismatch",
                            "attraction and its destination must be in the same region",
                        )
            for tag_slug in place.tags:
                if tag_slug not in tags:
                    err(f, where, "unknown_tag", f"tag '{tag_slug}' is not defined")
            seen_names: set[str] = set()
            for n in [place.canonical_name, *place.aliases]:
                key = normalize_name(n)
                if key in seen_names:
                    continue
                seen_names.add(key)
                owner = names_by_region[place.region].get(key)
                if owner is not None and owner != place.slug:
                    err(
                        f,
                        where,
                        "duplicate_name",
                        f"name '{n}' is already used by '{owner}' in this region",
                    )
            if place.location is None:
                warn(f, where, "missing_location", "no sourced coordinates")
            else:
                check_source(f"{where}.location", place.location.source)
            if place.visit_duration is not None:
                check_source(f"{where}.visit_duration", place.visit_duration.source)
            check_provenance(where, place.provenance)

        file_slugs = {p.slug for p in data.places}
        for i, window in enumerate(data.seasonal_windows):
            where = f"seasonal_windows[{i}]"
            if window.place not in places:
                err(f, where, "unknown_place", f"place '{window.place}' is not defined")
            elif window.place not in file_slugs:
                err(f, where, "foreign_place", "seasonal windows must be in the place's own file")
            check_provenance(where, window.provenance)

        for key in sorted(source_keys - used_sources):
            warn(f, f"sources.{key}", "unused_source", "source is not referenced by any record")

        for place in data.places:
            if place.kind is PlaceKind.DESTINATION and not any(
                p.parent == place.slug for _, p in places.values()
            ):
                warn(f, f"places.{place.slug}", "no_attractions", "destination has no attractions")

    return issues


def format_report(report: Report) -> str:
    lines: list[str] = []
    for f in report.files:
        d = f.data
        with_location = sum(1 for p in d.places if p.location is not None)
        with_duration = sum(1 for p in d.places if p.visit_duration is not None)
        kinds: defaultdict[str, int] = defaultdict(int)
        for p in d.places:
            kinds[p.kind.value] += 1
        lines.append(f"{f.path}  [{'SYNTHETIC' if d.batch.is_synthetic else 'REAL'}]")
        lines.append(
            f"  regions={len(d.regions)} sources={len(d.sources)} "
            f"destinations={kinds['destination']} attractions={kinds['attraction']} "
            f"seasonal_windows={len(d.seasonal_windows)}"
        )
        if d.places:
            lines.append(
                f"  coordinates: {with_location}/{len(d.places)}  "
                f"visit durations: {with_duration}/{len(d.places)}"
            )
    for issue in report.issues:
        lines.append(
            f"{issue.severity.upper():7} {issue.code:22} {issue.file} :: {issue.where} — "
            f"{issue.message}"
        )
    lines.append(f"{len(report.errors)} error(s), {len(report.warnings)} warning(s)")
    return "\n".join(lines)
