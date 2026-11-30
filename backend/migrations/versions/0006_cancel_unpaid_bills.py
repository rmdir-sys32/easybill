"""Allow customers to cancel an unpaid bill when returning to their cart."""
from alembic import op

revision = "0006_cancel_unpaid_bills"
down_revision = "0005_transaction_lifecycle"
branch_labels = None
depends_on = None


def upgrade():
    op.drop_constraint("ck_bill_status", "bills", type_="check")
    op.create_check_constraint("ck_bill_status", "bills", "status IN ('unpaid', 'merchant_confirmed', 'cancelled')")


def downgrade():
    op.drop_constraint("ck_bill_status", "bills", type_="check")
    op.create_check_constraint("ck_bill_status", "bills", "status IN ('unpaid', 'merchant_confirmed')")
