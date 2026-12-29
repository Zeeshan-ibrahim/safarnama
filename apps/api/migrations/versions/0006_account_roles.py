"""Roles, sign-up requests and last sign-in for accounts.

Only adds columns, so people who already have an account stay reviewers.

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "reviewers", sa.Column("role", sa.String(20), nullable=False, server_default="reviewer")
    )
    op.add_column(
        "reviewers", sa.Column("pending", sa.Boolean(), nullable=False, server_default=sa.false())
    )
    op.add_column("reviewers", sa.Column("last_sign_in_at", sa.DateTime(timezone=True)))
    op.create_check_constraint("role", "reviewers", "role IN ('user', 'reviewer', 'admin')")


def downgrade() -> None:
    # Without roles everyone with an account could review, so only reviewers may stay active.
    op.execute("UPDATE reviewers SET active = false WHERE pending OR role = 'user'")
    op.drop_constraint("role", "reviewers", type_="check")
    op.drop_column("reviewers", "last_sign_in_at")
    op.drop_column("reviewers", "pending")
    op.drop_column("reviewers", "role")
