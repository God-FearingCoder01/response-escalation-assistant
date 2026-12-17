# REA reliability rollout

The changes after c3ff971 require Alembic revision `20261213_0004`. Run the migration from the repository root with the backend environment activated and the intended database configured. Use a staging copy first.

1. Back up the database. Export a reference mapping before the upgrade with the read-only query below. Compare it with the same query afterwards. Reconcile any external tickets that refer to changed numbers.
2. Pause all issue writes, including old application instances. Run `python -m alembic upgrade head` and verify `python -m alembic current` shows `20261213_0004`. The migration briefly locks writes to company and issue tables on PostgreSQL.
3. Deploy the matching backend and frontend before allowing issue writes. Older servers use row counts and must not keep writing alongside the new counter.
4. Sign in as a company admin, check shifts and targets, save the reporting week and upload the logo, then verify on a second browser. Previous browser-only settings have no company identifier and are not automatically uploaded. Check a PDF export and a second company.
5. In staging, create two issues, delete one, then create another. Confirm the new reference advances. Disconnect during a save and confirm the form stays open. For an uncertain create, check the register before retrying to avoid entering the same issue twice.

```sql
SELECT company_id, id, reference_no FROM shiftissue ORDER BY company_id, id;
```

The lowest existing issue ID keeps each duplicated reference. Later duplicates and blank references receive new numbers above the highest surviving numeric reference in their company. Numbers deleted before this migration cannot be inferred from the remaining rows. After migration the counter advances transactionally and survives deletions.

If an upgrade fails, keep writes paused and review the migration logs. Downgrading the schema does not reverse reference repairs. Use the verified backup for an exact pre-upgrade restore before resuming writes.

## Verify the release

With a read-only connection to the intended database, run `python -m alembic current` and check for revision `20261213_0004`. On the matching server, verify `GET /health` reports `sir_ready: true` as well as database connectivity. The readiness probe checks required columns. To verify reference protection on PostgreSQL, check for a unique index on `(company_id, reference_no)` in the results below.

```sql
SELECT indexdef FROM pg_indexes WHERE schemaname = current_schema() AND tablename = 'shiftissue';
SELECT COUNT(*) FROM shiftissue WHERE version IS NULL OR (status = 'Resolved' AND resolved_at IS NULL);
```

The second query should return zero. Existing resolved issues use their last update as the estimated resolution time. Shift counts use the current active schedule and the browser's local clock.

Open the same issue in two browsers. Save an edit in one and verify the other detects the change on refresh or within 25 seconds while visible. The older editor must retain unsaved changes and block submission. Clients must include the issue version on updates. Reload old tabs after rollout.

Draft recovery uses tab session storage, scoped by agent and company. Reopen the same form within four hours of the last change. Logout and automatic session lock remove the agent's drafts. Browser storage restrictions can disable recovery.

## Local checks

Run `npm ci`, `npm test` and `npm run build`. The backend tests recreate tables. Use a disposable database only. For example, in Linux Bash with the virtual environment active, run:

```bash
DATABASE_URL="sqlite:///$(mktemp -d)/tests.db" python -m pytest backend/tests -q
```
