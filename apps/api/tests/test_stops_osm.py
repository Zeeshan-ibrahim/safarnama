"""Which map entries count as stops. All names here are made up."""

from pathlib import Path

import pytest

from safarnama_api.stops.osm import Classified, classify, extract
from safarnama_api.stops.types import StopKind


def stop(**tags: str) -> Classified:
    found = classify({k.replace("__", ":"): v for k, v in tags.items()})
    assert isinstance(found, Classified), found
    return found


@pytest.mark.parametrize(
    ("tags", "kind"),
    [
        ({"amenity": "fuel"}, StopKind.FUEL),
        ({"amenity": "charging_station"}, StopKind.CHARGING),
        ({"highway": "services"}, StopKind.REST_AREA),
        ({"tourism": "guest_house", "name": "Example Inn"}, StopKind.STAY),
        ({"tourism": "hotel", "amenity": "restaurant", "name": "Example"}, StopKind.STAY),
        ({"amenity": "cafe", "name": "Example"}, StopKind.FOOD),
        ({"tourism": "viewpoint", "name": "Example Valley View"}, StopKind.VIEWPOINT),
        ({"tourism": "viewpoint", "name": "Example", "wikidata": "Q1"}, StopKind.VIEWPOINT),
        ({"tourism": "museum", "name": "Example", "wikipedia": "en:Example"}, StopKind.ATTRACTION),
        ({"place": "town", "name": "Example"}, StopKind.TOWN),
    ],
)
def test_kinds(tags: dict[str, str], kind: StopKind) -> None:
    assert stop(**tags).kind is kind


@pytest.mark.parametrize(
    "tags",
    [
        {"amenity": "school"},
        {"tourism": "hostel", "name": "Student Hostel"},
        {"highway": "primary"},
    ],
)
def test_other_entries_are_ignored(tags: dict[str, str]) -> None:
    assert classify(tags) is None


@pytest.mark.parametrize(
    ("tags", "reason"),
    [
        ({"amenity": "cafe"}, "no name"),
        ({"amenity": "cafe", "name": "  "}, "no name"),
        ({"amenity": "fuel", "disused": "yes"}, "closed down"),
        ({"amenity": "fuel", "access": "private"}, "not open to the public"),
        ({"tourism": "attraction", "name": "Housing Phase 2"}, "attraction without"),
        ({"tourism": "viewpoint", "name": "Somebody's Place"}, "not named after scenery"),
        ({"tourism": "viewpoint", "name": "A Person, H#1, St 2 view"}, "home address"),
        ({"tourism": "guest_house", "name": "House No. A-1"}, "home address"),
        ({"tourism": "hotel", "name": "street no 9"}, "home address"),
    ],
)
def test_unsuitable_entries_are_skipped(tags: dict[str, str], reason: str) -> None:
    result = classify(tags)
    assert isinstance(result, str) and reason in result


@pytest.mark.parametrize("name", ["Pizza 2000", "House of Kebab", "Food Street", "Hotel One"])
def test_ordinary_names_are_not_mistaken_for_addresses(name: str) -> None:
    assert stop(amenity="restaurant", name=name).name == name


def test_english_name_is_preferred_and_local_name_kept() -> None:
    found = stop(place="city", name="مثال", name__en="Example")
    assert (found.name, found.local_name) == ("Example", "مثال")
    assert stop(place="city", name="مثال").local_name is None


def test_brand_stands_in_for_a_missing_name() -> None:
    assert stop(amenity="fuel", brand="Example Oil").name == "Example Oil"


def test_only_listed_details_are_kept() -> None:
    found = stop(
        tourism="hotel", name="Example", stars="3", phone="0300-0000000", wikidata="not an id"
    )
    assert found.details == {"stars": "3"}
    assert found.wikidata_id is None


def test_extract_reads_points_and_outlines(tmp_path: Path) -> None:
    corners = [(1.0, 2.0), (1.0, 2.2), (1.2, 2.2), (1.2, 2.0)]
    nodes = "".join(
        f'<node id="{i}" version="1" lat="{lat}" lon="{lon}"/>'
        for i, (lat, lon) in enumerate(corners, start=1)
    )
    refs = "".join(f'<nd ref="{i}"/>' for i in (1, 2, 3, 4, 1))
    path = tmp_path / "map.osm"
    path.write_text(
        '<osm version="0.6">'
        f"{nodes}"
        '<node id="9" version="1" lat="5" lon="6"><tag k="amenity" v="fuel"/></node>'
        '<node id="10" version="1" lat="5" lon="6"><tag k="amenity" v="cafe"/></node>'
        f'<way id="7" version="1">{refs}'
        '<tag k="tourism" v="hotel"/><tag k="name" v="Example"/></way>'
        '<way id="8" version="1"><nd ref="99"/><tag k="amenity" v="fuel"/></way>'
        "</osm>"
    )
    result = extract(path)
    found = {s.osm_key: (s.point.lat, s.point.lon) for s in result.stops}
    assert found["node/9"] == (5, 6)
    assert found["way/7"] == pytest.approx((1.1, 2.1))
    assert dict(result.skipped) == {"no name": 1, "no location": 1}
