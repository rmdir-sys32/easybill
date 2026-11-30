"""Store a customer's UPI ID on their profile."""

from alembic import op
import sqlalchemy as sa

revision = "0007_customer_upi"
down_revision = "0006_cancel_unpaid_bills"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("upi_id", sa.String(length=320), nullable=False, server_default=""))


def downgrade() -> None:
    op.drop_column("users", "upi_id")
