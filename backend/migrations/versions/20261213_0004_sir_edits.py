"""Track concurrent issue versions and freeze durations on resolution."""
from alembic import op
import sqlalchemy as sa

revision = "20261213_0004"
down_revision = "20261213_0003"
branch_labels = depends_on = None


def upgrade():
    db = op.get_bind()
    columns = {c["name"] for c in sa.inspect(db).get_columns("shiftissue")}
    if "version" not in columns:
        op.add_column("shiftissue", sa.Column("version", sa.Integer(), nullable=False, server_default="1"))
    if "resolved_at" not in columns:
        op.add_column("shiftissue", sa.Column("resolved_at", sa.DateTime(), nullable=True))
    # Legacy records only have a last edit timestamp.
    db.execute(sa.text(
        "UPDATE shiftissue SET resolved_at = updated_at WHERE status = 'Resolved' AND resolved_at IS NULL"
    ))


def downgrade():
    op.drop_column("shiftissue", "resolved_at")
    op.drop_column("shiftissue", "version")
