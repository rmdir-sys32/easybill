"""Immutable finalized bill snapshots and merchant-reported payments."""
from alembic import op
import sqlalchemy as sa
revision = "0004_bills_and_payments"
down_revision = "0003_account_phone"
branch_labels = None
depends_on = None

def upgrade():
    op.add_column("shops", sa.Column("upi_id", sa.String(320), nullable=False, server_default=""))
    op.create_table("bills",
        sa.Column("id", sa.String(40), primary_key=True),
        sa.Column("customer_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("shop_id", sa.Integer(), sa.ForeignKey("shops.id"), nullable=False),
        sa.Column("cart_id", sa.Integer(), sa.ForeignKey("shared_carts.id"), nullable=False),
        sa.Column("cart_revision", sa.Integer(), nullable=False),
        sa.Column("snapshot", sa.JSON(), nullable=False),
        sa.Column("payment_method", sa.String(8), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("confirmed_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("shop_id", "cart_id", "cart_revision", name="uq_bill_cart_revision_shop"),
        sa.CheckConstraint("status IN ('unpaid', 'merchant_confirmed')", name="ck_bill_status"),
        sa.CheckConstraint("payment_method IN ('cash', 'upi')", name="ck_bill_payment_method"))
    for field in ("customer_id", "shop_id", "cart_id"):
        op.create_index("ix_bills_" + field, "bills", [field])
    op.create_table("bill_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("bill_id", sa.String(40), sa.ForeignKey("bills.id"), nullable=False),
        sa.Column("actor_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("kind", sa.String(32), nullable=False),
        sa.Column("details", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False))
    op.create_index("ix_bill_events_bill_id", "bill_events", ["bill_id"])

def downgrade():
    op.drop_table("bill_events")
    op.drop_table("bills")
    op.drop_column("shops", "upi_id")
