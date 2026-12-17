import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { clearAgentDrafts } from "../hooks/useDraft";
import { useMessageDraft } from "../hooks/useMessageDraft";
import { useShiftRegister } from "../hooks/useShiftRegister";
import { calculateIssueAge, shiftsAffected } from "../utils/shiftDuration";

const agent = { company_id: 7, id: 10, agent_initials: "AB" };
const message = ({ user = agent, screen = "customer_reply", id = 1 }) =>
  useMessageDraft(user, screen, { id });

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
});

it("isolates unfinished parameters and only restores after an explicit choice", () => {
  const hook = renderHook(message, { initialProps: {} });
  act(() => hook.result.current.setValues({ customer: "Example" }));
  expect(hook.result.current.draft.status).toBe("saved");
  for (const props of [{ id: 2 }, { screen: "tech_escalation" },
    { user: { ...agent, company_id: 8 } }, { user: { ...agent, id: 11 } }]) {
    hook.rerender(props);
    expect(hook.result.current.values).toEqual({});
    expect(hook.result.current.draft.status).toBeFalsy();
  }
  hook.unmount();
  const { result } = renderHook(message, { initialProps: {} });
  expect(result.current.draft.status).toBe("pending");
  expect(result.current.values).toEqual({});
  act(() => result.current.draft.resume());
  expect(result.current.values.customer).toBe("Example");
  act(() => result.current.draft.discard());
  expect(sessionStorage.length).toBe(0);
});

it("expires drafts after four hours and removes them on logout", () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(message, { initialProps: {} });
  act(() => result.current.setValues({ text: "first" }));
  rerender({ id: 2 });
  act(() => vi.advanceTimersByTime(14400001));
  rerender({});
  expect(result.current.draft.status).toBeFalsy();
  act(() => result.current.setValues({ text: "second" }));
  clearAgentDrafts(agent);
  expect(sessionStorage.length).toBe(0);
});

it("counts overnight shifts and stops at the resolution boundary", () => {
  const at = (day, hour) => new Date(2026, 4, day, hour).toISOString();
  const shifts = [
    { start_time: "22:00", end_time: "06:00", is_active: true },
    { start_time: "06:00", end_time: "14:00", is_active: true },
    { start_time: "00:00", end_time: "08:00", is_active: false },
  ];
  const issue = { status: "Resolved", created_at: at(1, 23), resolved_at: at(2, 6), updated_at: at(3, 8) };
  expect(shiftsAffected(issue, shifts)).toBe(1);
  expect(calculateIssueAge(issue)).toBe("7h");
  expect(shiftsAffected({ ...issue, status: "Open" }, shifts, Date.parse(at(3, 7)))).toBe(4);
});

it("refreshes visible registers every 25 seconds and stops when leaving", async () => {
  vi.useFakeTimers();
  let version = 0;
  vi.stubGlobal("fetch", vi.fn(async url => new Response(JSON.stringify(
    url.endsWith("/sir/issues") ? [{ id: 1, version: ++version }] : []
  ), { headers: { "Content-Type": "application/json" } })));
  const { result, rerender } = renderHook(activeScreen => useShiftRegister({
    currentAgent: agent, apiStatus: "online", activeScreen,
  }), { initialProps: "shift_register" });
  await act(async () => vi.advanceTimersByTimeAsync(0));
  expect(result.current.issues[0].version).toBe(1);
  await act(async () => vi.advanceTimersByTimeAsync(25000));
  expect(result.current.issues[0].version).toBe(2);
  await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
  expect(result.current.issues[0].version).toBe(3);
  rerender("welcome");
  await act(async () => vi.advanceTimersByTimeAsync(25000));
  expect(version).toBe(3);
});
