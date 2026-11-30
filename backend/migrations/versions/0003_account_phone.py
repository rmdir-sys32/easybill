"""Store contact phone on account."""
from alembic import op
import sqlalchemy as sa
revision = "0003_account_phone"
down_revision = "0002_shared_carts"
branch_labels = None
depends_on = None

def upgrade():
    op.add_column("users", sa.Column("phone", sa.String(30), nullable=False, server_default=""))

def downgrade():
    op.drop_column("users", "phone")
