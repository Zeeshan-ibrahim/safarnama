"""Controlled vocabularies shared by persistence, import and (later) API layers.

These are labels only. They encode no verification or freshness policy.
"""

from enum import StrEnum


class PlaceKind(StrEnum):
    DESTINATION = "destination"
    ATTRACTION = "attraction"


class CoverageStatus(StrEnum):
    SUPPORTED = "supported"
    PARTIAL = "partial"
    UNSUPPORTED = "unsupported"


class SourceType(StrEnum):
    OPEN_DATA = "open_data"
    OFFICIAL = "official"
    REFERENCE = "reference"
    OTHER = "other"
    SYNTHETIC = "synthetic"


class DataType(StrEnum):
    """Data types that freshness policies are configured against."""

    DESTINATION_PROFILE = "destination_profile"
    ATTRACTION_PROFILE = "attraction_profile"
    SEASONAL_ACCESS = "seasonal_access"
    VISIT_DURATION = "visit_duration"


class Confidence(StrEnum):
    """Display levels from doc 05 §10, plus UNKNOWN for unassessed data."""

    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    UNKNOWN = "unknown"


class VerificationStatus(StrEnum):
    UNVERIFIED = "unverified"
    VERIFIED = "verified"


class ReviewOutcome(StrEnum):
    CONFIRMED = "confirmed"
    PROBLEM = "problem"


class ReviewBasis(StrEnum):
    """How a reviewer knows."""

    VISITED = "visited"
    LOCAL_CONTACT = "local_contact"
    ONLINE = "online"


class Role(StrEnum):
    """What someone with an account may do. Each role can do everything the ones above it can.

    Only one account is the superadmin, who alone decides who is an admin.
    """

    USER = "user"
    REVIEWER = "reviewer"
    ADMIN = "admin"
    SUPERADMIN = "superadmin"


def values(enum: type[StrEnum]) -> list[str]:
    return [member.value for member in enum]
