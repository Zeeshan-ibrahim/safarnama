from typing import Any

from safarnama_api.importer.schema import ImportFile
from safarnama_api.importer.wikidata_check import compare

from .importer_helpers import real_dict


def _entity(
    label: str = "Test Town",
    aliases: tuple[str, ...] = (),
    country: str = "Q843",
    coord: tuple[float, float] | None = (35.0, 74.0),
) -> dict[str, Any]:
    claims: dict[str, Any] = {
        "P17": [{"mainsnak": {"snaktype": "value", "datavalue": {"value": {"id": country}}}}]
    }
    if coord:
        claims["P625"] = [
            {
                "mainsnak": {
                    "snaktype": "value",
                    "datavalue": {"value": {"latitude": coord[0], "longitude": coord[1]}},
                }
            }
        ]
    return {
        "labels": {"en": {"value": label}},
        "aliases": {"en": [{"value": a} for a in aliases]},
        "claims": claims,
    }


def _town() -> Any:
    return ImportFile.model_validate(real_dict()).places[0]


def test_matching_entity_has_no_mismatches() -> None:
    assert compare(_town(), _entity()) == []


def test_rounding_within_tolerance_is_accepted() -> None:
    assert compare(_town(), _entity(coord=(35.00004, 73.99996))) == []


def test_detects_wrong_label_alias_country_and_coordinates() -> None:
    data = real_dict()
    data["places"][0]["aliases"] = ["Invented Alias"]
    place = ImportFile.model_validate(data).places[0]
    fields = {
        m.field for m in compare(place, _entity(label="Other", country="Q668", coord=(36.0, 74.0)))
    }
    assert fields == {"canonical_name", "alias", "country", "location"}


def test_missing_entity() -> None:
    assert [m.field for m in compare(_town(), {"id": "Q1", "missing": ""})] == ["wikidata_id"]


def test_null_location_when_wikidata_has_coordinates_is_flagged() -> None:
    lake = ImportFile.model_validate(real_dict()).places[1]
    fields = [m.field for m in compare(lake, _entity(label="Test Lake"))]
    assert fields == ["location"]
