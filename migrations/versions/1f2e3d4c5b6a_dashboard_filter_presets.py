"""dashboard_filter_presets

Revision ID: 1f2e3d4c5b6a
Revises: fd4fc850d7ea
Create Date: 2026-05-23 10:00:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

# revision identifiers, used by Alembic.
revision = "1f2e3d4c5b6a"
down_revision = "fd4fc850d7ea"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "dashboard_filter_presets",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("org_id", sa.Integer(), sa.ForeignKey("organizations.id"), nullable=False),
        sa.Column("dashboard_id", sa.Integer(), sa.ForeignKey("dashboards.id"), nullable=False, index=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("options", JSONB(astext_type=sa.Text()), nullable=True, server_default=sa.text("'{}'::jsonb")),
        sa.Column("created_at", sa.DateTime(True), nullable=True),
        sa.Column("updated_at", sa.DateTime(True), nullable=True),
        sa.UniqueConstraint("dashboard_id", "name", name="uq_filter_preset_dashboard_name"),
    )


def downgrade():
    op.drop_table("dashboard_filter_presets")
