import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { useShiftRegister } from "../hooks/useShiftRegister";
import { useTemplates } from "../hooks/useTemplates";
import { useUserInteractions } from "../hooks/useUserInteractions";
import { messageError, writeClipboard } from "../utils/clipboard";
import CompanyReportingSettings from "../components/CompanyReportingSettings";

const currentAgent = { company_id: 7, id: 10, agent_initials: "AB" };
const props = () => ({ currentAgent, apiStatus: "online", activeCompanyId: 7, showToast: vi.fn(),
  activeScreen: "customer_reply", favoriteIds: [], recentlyUsed: [], usageCounts: {} });
const response = data => new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  delete navigator.clipboard;
  delete document.execCommand;
});

describe("company data", () => {
  it("waits for login, respects cleared settings and locks edits on lost connectivity", async () => {
    const fetch = vi.fn(async () => response([]));
    vi.stubGlobal("fetch", fetch);
    const initial = props();
    const { result, rerender } = renderHook(useShiftRegister, { initialProps: { ...initial, currentAgent: null } });
    expect(fetch).not.toHaveBeenCalled();
    rerender(initial);
    await waitFor(() => expect(result.current.configReady).toBe(true));
    expect(result.current.shifts).toEqual([]);
    rerender({ ...initial, apiStatus: "offline" });
    expect(await result.current.handleDeleteShift(3)).toBe(false);
    expect(result.current.configReady).toBe(false);
    rerender(initial);
    await waitFor(() => expect(result.current.configReady).toBe(true));
  });

  it("retains a server issue after a rejected update or delete", async () => {
    const issue = { id: 4, title: "Unresolved" };
    vi.stubGlobal("fetch", vi.fn(async (url, options) => options.method
      ? new Response("{}", { status: 403 }) : response(url.endsWith("/issues") ? [issue] : [])));
    const { result } = renderHook(useShiftRegister, { initialProps: props() });
    await waitFor(() => expect(result.current.issues).toEqual([issue]));
    expect(await result.current.handleUpdateIssue(4, { title: "Changed" })).toBe(false);
    expect(await result.current.handleDeleteIssue(4)).toBe(false);
    expect(result.current.issues).toEqual([issue]);
  });

  it("keeps the template draft after failure and accepts an empty server library", async () => {
    const initial = props();
    const fetch = vi.fn(async () => response([]));
    vi.stubGlobal("fetch", fetch);
    const { result } = renderHook(useTemplates, { initialProps: initial });
    await act(async () => { await result.current.refreshTemplates(); });
    expect(result.current.templates).toEqual([]);
    act(() => {
      result.current.setEditTplName("Greeting");
      result.current.setEditTplBody("Hi {name}");
    });
    fetch.mockRejectedValue(new Error("Failed to fetch"));
    await act(async () => { await result.current.handleCreateOrUpdateTemplate(); });
    expect(result.current.editTplBody).toBe("Hi {name}");
    expect(result.current.templates).toEqual([]);
    expect(initial.showToast).toHaveBeenCalledWith(expect.stringContaining("not confirmed"));
  });

  it("shows an unconfirmed company save and preserves the edited day", async () => {
    const sir = { reporting: { reporting_week_start: "Friday" }, saveReporting: vi.fn(async () => false) };
    render(<CompanyReportingSettings sir={sir} />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "Sunday" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Reporting Settings" }));
    await screen.findByRole("alert");
    expect(sir.saveReporting).toHaveBeenCalledWith({ reporting_week_start: "Sunday" });
    expect(screen.getByRole("combobox").value).toBe("Sunday");
  });
});

describe("copying", () => {
  it.each([" ", "Hi {name}", "Game {:game}", "Hi ^AB ^AB", "⚠️ Reusable info unavailable [email]"])(
    "blocks incomplete messages: %s", text => expect(messageError(text)).toBeTruthy()
  );
  it("only records usage after a confirmed write", async () => {
    const writeText = vi.fn().mockRejectedValueOnce(new Error("denied")).mockResolvedValueOnce(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    vi.stubGlobal("fetch", vi.fn(async () => response({})));
    const { result } = renderHook(useUserInteractions, { initialProps: { currentAgent: null } });
    await act(async () => { expect(await result.current.copyText("Hello", "Copied", 5)).toBe(false); });
    expect(result.current.recentlyUsed).toEqual([]);
    await act(async () => { expect(await result.current.copyText("Hello", "Copied", 5)).toBe(true); });
    expect(result.current.recentlyUsed[0].templateId).toBe(5);
  });
  it("rejects failed legacy writes and removes the temporary field", async () => {
    document.execCommand = vi.fn(() => false);
    await expect(writeClipboard("Hello")).rejects.toThrow();
    expect(document.querySelector("textarea")).toBeNull();
  });
});

it("refreshes imported templates instead of displaying the import summary", async () => {
  const row = { id: 2, name: "Greeting", body: "Hello", category_type: "customer_reply" };
  const fetch = vi.fn(async () => response([]));
  vi.stubGlobal("fetch", fetch);
  const { result } = renderHook(useTemplates, { initialProps: props() });
  await act(async () => { await result.current.refreshTemplates(); });
  fetch.mockResolvedValueOnce(response({ imported: 1, skipped: 0, message: "Done" }))
    .mockResolvedValueOnce(response([row]));
  const file = { text: async () => JSON.stringify([row]) };
  await act(async () => { await result.current.handleImportTemplatesFile({ target: { files: [file] } }); });
  expect(result.current.templates).toEqual([row]);
});

it("validates required typed inputs and allows intentional blanks and automatic dates", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => response([])));
  const { result } = renderHook(useTemplates, { initialProps: props() });
  await act(async () => { await result.current.refreshTemplates(); });
  const tpl = { body: "Payment {amount} on {date} {note}", category_type: "customer_reply",
    placeholder_config: { amount: { control_type: "number" }, note: { auto_fill_type: "custom", custom_default: " " } } };
  const renderText = values => result.current.generateMessage(values, tpl);
  expect(messageError(renderText({ amount: "" }))).toContain("amount");
  expect(messageError(renderText({ amount: "abc" }))).toContain("amount");
  expect(messageError(renderText({ amount: "1.50", date: "2025-02-29" }))).toContain("date");
  expect(messageError(renderText({ amount: "1.50" }))).toBe("");
  expect(renderText({ amount: "1.50", date: "2024-02-29" })).toContain("29/02/2024");
});

it("ignores an earlier company's delayed SIR response", async () => {
  let release;
  const delayed = new Promise(resolve => { release = resolve; });
  vi.stubGlobal("fetch", vi.fn(async url => url.endsWith("/shifts") ? delayed : response([])));
  const first = props();
  const { result, rerender } = renderHook(useShiftRegister, { initialProps: first });
  fetch.mockImplementation(async url => response(url.endsWith("/shifts") ? [{ id: 8, name: "Second" }] : []));
  rerender({ ...first, currentAgent: { ...currentAgent, company_id: 8 } });
  await waitFor(() => expect(result.current.configReady).toBe(true));
  await act(async () => { release(response([{ id: 7, name: "First" }])); });
  expect(result.current.shifts[0].name).toBe("Second");
  expect(localStorage.getItem("REA_SIR_SHIFTS_COMP_8")).not.toContain("First");
});

it("lets a Quick Access agent fill an active template parameter", async () => {
  const { default: QuickAccess } = await import("../screens/QuickAccess");
  const setValues = vi.fn();
  const template = { id: 1, name: "Outage", category_type: "tech_escalation", body: "{ticket}" };
  render(<QuickAccess activeScreen="quick_access" currentAgent={currentAgent} quickTab="favorites"
    activeTemplate={template} favoriteTemplates={[template]} templates={[template]}
    placeholders={["ticket"]} setValues={setValues} generatedMsg="{ticket}" />);
  fireEvent.change(screen.getByPlaceholderText("Enter ticket"), { target: { value: "REF-42" } });
  expect(setValues.mock.calls.at(-1)[0]({}).ticket).toBe("REF-42");
});

it("loads the company sign-in screen without fetching protected SIR data", async () => {
  const { default: App } = await import("../App");
  window.history.replaceState(null, "", "/default");
  const fetch = vi.fn(async url => {
    if (url.endsWith("/agents")) return response([{ ...currentAgent, company_id: 1, agent_name: "Test Agent", is_active: true }]);
    if (url.endsWith("/health")) return response({ status: "ok" });
    return response({ id: 1, name: "Default", slug: "default", is_active: true });
  });
  vi.stubGlobal("fetch", fetch);
  try {
    render(<App />);
    await screen.findByText(/Test Agent/);
    expect(fetch.mock.calls.some(([url]) => url.includes("/sir/"))).toBe(false);
  } finally {
    window.history.replaceState(null, "", "/");
  }
});

it("looks up WinBucks directly without requesting the super admin list", async () => {
  const { useCompany } = await import("../hooks/useCompany");
  window.history.replaceState(null, "", "/winbucks");
  const fetch = vi.fn(async () => response({ id: 7, name: "WinBucks", slug: "winbucks", is_active: true }));
  vi.stubGlobal("fetch", fetch);
  try {
    const { result } = renderHook(useCompany);
    await waitFor(() => expect(result.current.activeCompanyId).toBe(7));
    expect(fetch.mock.calls.map(([url]) => new URL(url).pathname)).toEqual(["/companies/by-slug/winbucks"]);
  } finally {
    window.history.replaceState(null, "", "/");
  }
});

it("never substitutes a Default organization when the monitor lookup fails", async () => {
  const { useCompany } = await import("../hooks/useCompany");
  window.history.replaceState(null, "", "/monitor");
  const fetch = vi.fn(async () => new Response("Unavailable", { status: 500 }));
  vi.stubGlobal("fetch", fetch);
  try {
    const { result } = renderHook(useCompany);
    await act(async () => { await result.current.reloadCompanies(); });
    expect(result.current.companyStatus).toBe("error");
    expect(result.current.companies).toEqual([]);
    fetch.mockResolvedValueOnce(response([{ id: 7, name: "WinBucks", slug: "winbucks" }]));
    await act(async () => { await result.current.reloadCompanies(); });
    expect(result.current.activeCompany.name).toBe("WinBucks");
  } finally {
    window.history.replaceState(null, "", "/");
  }
});
