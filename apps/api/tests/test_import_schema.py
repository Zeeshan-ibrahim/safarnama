from typing import Any

import pytest
from pydantic import ValidationError

from safarnama_api.importer.schema import ImportFile

from .importer_helpers import fixture_dict


def _place(data: dict[str, Any], slug: str) -> dict[str, Any]:
    return next(p for p in data["places"] if p["slug"] == slug)


def test_fixture_parses() -> None:
    parsed = ImportFile.model_validate(fixture_dict())
    assert parsed.batch.is_synthetic is True
    assert len(parsed.places) == 6


def test_unknown_fields_are_rejected() -> None:
    data = fixture_dict()
    _place(data, "fictional-town-a")["price"] = 100
    with pytest.raises(ValidationError, match="Extra inputs"):
        ImportFile.model_validate(data)


@pytest.mark.parametrize("month", [0, 13, -1])
def test_month_out_of_range(month: int) -> None:
    data = fixture_dict()
    data["seasonal_windows"][0]["start_month"] = month
    with pytest.raises(ValidationError):
        ImportFile.model_validate(data)


@pytest.mark.parametrize(("lat", "lon"), [(91, 0), (-91, 0), (0, 181), (0, -181)])
def test_invalid_coordinates(lat: float, lon: float) -> None:
    data = fixture_dict()
    _place(data, "fictional-town-a")["location"] = {
        "lat": lat,
        "lon": lon,
        "source": "synthetic-fixture",
    }
    with pytest.raises(ValidationError):
        ImportFile.model_validate(data)


def test_visit_duration_min_greater_than_max() -> None:
    data = fixture_dict()
    _place(data, "fictional-lake-a1")["visit_duration"] = {
        "min_minutes": 120,
        "max_minutes": 60,
        "source": "synthetic-fixture",
    }
    with pytest.raises(ValidationError, match="min_minutes must be <= max_minutes"):
        ImportFile.model_validate(data)


def test_attraction_requires_parent() -> None:
    data = fixture_dict()
    _place(data, "fictional-lake-a1")["parent"] = None
    with pytest.raises(ValidationError, match="needs a parent"):
        ImportFile.model_validate(data)


def test_destination_cannot_have_visit_duration() -> None:
    data = fixture_dict()
    _place(data, "fictional-town-a")["visit_duration"] = {
        "min_minutes": 10,
        "max_minutes": 20,
        "source": "synthetic-fixture",
    }
    with pytest.raises(ValidationError, match="attractions only"):
        ImportFile.model_validate(data)


def test_data_type_must_match_kind() -> None:
    data = fixture_dict()
    _place(data, "fictional-lake-a1")["provenance"] = {
        **_place(data, "fictional-lake-a1")["provenance"],
        "data_type": "destination_profile",
    }
    with pytest.raises(ValidationError, match="attraction_profile"):
        ImportFile.model_validate(data)


def test_verified_requires_timestamp() -> None:
    data = fixture_dict()
    _place(data, "fictional-town-a")["provenance"] = {
        **_place(data, "fictional-town-a")["provenance"],
        "verified_at": None,
    }
    with pytest.raises(ValidationError, match="requires verified_at"):
        ImportFile.model_validate(data)


def test_missing_provenance_rejected() -> None:
    data = fixture_dict()
    del _place(data, "fictional-town-a")["provenance"]
    with pytest.raises(ValidationError, match="provenance"):
        ImportFile.model_validate(data)


def test_bad_slug_rejected() -> None:
    data = fixture_dict()
    _place(data, "fictional-town-a")["slug"] = "Has Spaces"
    with pytest.raises(ValidationError):
        ImportFile.model_validate(data)
