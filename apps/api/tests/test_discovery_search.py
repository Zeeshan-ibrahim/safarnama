"""Search rules on in-memory places. All names are fictional."""

from safarnama_api.discovery.search import SearchFilters, match, search
from safarnama_api.domain.seasons import SeasonStatus
from safarnama_api.persistence.models import Place, SeasonalWindow, Tag

LAKES = Tag(slug="lakes", label="Lakes")
CULTURE = Tag(slug="culture", label="Culture")


def place(
    name: str,
    *,
    aliases: tuple[str, ...] = (),
    tags: tuple[Tag, ...] = (),
    windows: tuple[tuple[int, int], ...] = (),
    attractions: tuple[Place, ...] = (),
) -> Place:
    return Place(
        slug=name.lower().replace(" ", "-"),
        canonical_name=name,
        aliases=list(aliases),
        tags=list(tags),
        seasonal_windows=[SeasonalWindow(start_month=s, end_month=e) for s, e in windows],
        attractions=list(attractions),
    )


def names(destinations: list[Place], **filters: object) -> list[str]:
    hits = search(destinations, SearchFilters(**filters))  # type: ignore[arg-type]
    return [h.destination.canonical_name for h in hits]


def test_no_filters_returns_everything_by_name_without_reasons() -> None:
    destinations = [place("Zeta"), place("alpha"), place("Épsilon")]
    assert names(destinations) == ["alpha", "Épsilon", "Zeta"]
    hit = match(destinations[0], SearchFilters())
    assert hit is not None and hit.season_status is None and hit.reasons == []


def test_query_ignores_case_and_accents_and_covers_aliases_and_attractions() -> None:
    town = place("Tówn", aliases=("Old Name",), attractions=(place("Blue Lake"),))
    for q in ("town", "TÓWN", "old n", "blue"):
        assert names([town], q=q) == ["Tówn"], q
    assert names([town], q="nowhere") == []


def test_tags_match_any_and_reason_names_the_attraction() -> None:
    town = place("Town", attractions=(place("Lake", tags=(LAKES,)),))
    hit = match(town, SearchFilters(tags=("lakes", "culture")))
    assert hit is not None
    assert [(r.filter, r.value, r.place_slug) for r in hit.reasons] == [("tag", "lakes", "lake")]
    assert match(town, SearchFilters(tags=("culture",))) is None


def test_all_given_filters_must_match() -> None:
    town = place("Town", tags=(CULTURE,))
    assert names([town], q="town", tags=("culture",)) == ["Town"]
    assert names([town], q="town", tags=("lakes",)) == []


def test_month_excludes_only_stated_out_of_season_and_puts_unknown_last() -> None:
    destinations = [
        place("A unknown"),
        place("B closed", windows=((5, 6),)),
        place("C open", windows=((11, 3),)),
    ]
    hits = search(destinations, SearchFilters(month=1))
    assert [(h.destination.canonical_name, h.season_status) for h in hits] == [
        ("C open", SeasonStatus.IN_STATED_SEASON),
        ("A unknown", SeasonStatus.NOT_STATED),
    ]
    assert hits[1].reasons == []  # unknown season is never offered as a reason
