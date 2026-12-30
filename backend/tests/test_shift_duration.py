from backend import security
from backend.models import Agent


def test_shift_duration(monkeypatch):
    agent = Agent(agent_initials="QA", agent_name="Test")
    monkeypatch.setattr(security, "AGENT_SESSION_EXPIRE_HOURS", 9)
    start = 1800000000
    monkeypatch.setattr(security.time, "time", lambda: start)
    token = security.generate_agent_token(agent, 1)
    setup = security.generate_agent_token(agent, 1, pin_setup=True)
    monkeypatch.setattr(security.time, "time", lambda: start + 32399)
    assert security.verify_agent_token(token)
    assert not security.verify_agent_token(setup)
    monkeypatch.setattr(security.time, "time", lambda: start + 32400)
    assert security.verify_agent_token(token) is None
