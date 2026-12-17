"""Store a receipt submission fingerprint for safe retries."""

import sqlalchemy as sa
from alembic import op

revision = "0003_consent_idempotency"
down_revision = "0002_site_consent_scan"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("consent_receipts", sa.Column("request_fingerprint", sa.String(64), nullable=True))


def downgrade() -> None:
    op.drop_column("consent_receipts", "request_fingerprint")
