"""SQLAlchemy ORM models for the travel data foundation (see docs/adr/0001)."""

import uuid
from datetime import date, datetime
from typing import Any

from geoalchemy2 import Geography
from sqlalchemy import (
    ARRAY,
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    Integer,
    MetaData,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from safarnama_api.domain.vocabulary import (
    Confidence,
    CoverageStatus,
    DataType,
    PlaceKind,
    ReviewBasis,
    ReviewOutcome,
    Role,
    SourceType,
    VerificationStatus,
    values,
)
from safarnama_api.stops.types import StopKind

NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


def _in(column: str, allowed: list[str]) -> str:
    quoted = ", ".join(f"'{v}'" for v in allowed)
    return f"{column} IN ({quoted})"


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


def _uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)


def _created_at() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


def _updated_at() -> Mapped[datetime]:
    return mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class ImportBatch(Base):
    __tablename__ = "import_batches"

    id: Mapped[uuid.UUID] = _uuid_pk()
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    file_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False)
    collected_at: Mapped[date | None] = mapped_column(Date)
    record_counts: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    imported_at: Mapped[datetime] = _created_at()


class DataSource(Base):
    __tablename__ = "data_sources"
    __table_args__ = (CheckConstraint(_in("source_type", values(SourceType)), name="source_type"),)

    id: Mapped[uuid.UUID] = _uuid_pk()
    key: Mapped[str] = mapped_column(String(200), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(300), nullable=False)
    source_type: Mapped[str] = mapped_column(String(20), nullable=False)
    url: Mapped[str | None] = mapped_column(Text)
    license: Mapped[str | None] = mapped_column(String(100))
    accessed_at: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = _created_at()
    updated_at: Mapped[datetime] = _updated_at()


class Region(Base):
    __tablename__ = "regions"
    __table_args__ = (
        CheckConstraint(_in("coverage_status", values(CoverageStatus)), name="coverage_status"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    slug: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    coverage_status: Mapped[str] = mapped_column(String(20), nullable=False)
    # The engine's times are far too short here, so travellers are warned.
    mountainous: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    is_synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False)
    created_at: Mapped[datetime] = _created_at()
    updated_at: Mapped[datetime] = _updated_at()


class Tag(Base):
    __tablename__ = "tags"

    id: Mapped[uuid.UUID] = _uuid_pk()
    slug: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    label: Mapped[str] = mapped_column(String(200), nullable=False)


class PlaceTag(Base):
    __tablename__ = "place_tags"

    place_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("places.id", ondelete="CASCADE"), primary_key=True
    )
    tag_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True
    )


def _provenance_constraints(data_types: list[str]) -> tuple[CheckConstraint, ...]:
    return (
        CheckConstraint(_in("data_type", data_types), name="data_type"),
        CheckConstraint(_in("confidence", values(Confidence)), name="confidence"),
        CheckConstraint(
            _in("verification_status", values(VerificationStatus)), name="verification_status"
        ),
        CheckConstraint(
            "verification_status <> 'verified' OR verified_at IS NOT NULL",
            name="verified_requires_timestamp",
        ),
    )


class Place(Base):
    """A destination (town/hub) or an attraction within a destination. See ADR 0001."""

    __tablename__ = "places"
    __table_args__ = (
        CheckConstraint(_in("kind", values(PlaceKind)), name="kind"),
        CheckConstraint(
            "(kind = 'attraction' AND parent_id IS NOT NULL)"
            " OR (kind = 'destination' AND parent_id IS NULL)",
            name="parent_matches_kind",
        ),
        CheckConstraint(
            "kind = 'attraction' OR"
            " (visit_duration_min_minutes IS NULL AND visit_duration_max_minutes IS NULL)",
            name="visit_duration_attraction_only",
        ),
        CheckConstraint(
            "(visit_duration_min_minutes IS NULL) = (visit_duration_max_minutes IS NULL)"
            " AND (visit_duration_min_minutes IS NULL) = (visit_duration_source_id IS NULL)",
            name="visit_duration_complete",
        ),
        CheckConstraint(
            "visit_duration_min_minutes IS NULL"
            " OR (visit_duration_min_minutes > 0"
            " AND visit_duration_min_minutes <= visit_duration_max_minutes)",
            name="visit_duration_range",
        ),
        CheckConstraint(
            "(location IS NULL) = (location_source_id IS NULL)", name="location_has_source"
        ),
        *_provenance_constraints(
            [DataType.DESTINATION_PROFILE.value, DataType.ATTRACTION_PROFILE.value]
        ),
        Index("ix_places_location", "location", postgresql_using="gist"),
        Index("ix_places_region_id", "region_id"),
        Index("ix_places_parent_id", "parent_id"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    slug: Mapped[str] = mapped_column(String(150), nullable=False, unique=True)
    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    parent_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("places.id", ondelete="RESTRICT")
    )
    region_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("regions.id", ondelete="RESTRICT"), nullable=False
    )
    canonical_name: Mapped[str] = mapped_column(String(200), nullable=False)
    aliases: Mapped[list[str]] = mapped_column(
        ARRAY(String(200)), nullable=False, server_default=text("'{}'")
    )
    category: Mapped[str | None] = mapped_column(String(100))
    wikidata_id: Mapped[str | None] = mapped_column(String(20), unique=True)
    location: Mapped[Any | None] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=False)
    )
    location_source_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("data_sources.id"))
    visit_duration_min_minutes: Mapped[int | None] = mapped_column(Integer)
    visit_duration_max_minutes: Mapped[int | None] = mapped_column(Integer)
    visit_duration_source_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("data_sources.id")
    )
    # Provenance of the place record itself.
    source_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("data_sources.id"), nullable=False)
    data_type: Mapped[str] = mapped_column(String(40), nullable=False)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    confidence: Mapped[str] = mapped_column(String(20), nullable=False)
    verification_status: Mapped[str] = mapped_column(String(20), nullable=False)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False)
    import_batch_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("import_batches.id"))
    # Our team took it out of the app. Kept, so that it can be brought back.
    hidden: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime] = _created_at()
    updated_at: Mapped[datetime] = _updated_at()

    region: Mapped[Region] = relationship()
    parent: Mapped["Place | None"] = relationship(remote_side=[id], back_populates="attractions")
    # passive_deletes: leave a destination's attractions to the RESTRICT foreign key.
    attractions: Mapped[list["Place"]] = relationship(
        back_populates="parent", passive_deletes="all"
    )
    source: Mapped[DataSource] = relationship(foreign_keys=[source_id])
    location_source: Mapped[DataSource | None] = relationship(foreign_keys=[location_source_id])
    visit_duration_source: Mapped[DataSource | None] = relationship(
        foreign_keys=[visit_duration_source_id]
    )
    tags: Mapped[list[Tag]] = relationship(secondary="place_tags")
    seasonal_windows: Mapped[list["SeasonalWindow"]] = relationship(
        back_populates="place", cascade="all, delete-orphan"
    )


class SeasonalWindow(Base):
    """Months in which a place is stated to be accessible. May wrap the year (11 → 3)."""

    __tablename__ = "seasonal_windows"
    __table_args__ = (
        CheckConstraint("start_month BETWEEN 1 AND 12", name="start_month"),
        CheckConstraint("end_month BETWEEN 1 AND 12", name="end_month"),
        *_provenance_constraints([DataType.SEASONAL_ACCESS.value]),
        UniqueConstraint("place_id", "start_month", "end_month", "source_id"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    place_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("places.id", ondelete="CASCADE"), nullable=False
    )
    start_month: Mapped[int] = mapped_column(Integer, nullable=False)
    end_month: Mapped[int] = mapped_column(Integer, nullable=False)
    access_note: Mapped[str | None] = mapped_column(Text)
    source_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("data_sources.id"), nullable=False)
    data_type: Mapped[str] = mapped_column(String(40), nullable=False)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    confidence: Mapped[str] = mapped_column(String(20), nullable=False)
    verification_status: Mapped[str] = mapped_column(String(20), nullable=False)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False)
    created_at: Mapped[datetime] = _created_at()
    updated_at: Mapped[datetime] = _updated_at()

    place: Mapped[Place] = relationship(back_populates="seasonal_windows")
    source: Mapped[DataSource] = relationship()


class RouteStop(Base):
    """A stop from OpenStreetMap. Replaced as a whole on each map update; see `osm_key`.

    Kept apart from `places`, which holds our own curated records.
    """

    __tablename__ = "route_stops"
    __table_args__ = (
        CheckConstraint(_in("kind", values(StopKind)), name="kind"),
        CheckConstraint(
            "name IS NOT NULL OR kind IN ('fuel', 'charging', 'rest_area')", name="named"
        ),
        Index("ix_route_stops_location", "location", postgresql_using="gist"),
    )

    osm_key: Mapped[str] = mapped_column(String(40), primary_key=True)
    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    subtype: Mapped[str] = mapped_column(String(40), nullable=False)
    name: Mapped[str | None] = mapped_column(String(200))
    local_name: Mapped[str | None] = mapped_column(String(200))
    wikidata_id: Mapped[str | None] = mapped_column(String(20))
    details: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    location: Mapped[Any] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=False
    )
    source_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("data_sources.id"), nullable=False)


class Drive(Base):
    """A drive for our team to check, calculated by the routing engine. See review/drives.py."""

    __tablename__ = "drives"
    __table_args__ = (
        CheckConstraint(
            "reason IN ('no_road_nearby', 'no_route', 'routing_unavailable')", name="reason"
        ),
        CheckConstraint(
            "num_nulls(line, distance_meters, duration_seconds)"
            " = CASE WHEN reason IS NULL THEN 0 ELSE 3 END",
            name="route_or_reason",
        ),
    )

    ref: Mapped[str] = mapped_column(String(320), primary_key=True)
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    category: Mapped[str] = mapped_column(String(40), nullable=False)
    start_name: Mapped[str] = mapped_column(String(200), nullable=False)
    end_name: Mapped[str] = mapped_column(String(200), nullable=False)
    start_location: Mapped[Any] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=False
    )
    end_location: Mapped[Any] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=False
    )
    line: Mapped[Any | None] = mapped_column(
        Geography(geometry_type="LINESTRING", srid=4326, spatial_index=False)
    )
    distance_meters: Mapped[int | None] = mapped_column(Integer)
    duration_seconds: Mapped[int | None] = mapped_column(Integer)
    reason: Mapped[str | None] = mapped_column(String(40))
    map_date: Mapped[date | None] = mapped_column(Date)
    calculated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class Reviewer(Base):
    """Someone with an account. Their role says what they may do.

    The table is named after its first use, when only reviewers had accounts.
    """

    __tablename__ = "reviewers"
    __table_args__ = (
        CheckConstraint("email = lower(email)", name="email_lowercase"),
        CheckConstraint(_in("role", values(Role)), name="role"),
        Index(
            "uq_reviewers_superadmin",
            "role",
            unique=True,
            postgresql_where=text("role = 'superadmin'"),
        ),
        UniqueConstraint("email"),
        UniqueConstraint("invite_hash"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    email: Mapped[str] = mapped_column(String(254), nullable=False)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    role: Mapped[str] = mapped_column(
        String(20), nullable=False, default=Role.REVIEWER, server_default=Role.REVIEWER
    )
    # Asked for an account and is waiting for an admin. Can't sign in yet.
    pending: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    active: Mapped[bool] = mapped_column(Boolean, nullable=False)  # false: blocked
    password_hash: Mapped[str | None] = mapped_column(String(200))
    invite_hash: Mapped[str | None] = mapped_column(String(64))
    invite_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    failed_attempts: Mapped[int] = mapped_column(Integer, nullable=False)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_sign_in_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _created_at()


class ReviewerSession(Base):
    __tablename__ = "reviewer_sessions"
    __table_args__ = (Index("ix_reviewer_sessions_reviewer_id", "reviewer_id"),)

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    reviewer_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("reviewers.id", ondelete="CASCADE"), nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class Review(Base):
    """One answer from our team. Rows are only ever added; the newest one counts.

    `ref` is not a foreign key: map updates replace stops, and reviews must outlive them.
    """

    __tablename__ = "reviews"
    __table_args__ = (
        CheckConstraint(_in("outcome", values(ReviewOutcome)), name="outcome"),
        CheckConstraint(_in("basis", values(ReviewBasis)), name="basis"),
        Index("ix_reviews_ref", "ref", "id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    ref: Mapped[str] = mapped_column(String(320), nullable=False)
    outcome: Mapped[str] = mapped_column(String(20), nullable=False)
    basis: Mapped[str] = mapped_column(String(20), nullable=False)
    reviewer: Mapped[str] = mapped_column(String(80), nullable=False)  # name at the time
    reviewer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("reviewers.id"))
    source_url: Mapped[str | None] = mapped_column(Text)
    note: Mapped[str | None] = mapped_column(Text)
    facts: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class DataChange(Base):
    """A place or drive that our team added or edited. Rows are only ever added.

    Import files know nothing about these, so they are applied again after every load, in
    order. `ref` is `place:<slug>` or `drive:<start>:<end>`. See review/changes.py.
    """

    __tablename__ = "data_changes"
    __table_args__ = (
        CheckConstraint(_in("basis", values(ReviewBasis)), name="basis"),
        Index("ix_data_changes_ref", "ref", "id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    ref: Mapped[str] = mapped_column(String(320), nullable=False)
    values: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    basis: Mapped[str | None] = mapped_column(String(20))
    source_url: Mapped[str | None] = mapped_column(Text)
    note: Mapped[str | None] = mapped_column(Text)
    editor: Mapped[str] = mapped_column(String(80), nullable=False)  # name at the time
    editor_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("reviewers.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class PlacePicture(Base):
    """A picture of a place. `key` names the file in the picture store.

    `place_slug` is not a foreign key: like reviews, pictures must outlive a rebuilt database.
    """

    __tablename__ = "place_pictures"
    __table_args__ = (
        UniqueConstraint("key"),
        Index("ix_place_pictures_place_slug", "place_slug"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    place_slug: Mapped[str] = mapped_column(String(150), nullable=False)
    key: Mapped[str] = mapped_column(String(300), nullable=False)
    alt: Mapped[str] = mapped_column(String(200), nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False)  # the lowest is the main one
    uploader: Mapped[str] = mapped_column(String(80), nullable=False)  # name at the time
    uploader_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("reviewers.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class Trip(Base):
    """A journey in someone's account. Only its stops and choices count: routes, times and
    warnings are worked out again every time it is opened."""

    __tablename__ = "trips"
    __table_args__ = (Index("ix_trips_account_id", "account_id", "updated_at"),)

    id: Mapped[uuid.UUID] = _uuid_pk()
    account_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("reviewers.id", ondelete="CASCADE"), nullable=False
    )
    # False: kept by itself as a recent journey, until newer ones push it out.
    saved: Mapped[bool] = mapped_column(Boolean, nullable=False)
    name: Mapped[str | None] = mapped_column(String(80))  # only when someone chose one
    title: Mapped[str] = mapped_column(String(420), nullable=False)
    journey: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    # What the list shows: the stops' names and a rough line. Never used for planning.
    preview: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
