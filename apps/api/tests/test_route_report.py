from datetime import UTC, date, datetime
from pathlib import Path

import pytest

from safarnama_api.routing.report import Section, Stop, build_sections, duration_text, run
from safarnama_api.routing.types import (
    DrivenPath,
    EngineInfo,
    Point,
    RoutingError,
    UnresolvedReason,
)

from .importer_helpers import FIXTURE, REPO_ROOT

TOWN, LAKE, PEAK = (Stop(n, Point(0, i / 10)) for i, n in enumerate(("Town", "Lake", "Peak")))


class FakeProvider:
    def drive(self, start: Point, end: Point) -> DrivenPath:
        if end == PEAK.point:
            raise RoutingError(UnresolvedReason.NO_ROUTE)
        return DrivenPath(90_000, 5_400, (start, end))

    def info(self) -> EngineInfo:
        return EngineInfo("Fake", None, "Fictional map", date(2026, 12, 1))


def _report(*journeys: list[Stop]) -> str:
    now = datetime(2026, 12, 29, tzinfo=UTC)
    return run(FakeProvider(), [Section("Journeys", list(journeys))], max_gap=1000, now=now)


def test_report_shows_results_reasons_and_caveats() -> None:
    text = _report([TOWN, LAKE, PEAK], [TOWN, LAKE, TOWN])
    assert "| Town | Lake | 90.0 km | 1 h 30 min | 60 km/h | 0 m / 0 m | Route found |  |" in text
    assert "| Lake | Peak |  |  |  |  | No drivable connection |  |" in text
    assert "| **Total:** Town | Peak | Not available |" in text
    assert "| **Total:** Town | Town | 180.0 km | 3 h 00 min |" in text
    assert "not travel advice" in text
    assert "3 of 4 legs found" in text
    widths = {line.count("|") for line in text.splitlines() if line.startswith("|")}
    assert widths == {9}


@pytest.mark.parametrize(("seconds", "text"), [(59, "1 min"), (3_599, "1 h 00 min"), (0, "0 min")])
def test_duration_text(seconds: int, text: str) -> None:
    assert duration_text(seconds) == text


def test_repository_report_file_matches_the_place_data() -> None:
    config = REPO_ROOT / "data" / "routing" / "report.yaml"
    files = sorted((REPO_ROOT / "data" / "curated" / "staging").glob("*.yaml"))
    journeys, attractions = build_sections(config, files)
    assert [s.name for s in journeys.journeys[0]] == ["Lahore", "Islamabad", "Naran", "Karimabad"]
    assert len(attractions.journeys) == 29


def test_unknown_places_are_reported(tmp_path: Path) -> None:
    config = tmp_path / "report.yaml"
    config.write_text("points: {}\njourneys: [[fictional-town-a, nowhere]]\n")
    with pytest.raises(ValueError, match="nowhere"):
        build_sections(config, [FIXTURE])
