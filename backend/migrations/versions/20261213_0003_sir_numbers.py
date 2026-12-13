"""Allocate SIR numbers atomically and repair duplicate references before indexing."""
import logging
import re

import sqlalchemy as sa
from alembic import op

revision = "20261213_0003"
down_revision = "20261116_0002"
branch_labels = depends_on = None
INDEX = "uq_sir_company_reference"


def upgrade():
    db = op.get_bind()
    if db.dialect.name == "postgresql":
        db.execute(sa.text("LOCK TABLE company, shiftissue IN SHARE ROW EXCLUSIVE MODE"))
    if "last_sir_number" not in {c["name"] for c in sa.inspect(db).get_columns("company")}:
        op.add_column("company", sa.Column("last_sir_number", sa.Integer(), nullable=False, server_default="1000"))

    for cid, last in db.execute(sa.text("SELECT id, last_sir_number FROM company")).all():
        rows = db.execute(sa.text(
            "SELECT id, reference_no FROM shiftissue WHERE company_id=:cid ORDER BY id"
        ), {"cid": cid}).all()
        for _, ref in rows:
            if re.fullmatch(r"SIR-[0-9]+", ref or ""):
                last = max(last, int(ref[4:]))
        seen = set()
        for key, ref in rows:
            if not ref or ref in seen:
                last += 1
                ref = f"SIR-{last}"
                db.execute(sa.text("UPDATE shiftissue SET reference_no=:ref WHERE id=:key"),
                           {"ref": ref, "key": key})
                logging.getLogger("alembic.runtime.migration").warning(
                    "Reassigned company %s issue %s to %s", cid, key, ref)
            seen.add(ref)
        db.execute(sa.text("UPDATE company SET last_sir_number=:last WHERE id=:cid"),
                   {"last": last, "cid": cid})
    if INDEX not in {i["name"] for i in sa.inspect(db).get_indexes("shiftissue")}:
        op.create_index(INDEX, "shiftissue", ["company_id", "reference_no"], unique=True)


def downgrade():
    # Preserve repaired references, even when reverting the schema.
    op.drop_index(INDEX, table_name="shiftissue")
    op.drop_column("company", "last_sir_number")
