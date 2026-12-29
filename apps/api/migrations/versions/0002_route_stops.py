"""Stops along a route, from OpenStreetMap.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import geoalchemy2
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "route_stops",
        sa.Column("osm_key", sa.String(40), primary_key=True),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("subtype", sa.String(40), nullable=False),
        sa.Column("name", sa.String(200)),
        sa.Column("local_name", sa.String(200)),
        sa.Column("wikidata_id", sa.String(20)),
        sa.Column("details", postgresql.JSONB(), nullable=False),
        sa.Column(
            "location",
            geoalchemy2.Geography(geometry_type="POINT", srid=4326, spatial_index=False),
            nullable=False,
        ),
        sa.Column("source_id", sa.Uuid(), sa.ForeignKey("data_sources.id"), nullable=False),
        sa.CheckConstraint(
            "kind IN ('fuel', 'charging', 'food', 'rest_area', 'viewpoint', 'attraction',"
            " 'stay', 'town')",
            name="kind",
        ),
        sa.CheckConstraint(
            "name IS NOT NULL OR kind IN ('fuel', 'charging', 'rest_area')", name="named"
        ),
    )
    op.create_index("ix_route_stops_location", "route_stops", ["location"], postgresql_using="gist")


def downgrade() -> None:
    op.drop_table("route_stops")
