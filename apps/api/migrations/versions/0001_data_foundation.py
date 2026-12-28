"""Data foundation: sources, regions, places, tags, seasonal windows, import batches.

Revision ID: 0001
Revises:
Create Date: 2026-11-24
"""

from collections.abc import Sequence

import geoalchemy2
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PROVENANCE_CHECKS = {
    "confidence": "confidence IN ('high', 'medium', 'low', 'unknown')",
    "verification_status": "verification_status IN ('unverified', 'verified')",
    "verified_requires_timestamp": "verification_status <> 'verified' OR verified_at IS NOT NULL",
}


def _ts(name: str) -> sa.Column[sa.DateTime]:
    return sa.Column(name, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def _provenance_columns() -> list[sa.Column[object]]:
    return [
        sa.Column("source_id", sa.Uuid(), sa.ForeignKey("data_sources.id"), nullable=False),
        sa.Column("data_type", sa.String(40), nullable=False),
        sa.Column("verified_at", sa.DateTime(timezone=True)),
        sa.Column("confidence", sa.String(20), nullable=False),
        sa.Column("verification_status", sa.String(20), nullable=False),
        sa.Column("is_synthetic", sa.Boolean(), nullable=False),
    ]


def _provenance_checks(data_types: str) -> list[sa.CheckConstraint]:
    return [
        sa.CheckConstraint(f"data_type IN ({data_types})", name="data_type"),
        *(sa.CheckConstraint(sql, name=name) for name, sql in PROVENANCE_CHECKS.items()),
    ]


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")

    op.create_table(
        "import_batches",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("file_sha256", sa.String(64), nullable=False),
        sa.Column("is_synthetic", sa.Boolean(), nullable=False),
        sa.Column("collected_at", sa.Date()),
        sa.Column("record_counts", postgresql.JSONB(), nullable=False),
        _ts("imported_at"),
    )

    op.create_table(
        "data_sources",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("key", sa.String(200), nullable=False, unique=True),
        sa.Column("name", sa.String(300), nullable=False),
        sa.Column("source_type", sa.String(20), nullable=False),
        sa.Column("url", sa.Text()),
        sa.Column("license", sa.String(100)),
        sa.Column("accessed_at", sa.Date()),
        _ts("created_at"),
        _ts("updated_at"),
        sa.CheckConstraint(
            "source_type IN ('open_data', 'official', 'reference', 'other', 'synthetic')",
            name="source_type",
        ),
    )

    op.create_table(
        "regions",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("slug", sa.String(100), nullable=False, unique=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("coverage_status", sa.String(20), nullable=False),
        sa.Column("is_synthetic", sa.Boolean(), nullable=False),
        _ts("created_at"),
        _ts("updated_at"),
        sa.CheckConstraint(
            "coverage_status IN ('supported', 'partial', 'unsupported')", name="coverage_status"
        ),
    )

    op.create_table(
        "tags",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("slug", sa.String(100), nullable=False, unique=True),
        sa.Column("label", sa.String(200), nullable=False),
    )

    op.create_table(
        "places",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("slug", sa.String(150), nullable=False, unique=True),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("parent_id", sa.Uuid(), sa.ForeignKey("places.id", ondelete="RESTRICT")),
        sa.Column(
            "region_id", sa.Uuid(), sa.ForeignKey("regions.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column("canonical_name", sa.String(200), nullable=False),
        sa.Column(
            "aliases",
            postgresql.ARRAY(sa.String(200)),
            nullable=False,
            server_default=sa.text("'{}'"),
        ),
        sa.Column("category", sa.String(100)),
        sa.Column("wikidata_id", sa.String(20), unique=True),
        sa.Column(
            "location",
            geoalchemy2.Geography(geometry_type="POINT", srid=4326, spatial_index=False),
        ),
        sa.Column("location_source_id", sa.Uuid(), sa.ForeignKey("data_sources.id")),
        sa.Column("visit_duration_min_minutes", sa.Integer()),
        sa.Column("visit_duration_max_minutes", sa.Integer()),
        sa.Column("visit_duration_source_id", sa.Uuid(), sa.ForeignKey("data_sources.id")),
        *_provenance_columns(),
        sa.Column("import_batch_id", sa.Uuid(), sa.ForeignKey("import_batches.id")),
        _ts("created_at"),
        _ts("updated_at"),
        sa.CheckConstraint("kind IN ('destination', 'attraction')", name="kind"),
        sa.CheckConstraint(
            "(kind = 'attraction' AND parent_id IS NOT NULL)"
            " OR (kind = 'destination' AND parent_id IS NULL)",
            name="parent_matches_kind",
        ),
        sa.CheckConstraint(
            "kind = 'attraction' OR"
            " (visit_duration_min_minutes IS NULL AND visit_duration_max_minutes IS NULL)",
            name="visit_duration_attraction_only",
        ),
        sa.CheckConstraint(
            "(visit_duration_min_minutes IS NULL) = (visit_duration_max_minutes IS NULL)"
            " AND (visit_duration_min_minutes IS NULL) = (visit_duration_source_id IS NULL)",
            name="visit_duration_complete",
        ),
        sa.CheckConstraint(
            "visit_duration_min_minutes IS NULL"
            " OR (visit_duration_min_minutes > 0"
            " AND visit_duration_min_minutes <= visit_duration_max_minutes)",
            name="visit_duration_range",
        ),
        sa.CheckConstraint(
            "(location IS NULL) = (location_source_id IS NULL)", name="location_has_source"
        ),
        *_provenance_checks("'destination_profile', 'attraction_profile'"),
    )
    op.create_index("ix_places_location", "places", ["location"], postgresql_using="gist")
    op.create_index("ix_places_region_id", "places", ["region_id"])
    op.create_index("ix_places_parent_id", "places", ["parent_id"])

    op.create_table(
        "place_tags",
        sa.Column(
            "place_id", sa.Uuid(), sa.ForeignKey("places.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column(
            "tag_id", sa.Uuid(), sa.ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True
        ),
    )

    op.create_table(
        "seasonal_windows",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "place_id", sa.Uuid(), sa.ForeignKey("places.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("start_month", sa.Integer(), nullable=False),
        sa.Column("end_month", sa.Integer(), nullable=False),
        sa.Column("access_note", sa.Text()),
        *_provenance_columns(),
        _ts("created_at"),
        _ts("updated_at"),
        sa.CheckConstraint("start_month BETWEEN 1 AND 12", name="start_month"),
        sa.CheckConstraint("end_month BETWEEN 1 AND 12", name="end_month"),
        *_provenance_checks("'seasonal_access'"),
        sa.UniqueConstraint("place_id", "start_month", "end_month", "source_id"),
    )


def downgrade() -> None:
    op.drop_table("seasonal_windows")
    op.drop_table("place_tags")
    op.drop_index("ix_places_parent_id", table_name="places")
    op.drop_index("ix_places_region_id", table_name="places")
    op.drop_index("ix_places_location", table_name="places")
    op.drop_table("places")
    op.drop_table("tags")
    op.drop_table("regions")
    op.drop_table("data_sources")
    op.drop_table("import_batches")
    # The postgis extension is left in place; other objects may depend on it.
