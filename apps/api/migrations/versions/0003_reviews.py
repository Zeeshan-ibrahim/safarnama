"""Team reviews of places, drives and stops.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "reviews",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("ref", sa.String(320), nullable=False),
        sa.Column("outcome", sa.String(20), nullable=False),
        sa.Column("basis", sa.String(20), nullable=False),
        sa.Column("reviewer", sa.String(80), nullable=False),
        sa.Column("source_url", sa.Text()),
        sa.Column("note", sa.Text()),
        sa.Column("facts", postgresql.JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("outcome IN ('confirmed', 'problem')", name="outcome"),
        sa.CheckConstraint("basis IN ('visited', 'local_contact', 'online')", name="basis"),
    )
    op.create_index("ix_reviews_ref", "reviews", ["ref", "id"])


def downgrade() -> None:
    op.drop_table("reviews")
