"""What a reviewer may send. Everything here is made up."""

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from safarnama_api.review.schemas import ReviewIn, is_google_maps

BASE = {
    "ref": "place:fictional-lake",
    "outcome": "confirmed",
    "basis": "visited",
    "reviewer": "Test Reviewer",
}


def test_a_visit_needs_no_link() -> None:
    review = ReviewIn.model_validate({**BASE, "reviewer": "  Test Reviewer "})
    assert review.reviewer == "Test Reviewer"


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"reviewer": "  "}, "at least 1"),
        ({"basis": "online"}, "Add the link"),
        ({"source_url": "javascript:alert(1)"}, "URL"),
        ({"source_url": "https://www.google.com/maps/dir/a/b"}, "Google Maps"),
        ({"outcome": "problem"}, "what is wrong"),
        ({"outcome": "problem", "note": "Closed", "facts": {"lat": 1, "lon": 1}}, "choose Confirm"),
        ({"facts": {"lat": 1}}, "both latitude"),
        ({"facts": {"lat": 91, "lon": 1}}, "less than or equal to 90"),
        ({"facts": {"visit_min_minutes": 60}}, "both the shortest"),
        ({"facts": {"visit_min_minutes": 60, "visit_max_minutes": 30}}, "longer than"),
        ({"facts": {"season_start": 5}}, "first and last"),
        ({"facts": {"season_start": 0, "season_end": 5}}, "greater than or equal to 1"),
        ({"facts": {"season_note": "Snow"}}, "open months"),
        ({"facts": {"access": "no_road", "drive_minutes": 30}}, "no road"),
        ({"facts": {"price": 5}}, "Extra"),
    ],
)
def test_incomplete_or_wrong_answers_are_refused(change: dict[str, object], message: str) -> None:
    with pytest.raises(ValidationError, match=message):
        ReviewIn.model_validate({**BASE, **change})


@pytest.mark.parametrize(
    ("url", "expected"),
    [
        ("https://maps.app.goo.gl/abc", True),
        ("https://goo.gl/maps/abc", True),
        ("https://maps.google.com.pk/x", True),
        ("https://www.google.com/search?q=x", False),
        ("https://notgoogle.example/maps", False),
        ("https://example.org/maps", False),
    ],
)
def test_google_maps_links(url: str, expected: bool) -> None:
    assert is_google_maps(url) is expected


def test_review_is_off_by_default(client_without_db: TestClient) -> None:
    for response in (
        client_without_db.get("/review/items"),
        client_without_db.post("/review/item", json=BASE),
    ):
        assert (response.status_code, response.json()["detail"]) == (404, "review_disabled")
