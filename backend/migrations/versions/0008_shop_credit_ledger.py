"""Track pay-later balances and repayments per customer and shop."""
from alembic import op
import sqlalchemy as sa

revision = "0008_shop_credit_ledger"
down_revision = "0007_customer_upi"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("ck_bill_status", "bills", type_="check")
    op.create_check_constraint(
        "ck_bill_status", "bills",
        "status IN ('unpaid', 'partially_paid', 'merchant_confirmed', 'cancelled')",
    )
    op.drop_constraint("ck_bill_payment_method", "bills", type_="check")
    op.alter_column("bills", "payment_method", type_=sa.String(length=16), existing_type=sa.String(length=8), existing_nullable=False)
    op.create_check_constraint(
        "ck_bill_payment_method", "bills",
        "payment_method IN ('cash', 'upi', 'pay_later')",
    )
    op.create_table(
        "credit_ledger_entries",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("shop_id", sa.Integer(), sa.ForeignKey("shops.id"), nullable=False),
        sa.Column("customer_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("bill_id", sa.String(length=40), sa.ForeignKey("bills.id"), nullable=False),
        sa.Column("actor_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("entry_type", sa.String(length=12), nullable=False),
        sa.Column("amount_paise", sa.Integer(), nullable=False),
        sa.Column("payment_method", sa.String(length=8), nullable=True),
        sa.Column("idempotency_key", sa.String(length=64), nullable=False),
        sa.Column("note", sa.String(length=250), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("entry_type IN ('charge', 'repayment', 'reversal')", name="ck_credit_entry_type"),
        sa.CheckConstraint("amount_paise > 0", name="ck_credit_entry_amount_positive"),
        sa.CheckConstraint("payment_method IS NULL OR payment_method IN ('cash', 'upi')", name="ck_credit_entry_payment_method"),
        sa.UniqueConstraint("idempotency_key", name="uq_credit_entry_idempotency_key"),
    )
    for field in ("shop_id", "customer_id", "bill_id"):
        op.create_index(f"ix_credit_ledger_entries_{field}", "credit_ledger_entries", [field])


def downgrade() -> None:
    op.drop_table("credit_ledger_entries")
    op.drop_constraint("ck_bill_payment_method", "bills", type_="check")
    op.drop_constraint("ck_bill_status", "bills", type_="check")
    op.execute("UPDATE bills SET payment_method='cash' WHERE payment_method='pay_later'")
    op.execute("UPDATE bills SET status='unpaid' WHERE status='partially_paid'")
    op.alter_column("bills", "payment_method", type_=sa.String(length=8), existing_type=sa.String(length=16), existing_nullable=False)
    op.create_check_constraint("ck_bill_payment_method", "bills", "payment_method IN ('cash', 'upi')")
    op.create_check_constraint("ck_bill_status", "bills", "status IN ('unpaid', 'merchant_confirmed', 'cancelled')")
