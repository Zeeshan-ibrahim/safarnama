"""Pictures of places. The files themselves are kept elsewhere, see pictures/store.py.

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "place_pictures",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("place_slug", sa.String(150), nullable=False),
        sa.Column("key", sa.String(300), nullable=False),
        sa.Column("alt", sa.String(200), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("uploader", sa.String(80), nullable=False),
        sa.Column("uploader_id", sa.Uuid(), sa.ForeignKey("reviewers.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("key", name="uq_place_pictures_key"),
    )
    op.create_index("ix_place_pictures_place_slug", "place_pictures", ["place_slug"])


def downgrade() -> None:
    op.drop_table("place_pictures")
