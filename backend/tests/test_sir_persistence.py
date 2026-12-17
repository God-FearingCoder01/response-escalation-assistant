import pytest
from fastapi.testclient import TestClient
from sqlmodel import SQLModel, Session
from backend.main import app, engine, sync_default_data_if_needed
from backend.tests.auth_helpers import get_agent_admin_headers, get_superadmin_headers

client = TestClient(app)


@pytest.fixture(autouse=True)
def setup_db():
    SQLModel.metadata.drop_all(engine)
    SQLModel.metadata.create_all(engine)
    with Session(engine) as session:
        sync_default_data_if_needed(session)
    yield


def make_company_headers(slug: str):
    res = client.post(
        "/companies",
        headers=get_superadmin_headers(),
        json={"name": slug.title(), "slug": slug, "is_active": True},
    )
    assert res.status_code == 200
    return get_agent_admin_headers(res.json()["id"])


def test_new_company_gets_real_default_shifts_and_edits_persist():
    """Defaults must be real rows so editing/deleting them is saved, not just shown."""
    headers = make_company_headers("persist-shifts")

    shifts = client.get("/sir/shifts", headers=headers).json()
    assert [s["name"] for s in shifts] == ["Morning Shift", "Afternoon Shift", "Night Shift (Graveyard)"]

    # Editing a default row works and survives a reload.
    res = client.put(f"/sir/shifts/{shifts[0]['id']}", headers=headers, json={"name": "Early Shift"})
    assert res.status_code == 200
    reloaded = client.get("/sir/shifts", headers=headers).json()
    assert len(reloaded) == 3
    assert reloaded[0]["name"] == "Early Shift"

    # Deleting one is permanent: the defaults are not re-seeded while rows remain.
    assert client.delete(f"/sir/shifts/{shifts[1]['id']}", headers=headers).status_code == 200
    reloaded = client.get("/sir/shifts", headers=headers).json()
    assert [s["name"] for s in reloaded] == ["Early Shift", "Night Shift (Graveyard)"]

    # A newly added shift is kept alongside the others.
    created = client.post(
        "/sir/shifts",
        headers=headers,
        json={"name": "Weekend Shift", "start_time": "08:00", "end_time": "16:00"},
    )
    assert created.status_code == 200
    reloaded = client.get("/sir/shifts", headers=headers).json()
    assert [s["name"] for s in reloaded][-1] == "Weekend Shift"
    assert len(reloaded) == 3


def test_new_company_gets_real_default_escalation_targets():
    headers = make_company_headers("persist-targets")

    targets = client.get("/sir/targets", headers=headers).json()
    assert len(targets) == 5
    assert targets[0]["name"] == "Technical Support Team"

    assert client.delete(f"/sir/targets/{targets[0]['id']}", headers=headers).status_code == 200
    reloaded = client.get("/sir/targets", headers=headers).json()
    assert len(reloaded) == 4
    assert all(t["name"] != "Technical Support Team" for t in reloaded)


@pytest.mark.parametrize("resource", ["shifts", "targets"])
def test_clearing_company_configuration_survives_reload_and_seed_sync(resource):
    url = f"/sir/{resource}"
    headers = get_agent_admin_headers(1)
    rows = client.get(url, headers=headers).json()
    assert rows
    for row in rows:
        assert client.delete(f"{url}/{row['id']}", headers=headers).status_code == 200
    assert client.get(url, headers=headers).json() == []
    with Session(engine) as session:
        sync_default_data_if_needed(session)
    assert client.get(url, headers=headers).json() == []


def create_issue(headers):
    result = client.post("/sir/issues", headers=headers, json={
        "title": "Test", "description": "Connection", "time_noticed": "12:00",
        "actions_taken": "Checked", "logged_by_initials": "SA", "logged_by_name": "Admin",
    })
    assert result.status_code == 200, result.text
    return result.json()


def test_numbers_survive_deletion_and_concurrent_submissions():
    from concurrent.futures import ThreadPoolExecutor
    headers = get_agent_admin_headers()
    first = create_issue(headers)
    second = create_issue(headers)
    for row in [first, second]:
        assert client.delete(f"/sir/issues/{row['id']}", headers=headers).status_code == 200
    with ThreadPoolExecutor(max_workers=4) as pool:
        rows = list(pool.map(create_issue, [headers] * 4))
    assert sorted(row["reference_no"] for row in rows) == [f"SIR-{n}" for n in range(1003, 1007)]
    assert create_issue(make_company_headers("other"))["reference_no"] == "SIR-1001"


def test_reporting_settings_require_admin_and_are_company_specific():
    from base64 import b64encode
    headers = get_agent_admin_headers()
    logo = "data:image/png;base64," + b64encode(b"\x89PNG\r\n\x1a\ntest").decode()
    settings = {"reporting_week_start": "Friday", "logo_url": logo}
    url = "/sir/reporting"
    assert client.put(url, headers=get_agent_admin_headers(1, "CW"), json=settings).status_code == 401
    assert client.put(url, headers=headers, json=settings).status_code == 200
    assert client.get(url, headers=headers).json() == settings
    assert client.get(url, headers=make_company_headers("separate")).json() == {
        "reporting_week_start": "Monday", "logo_url": None,
    }
    assert client.put(url, headers=headers, json={**settings, "logo_url": "invalid"}).status_code == 422
    assert client.put(url, headers=headers, json={**settings, "logo_url": None}).json()["logo_url"] is None


def test_issue_edit_clear_and_resolution_lifetime():
    headers = get_agent_admin_headers()
    row = create_issue(headers)
    path = f"/sir/issues/{row['id']}"

    def edit(version, **changes):
        result = client.put(path, headers=headers, json={"version": version, **changes})
        assert result.status_code == 200, result.text
        return result.json()

    assert client.put(path, headers=headers, json={"title": "Old client"}).status_code == 428
    fields = dict(customer_response="Old", additional_notes="Old", next_shift_instructions="Old")
    first = edit(row["version"], **fields, shift_name="Afternoon Shift", carry_forward=True)
    assert first["shift_name"] == "Afternoon Shift"
    resolved = edit(first["version"], **dict.fromkeys(fields), status="Resolved", carry_forward=False)
    assert all(resolved[key] is None for key in fields)
    assert resolved["resolved_at"]
    changed = edit(resolved["version"], title="Corrected title")
    assert changed["resolved_at"] == resolved["resolved_at"]
    assert changed["shift_name"] == first["shift_name"]
    assert edit(changed["version"], status="Ongoing")["resolved_at"] is None


def test_two_agents_cannot_overwrite_each_other():
    from concurrent.futures import ThreadPoolExecutor
    headers = get_agent_admin_headers()
    row = create_issue(headers)
    path = f"/sir/issues/{row['id']}"

    def edit(title):
        return client.put(path, headers=headers, json={"version": row["version"], "title": title})

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(edit, ["First", "Second"]))
    assert sorted(r.status_code for r in results) == [200, 409]
    winner = next(r.json() for r in results if r.status_code == 200)
    assert client.get("/sir/issues", headers=headers).json()[0] == winner
    assert winner["version"] == row["version"] + 1


def test_schema_failure_is_visible_without_disabling_company_lookup(monkeypatch):
    monkeypatch.setattr("backend.routers.health.sir_schema_ready", lambda: False)
    monkeypatch.setattr("backend.routers.sir.sir_schema_ready", lambda: False)
    assert client.get("/health").json()["sir_ready"] is False
    assert client.get("/companies/by-slug/default").status_code == 200
    assert client.get("/sir/issues", headers=get_agent_admin_headers()).status_code == 503
