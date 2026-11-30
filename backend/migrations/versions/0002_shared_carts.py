"""Persistent live customer carts."""
from alembic import op
import sqlalchemy as sa
revision = "0002_shared_carts"
down_revision = "0001_initial"
branch_labels = None
depends_on = None

def upgrade():
    op.create_table("shared_carts", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("customer_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False, unique=True), sa.Column("token", sa.String(64), nullable=False, unique=True), sa.Column("data", sa.JSON(), nullable=False), sa.Column("revision", sa.Integer(), nullable=False))
    op.create_index("ix_shared_carts_token", "shared_carts", ["token"], unique=True)

def downgrade():
    op.drop_table("shared_carts")
