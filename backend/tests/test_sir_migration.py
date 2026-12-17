"""Exercise an existing database with duplicate per-company references."""
from importlib import import_module

import pytest
import sqlalchemy as sa
from alembic.migration import MigrationContext
from alembic.operations import Operations


def test_migration_repairs_only_conflicts_and_preserves_high_water_mark(monkeypatch):
    revision = import_module("backend.migrations.versions.20261213_0003_sir_numbers")
    with sa.create_engine("sqlite://").begin() as db:
        monkeypatch.setattr(revision, "op", Operations(MigrationContext.configure(db)))
        db.exec_driver_sql("CREATE TABLE company (id INTEGER PRIMARY KEY)")
        db.exec_driver_sql("INSERT INTO company VALUES (1), (2)")
        db.exec_driver_sql("CREATE TABLE shiftissue (id INTEGER PRIMARY KEY, company_id INTEGER, reference_no TEXT)")
        db.exec_driver_sql("""INSERT INTO shiftissue VALUES
            (1,1,'SIR-1001'), (2,1,'SIR-1001'), (3,1,'SIR-1009'), (4,2,'SIR-1001')""")
        revision.upgrade()
        assert db.exec_driver_sql("SELECT reference_no FROM shiftissue ORDER BY id").scalars().all() == [
            "SIR-1001", "SIR-1010", "SIR-1009", "SIR-1001",
        ]
        assert db.exec_driver_sql("SELECT last_sir_number FROM company ORDER BY id").scalars().all() == [1010, 1001]
        with pytest.raises(sa.exc.IntegrityError):
            db.exec_driver_sql("INSERT INTO shiftissue VALUES (5, 1, 'SIR-1001')")


def test_issue_edit_upgrade_preserves_records_and_backfills_only_resolved(monkeypatch):
    revision = import_module("backend.migrations.versions.20261213_0004_sir_edits")
    with sa.create_engine("sqlite://").begin() as db:
        monkeypatch.setattr(revision, "op", Operations(MigrationContext.configure(db)))
        db.exec_driver_sql("CREATE TABLE shiftissue (status TEXT, updated_at DATETIME)")
        db.exec_driver_sql("""INSERT INTO shiftissue VALUES
            ('Open', '2026-12-10 12:00:00'), ('Resolved', '2026-12-11 12:00:00')""")
        revision.upgrade()
        db.exec_driver_sql("UPDATE shiftissue SET updated_at = '2026-12-12 12:00:00'")
        revision.upgrade()
        assert db.exec_driver_sql("SELECT version, resolved_at FROM shiftissue ORDER BY status").all() == [
            (1, None), (1, "2026-12-11 12:00:00"),
        ]
