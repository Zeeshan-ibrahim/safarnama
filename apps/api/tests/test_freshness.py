from datetime import UTC, datetime, timedelta

import pytest

from safarnama_api.domain.freshness import Freshness, assess_freshness

NOW = datetime(2026, 12, 1, tzinfo=UTC)


def _assess(age_days: int | None, review: int | None = 30, stale: int | None = 90) -> Freshness:
    verified_at = None if age_days is None else NOW - timedelta(days=age_days)
    return assess_freshness(
        review_after_days=review, stale_after_days=stale, verified_at=verified_at, now=NOW
    )


@pytest.mark.parametrize(
    ("age_days", "expected"),
    [
        (0, Freshness.CURRENT),
        (29, Freshness.CURRENT),
        (30, Freshness.REVIEW_DUE),
        (89, Freshness.REVIEW_DUE),
        (90, Freshness.STALE),
        (None, Freshness.UNVERIFIED),
        (-1, Freshness.UNVERIFIED),  # a future date is not evidence of anything
    ],
)
def test_freshness_against_policy(age_days: int | None, expected: Freshness) -> None:
    assert _assess(age_days) is expected


def test_no_policy_means_not_assessed_even_if_just_verified() -> None:
    assert _assess(0, review=None, stale=None) is Freshness.NOT_ASSESSED
