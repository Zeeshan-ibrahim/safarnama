from safarnama_api.places import search
from safarnama_api.places.search import Kind, KnownPlace
from safarnama_api.routing.types import Point


def _place(
    name: str,
    kind: Kind = "town",
    lat: float = 0.0,
    *,
    region: str | None = None,
    aliases: tuple[str, ...] = (),
    local: str | None = None,
) -> KnownPlace:
    ref = f"{kind}:{name}:{lat}"
    return KnownPlace(ref, kind, name, local, None, region, aliases, Point(lat, 0.0))


def _names(places: list[KnownPlace]) -> list[str]:
    return [p.name for p in places]


def test_whole_names_come_first_then_the_start_of_a_name() -> None:
    places = [_place("Old Alpha"), _place("Alphaville", "city"), _place("Alpha")]
    assert _names(search.search(places, " ALPHA ", 5)) == ["Alpha", "Alphaville", "Old Alpha"]


def test_finds_accents_other_names_local_names_and_regions() -> None:
    places = [
        _place("Bétà", "destination", region="Example Valley", aliases=("Gamma",), local="بیٹا"),
        _place("Elsewhere"),
    ]
    for query in ("beta", "gam", "بیٹا", "valley"):
        assert _names(search.search(places, query, 5)) == ["Bétà"], query
    assert search.search(places, "  ", 5) == []


def test_exact_means_the_whole_name_or_another_name() -> None:
    place = _place("Alpha", aliases=("First Town",))
    assert search.is_exact(place, "alpha")
    assert search.is_exact(place, "first town")
    assert not search.is_exact(place, "alph")


def test_our_record_of_a_town_replaces_the_maps() -> None:
    ours = _place("Alpha", "destination", 0.0)
    twin, far = _place("Alpha", "town", 0.05), _place("Alpha", "town", 5.0)
    assert search.without_duplicates([twin, far, ours]) == [ours, far]


def test_nearest_prefers_the_city_to_its_suburb_but_not_to_a_separate_town() -> None:
    city, suburb, town = (
        _place("City", "city", 0.0),
        _place("Suburb", lat=0.1),
        _place("Town", lat=1.0),
    )
    places = [city, suburb, town, _place("Lake", "attraction", 1.0)]
    assert search.nearest(places, Point(0.1, 0.0), 50_000) == city
    assert search.nearest(places, Point(1.0, 0.0), 50_000) == town
    assert search.nearest(places, Point(9.0, 0.0), 50_000) is None


def test_small_towns_are_told_apart_by_a_city() -> None:
    city, town, remote = (
        _place("City", "city", 0.0),
        _place("Alpha", lat=0.3),
        _place("Alpha", lat=9.0),
    )
    places = [city, town, remote]
    assert search.nearby_city(places, town) == "City"
    assert search.nearby_city(places, remote) is None
    assert search.nearby_city(places, city) is None
