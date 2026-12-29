"""Drives calculated in advance, so the API doesn't need the routing engine.

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import geoalchemy2
import sqlalchemy as sa
from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _geography(kind: str) -> geoalchemy2.Geography:
    return geoalchemy2.Geography(geometry_type=kind, srid=4326, spatial_index=False)


def upgrade() -> None:
    op.create_table(
        "drives",
        sa.Column("ref", sa.String(320), primary_key=True),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("category", sa.String(40), nullable=False),
        sa.Column("start_name", sa.String(200), nullable=False),
        sa.Column("end_name", sa.String(200), nullable=False),
        sa.Column("start_location", _geography("POINT"), nullable=False),
        sa.Column("end_location", _geography("POINT"), nullable=False),
        sa.Column("line", _geography("LINESTRING")),
        sa.Column("distance_meters", sa.Integer()),
        sa.Column("duration_seconds", sa.Integer()),
        sa.Column("reason", sa.String(40)),
        sa.Column("map_date", sa.Date()),
        sa.Column("calculated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("reason IN ('no_road_nearby', 'no_route')", name="reason"),
        sa.CheckConstraint(
            "num_nulls(line, distance_meters, duration_seconds)"
            " = CASE WHEN reason IS NULL THEN 0 ELSE 3 END",
            name="route_or_reason",
        ),
    )


def downgrade() -> None:
    op.drop_table("drives")
