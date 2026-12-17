"""Support editable profiles and invalidate previous tokens after password changes."""

import sqlalchemy as sa
from alembic import op

revision = "0004_account_profile"
down_revision = "0003_consent_idempotency"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("display_name", sa.String(160), nullable=True))
    op.add_column("users", sa.Column("session_version", sa.Integer(), nullable=False, server_default="0"))


def downgrade() -> None:
    op.drop_column("users", "session_version")
    op.drop_column("users", "display_name")
