from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest

from safarnama_api.importer.validate import (
    Severity,
    format_report,
    normalize_name,
    validate_files,
    validate_paths,
)

from .importer_helpers import FIXTURE, fixture_dict, loaded, real_dict

NOW = datetime(2026, 11, 24, tzinfo=UTC)


def codes(*files: dict[str, Any], severity: Severity = Severity.ERROR) -> list[str]:
    issues = validate_files([loaded(f, f"f{i}.yaml") for i, f in enumerate(files)], now=NOW)
    return sorted(i.code for i in issues if i.severity is severity)


def _place(data: dict[str, Any], slug: str) -> dict[str, Any]:
    return next(p for p in data["places"] if p["slug"] == slug)


def test_fixture_has_no_errors_and_reports_missing_location() -> None:
    report = validate_paths([FIXTURE], now=NOW)
    assert report.ok, format_report(report)
    assert [w.code for w in report.warnings] == ["missing_location"]


def test_real_shaped_file_is_valid() -> None:
    assert codes(real_dict()) == []


def test_unknown_source_reference() -> None:
    data = fixture_dict()
    _place(data, "fictional-town-a")["location"]["source"] = "nope"
    assert codes(data) == ["unknown_source"]


def test_unknown_region_and_parent() -> None:
    data = fixture_dict()
    _place(data, "fictional-town-b")["region"] = "missing-region"
    _place(data, "fictional-lake-a1")["parent"] = "missing-town"
    assert "unknown_region" in codes(data)
    assert "unknown_parent" in codes(data)


def test_parent_must_be_destination_in_same_region() -> None:
    data = fixture_dict()
    _place(data, "fictional-fort-a2")["parent"] = "fictional-lake-a1"
    _place(data, "fictional-meadow-b1")["parent"] = "fictional-town-a"
    result = codes(data)
    assert "parent_not_destination" in result
    assert "parent_region_mismatch" in result


@pytest.mark.parametrize("dupe", ["Fictional Lake A1", "fictional  lake a1", "Town A"])
def test_duplicate_names_and_aliases_within_region(dupe: str) -> None:
    data = fixture_dict()
    _place(data, "fictional-fort-a2")["aliases"] = [dupe]
    assert codes(data) == ["duplicate_name"]


def test_same_name_in_different_region_is_allowed() -> None:
    data = fixture_dict()
    _place(data, "fictional-meadow-b1")["aliases"] = ["Fictional Lake A1"]
    assert codes(data) == []


def test_duplicate_slug_across_files() -> None:
    a = fixture_dict()
    b = real_dict()
    b["places"][0]["slug"] = "fictional-town-a"
    assert "duplicate_place" in codes(a, b)


def test_duplicate_wikidata_id() -> None:
    data = real_dict()
    data["places"][1]["wikidata_id"] = "Q1"
    assert "duplicate_wikidata" in codes(data)


def test_unknown_tag() -> None:
    data = fixture_dict()
    _place(data, "fictional-town-a")["tags"] = ["not-a-tag"]
    assert codes(data) == ["unknown_tag"]


def test_seasonal_window_unknown_place() -> None:
    data = fixture_dict()
    data["seasonal_windows"][0]["place"] = "nowhere"
    assert codes(data) == ["unknown_place"]


def test_future_verification_rejected() -> None:
    data = fixture_dict()
    _place(data, "fictional-town-a")["provenance"]["verified_at"] = "2027-01-01T00:00:00Z"
    assert "future_verification" in codes(data)


def test_real_data_must_stay_unverified_until_policy_exists() -> None:
    data = real_dict()
    data["places"][0]["provenance"]["confidence"] = "high"
    assert codes(data) == ["policy_not_set"]


def test_real_places_need_wikidata() -> None:
    data = real_dict()
    del data["places"][0]["wikidata_id"]
    assert codes(data) == ["missing_wikidata"]


def test_synthetic_batch_cannot_use_real_sources_or_wikidata() -> None:
    data = fixture_dict()
    data["sources"][0]["source_type"] = "official"
    _place(data, "fictional-town-a")["wikidata_id"] = "Q42"
    result = codes(data)
    assert result.count("synthetic_mismatch") == 2


def test_real_batch_cannot_use_synthetic_source_or_region() -> None:
    real = real_dict()
    real["sources"][0]["source_type"] = "synthetic"
    real["places"][0]["region"] = "fictional-region-alpha"
    real["places"][1]["region"] = "fictional-region-alpha"
    result = codes(fixture_dict(), real)
    assert result.count("synthetic_mismatch") >= 2


def test_conflicting_region_definitions_across_files() -> None:
    a = fixture_dict()
    b = fixture_dict()
    b["batch"]["name"] = "other"
    b["places"] = []
    b["seasonal_windows"] = []
    b["regions"][0]["coverage_status"] = "partial"
    assert "region_conflict" in codes(a, b)


def test_unused_source_and_destination_without_attractions_are_warnings() -> None:
    data = real_dict()
    data["sources"].append({"key": "extra", "name": "Unused", "source_type": "reference"})
    data["places"] = data["places"][:1]
    assert codes(data, severity=Severity.WARNING) == ["no_attractions", "unused_source"]
    assert codes(data) == []


def test_schema_errors_are_reported_not_raised(tmp_path: Path) -> None:
    bad = tmp_path / "bad.yaml"
    bad.write_text("format_version: 2\nbatch: {name: x, is_synthetic: true}\n")
    report = validate_paths([bad])
    assert not report.ok
    assert {i.code for i in report.errors} == {"schema"}


def test_yaml_errors_are_reported(tmp_path: Path) -> None:
    bad = tmp_path / "bad.yaml"
    bad.write_text("key: [unclosed\n")
    assert [i.code for i in validate_paths([bad]).errors] == ["yaml"]


def test_normalize_name() -> None:
    assert normalize_name("  Shāh  Jahān ") == normalize_name("shah jahan")
