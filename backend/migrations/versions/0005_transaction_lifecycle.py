"""Freeze finalized cart generations and require an explicit next transaction."""
from alembic import op
import sqlalchemy as sa
revision = "0005_transaction_lifecycle"
down_revision = "0004_bills_and_payments"
branch_labels = None
depends_on = None

def upgrade():
    op.add_column("shared_carts", sa.Column("generation", sa.Integer(), nullable=False, server_default="1"))
    op.add_column("bills", sa.Column("cart_generation", sa.Integer(), nullable=False, server_default="1"))
    connection = op.get_bind()
    # Preserve all historical snapshots, including carts formerly billed at multiple shops/revisions.
    rows = connection.execute(sa.text("SELECT id, cart_id FROM bills ORDER BY cart_id, created_at, id")).all()
    generations = {}
    for bill_id, cart_id in rows:
        generation = generations.get(cart_id, 0) + 1
        generations[cart_id] = generation
        connection.execute(sa.text("UPDATE bills SET cart_generation=:generation WHERE id=:id"), {"generation": generation, "id": bill_id})
    for cart_id, generation in generations.items():
        connection.execute(sa.text("UPDATE shared_carts SET generation=:generation WHERE id=:id"), {"generation": generation, "id": cart_id})
    op.drop_constraint("uq_bill_cart_revision_shop", "bills", type_="unique")
    op.create_unique_constraint("uq_bill_cart_generation", "bills", ["cart_id", "cart_generation"])

def downgrade():
    op.drop_constraint("uq_bill_cart_generation", "bills", type_="unique")
    op.create_unique_constraint("uq_bill_cart_revision_shop", "bills", ["shop_id", "cart_id", "cart_revision"])
    op.drop_column("bills", "cart_generation")
    op.drop_column("shared_carts", "generation")
