"""Journeys kept in someone's account.

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "trips",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "account_id",
            sa.Uuid(),
            sa.ForeignKey("reviewers.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("saved", sa.Boolean(), nullable=False),
        sa.Column("name", sa.String(80)),
        sa.Column("title", sa.String(420), nullable=False),
        sa.Column("journey", JSONB(), nullable=False),
        sa.Column("preview", JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_trips_account_id", "trips", ["account_id", "updated_at"])


def downgrade() -> None:
    op.drop_table("trips")
