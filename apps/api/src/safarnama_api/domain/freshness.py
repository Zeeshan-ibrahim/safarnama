"""Freshness of a record against its configured policy. No default periods exist here."""

from datetime import datetime, timedelta
from enum import StrEnum


class Freshness(StrEnum):
    NOT_ASSESSED = "not_assessed"  # no policy agreed for this data type
    UNVERIFIED = "unverified"  # a policy exists, but the record was never verified
    CURRENT = "current"
    REVIEW_DUE = "review_due"
    STALE = "stale"


def assess_freshness(
    *,
    review_after_days: int | None,
    stale_after_days: int | None,
    verified_at: datetime | None,
    now: datetime,
) -> Freshness:
    """`verified_at` must be None unless the record is verified."""
    if review_after_days is None or stale_after_days is None:
        return Freshness.NOT_ASSESSED
    if verified_at is None or verified_at > now:
        return Freshness.UNVERIFIED
    age = now - verified_at
    if age >= timedelta(days=stale_after_days):
        return Freshness.STALE
    if age >= timedelta(days=review_after_days):
        return Freshness.REVIEW_DUE
    return Freshness.CURRENT
