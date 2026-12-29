"""Places and drives that our team adds or edits.

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "data_changes",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("ref", sa.String(320), nullable=False),
        sa.Column("values", postgresql.JSONB(), nullable=False),
        sa.Column("basis", sa.String(20)),
        sa.Column("source_url", sa.Text()),
        sa.Column("note", sa.Text()),
        sa.Column("editor", sa.String(80), nullable=False),
        sa.Column("editor_id", sa.Uuid(), sa.ForeignKey("reviewers.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("basis IN ('visited', 'local_contact', 'online')", name="basis"),
    )
    op.create_index("ix_data_changes_ref", "data_changes", ["ref", "id"])
    op.add_column(
        "places", sa.Column("hidden", sa.Boolean(), nullable=False, server_default=sa.false())
    )
    op.add_column(
        "regions", sa.Column("mountainous", sa.Boolean(), nullable=False, server_default=sa.false())
    )
    # A drive can now be added where no engine runs. Our team can still time it.
    op.drop_constraint("reason", "drives", type_="check")
    op.create_check_constraint(
        "reason", "drives", "reason IN ('no_road_nearby', 'no_route', 'routing_unavailable')"
    )


def downgrade() -> None:
    op.execute("DELETE FROM drives WHERE reason = 'routing_unavailable'")
    op.drop_constraint("reason", "drives", type_="check")
    op.create_check_constraint("reason", "drives", "reason IN ('no_road_nearby', 'no_route')")
    op.drop_column("regions", "mountainous")
    op.drop_column("places", "hidden")
    op.drop_table("data_changes")
