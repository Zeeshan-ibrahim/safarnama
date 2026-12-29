"""A superadmin role, held by at most one account.

Revision ID: 0009
Revises: 0008
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0009"
down_revision: str | None = "0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("role", "reviewers", type_="check")
    op.create_check_constraint(
        "role", "reviewers", "role IN ('user', 'reviewer', 'admin', 'superadmin')"
    )
    op.create_index(
        "uq_reviewers_superadmin",
        "reviewers",
        ["role"],
        unique=True,
        postgresql_where=sa.text("role = 'superadmin'"),
    )


def downgrade() -> None:
    op.drop_index("uq_reviewers_superadmin", table_name="reviewers")
    op.execute("UPDATE reviewers SET role = 'admin' WHERE role = 'superadmin'")
    op.drop_constraint("role", "reviewers", type_="check")
    op.create_check_constraint("role", "reviewers", "role IN ('user', 'reviewer', 'admin')")
