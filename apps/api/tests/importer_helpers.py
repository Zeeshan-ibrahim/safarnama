"""Builders for small fictional import files used by importer tests."""

import copy
import hashlib
import json
from pathlib import Path
from typing import Any

import yaml

from safarnama_api.importer.schema import ImportFile
from safarnama_api.importer.validate import LoadedFile

REPO_ROOT = Path(__file__).resolve().parents[3]
FIXTURE = REPO_ROOT / "data" / "fixtures" / "synthetic" / "fictional_regions.yaml"


def fixture_dict() -> dict[str, Any]:
    return copy.deepcopy(yaml.safe_load(FIXTURE.read_text()))


def real_dict() -> dict[str, Any]:
    """A minimal *fictional* file shaped like real data (non-synthetic rules apply).

    The QIDs and names are placeholders, never sent to Wikidata in unit tests.
    """
    prov = {
        "source": "wd-Q1",
        "data_type": "destination_profile",
        "verified_at": None,
        "confidence": "unknown",
        "verification_status": "unverified",
    }
    return {
        "format_version": 1,
        "batch": {"name": "test-real-shape", "is_synthetic": False},
        "sources": [
            {
                "key": "wd-Q1",
                "name": "Wikidata Q1",
                "source_type": "open_data",
                "url": "https://www.wikidata.org/wiki/Q1",
                "license": "CC0-1.0",
            },
        ],
        "regions": [{"slug": "test-real-region", "name": "Test", "coverage_status": "unsupported"}],
        "places": [
            {
                "slug": "test-town",
                "kind": "destination",
                "region": "test-real-region",
                "canonical_name": "Test Town",
                "wikidata_id": "Q1",
                "location": {"lat": 35.0, "lon": 74.0, "source": "wd-Q1"},
                "provenance": prov,
            },
            {
                "slug": "test-lake",
                "kind": "attraction",
                "parent": "test-town",
                "region": "test-real-region",
                "canonical_name": "Test Lake",
                "wikidata_id": "Q2",
                "location": None,
                "provenance": {**prov, "data_type": "attraction_profile"},
            },
        ],
    }


def loaded(data: dict[str, Any], path: str = "test.yaml") -> LoadedFile:
    sha = hashlib.sha256(json.dumps(data, sort_keys=True, default=str).encode()).hexdigest()
    return LoadedFile(path, sha, ImportFile.model_validate(data))
