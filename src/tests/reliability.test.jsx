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

it.each(["customer_reply", "quick_access"])("defaults to unsigned in %s and resets between agents", activeScreen => {
  const initialProps = { ...props(), apiStatus: "offline", activeScreen };
  const { result, rerender } = renderHook(useTemplates, { initialProps });
  const message = () => result.current.generateMessage({}, { id: 8, body: "Hello" });
  expect(message()).toBe("Hello");
  act(() => result.current.setReplyChannel("signed"));
  expect(message()).toBe("Hello ^AB");
  rerender({ ...initialProps, currentAgent: { ...currentAgent, id: 11 } });
  expect(message()).toBe("Hello");
});

it("separates preview from copying in the simple reply list", async () => {
  const { default: QuickAccess } = await import("../screens/QuickAccess");
  const reply = { id: 1, name: "Greeting", body: "Hi", category_type: "customer_reply" };
  const copyText = vi.fn();
  const onTools = vi.fn();
  render(<QuickAccess simpleReplies activeScreen="quick_access" currentAgent={currentAgent}
    templates={[reply, { ...reply, id: 2, name: "Internal", category_type: "tech_escalation" }]}
    favoriteTemplates={[reply]} setSelectedQuickId={vi.fn()} generateMessage={(_, t) => t.body}
    copyText={copyText} onTools={onTools} />);
  expect(screen.queryByText("Internal")).toBeNull();
  fireEvent.click(screen.getByLabelText("Preview Greeting"));
  expect(copyText).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Greeting"));
  expect(copyText).toHaveBeenCalledWith("Hi", "Reply copied", 1);
  fireEvent.click(screen.getByRole("button", {name:"Tools"}));
  expect(onTools).toHaveBeenCalled();
});

it("ranks title matches before favorites and moves across hidden favorites", async () => {
  const { default: QuickAccess } = await import("../screens/QuickAccess");
  const templates = ["Processing","Late withdrawal","Withdrawal steps","Withdrawal"].map((name,id) =>
    ({name,id:id+1,category_type:"customer_reply",body:"Your withdrawal"}));
  const moveFavorite = vi.fn();
  const createPrivateNote = vi.fn();
  render(<QuickAccess simpleReplies activeScreen="quick_access" currentAgent={currentAgent}
    templates={templates} favoriteTemplates={templates.slice(0,2)} favoriteIds={[1,"priv_4",2]}
    moveFavorite={moveFavorite} privateNotesHook={{createPrivateNote, privateNotes:[{id:"priv_4",name:"Only mine",body:"Private"}]}} />);
  expect(screen.queryByText("Only mine")).toBeNull();
  const search = screen.getByRole("searchbox");
  fireEvent.change(search,{target:{value:" WITHDRAWAL "}});
  expect(screen.getAllByLabelText(/^Preview /).map(b=>b.getAttribute("aria-label"))).toEqual(
    ["Preview Withdrawal","Preview Withdrawal steps","Preview Late withdrawal","Preview Processing"]);
  fireEvent.change(search,{target:{value:""}});
  fireEvent.click(screen.getByText("Reorder"));
  fireEvent.click(screen.getByLabelText("Move Processing down"));
  expect(moveFavorite).toHaveBeenCalledWith(1,2);
  await waitFor(()=>expect(screen.getByText("Done").disabled).toBe(false));
  fireEvent.click(screen.getByText("Done"));
  fireEvent.click(screen.getByText("Sticky Notes"));
  fireEvent.click(screen.getByText("General"));
  expect(screen.getByText("Only mine")).toBeTruthy();
  fireEvent.click(screen.getByText("+ New note"));
  fireEvent.change(screen.getByLabelText("Note title"),{target:{value:"Reminder"}});
  fireEvent.change(screen.getByLabelText("Note text"),{target:{value:"Follow up"}});
  fireEvent.click(screen.getByText("Save note"));
  await screen.findByText("+ New note");
  expect(createPrivateNote).toHaveBeenCalledWith({name:"Reminder",body:"Follow up",category:"General"});
});

it("restores the reply outline after a search and keeps sticky notes one level deep", async () => {
  const {default: ReplyList} = await import("../components/ReplyList");
  const item = {id:3, name:"Download", category:"FAQ", subcategory:"Apps", body:"Install", category_type:"customer_reply"};
  render(<ReplyList templates={[item]} favorites={[]} notes={[{...item, id:"priv_4"}]} />);
  expect(screen.queryByText("Download")).toBeNull();
  fireEvent.click(screen.getByText("FAQ"));
  fireEvent.click(screen.getByText("Apps"));
  expect(screen.getByText("Download")).toBeTruthy();
  fireEvent.click(screen.getByText("FAQ"));
  fireEvent.change(screen.getByRole("searchbox"),{target:{value:"Apps"}});
  expect(screen.getByText("Download")).toBeTruthy();
  fireEvent.change(screen.getByRole("searchbox"),{target:{value:""}});
  expect(screen.queryByText("Apps")).toBeNull();
  fireEvent.click(screen.getByText("FAQ"));
  expect(screen.getByText("Download")).toBeTruthy();
  fireEvent.click(screen.getByText("Sticky Notes"));
  fireEvent.click(screen.getByText("FAQ"));
  expect(screen.queryByText("Apps")).toBeNull();
  expect(screen.getByText("Download")).toBeTruthy();
});

it("identifies the agent on both tabs and labels the handbook after favorites", async () => {
  const {default: ReplyList} = await import("../components/ReplyList");
  const reply = {id:1, category_type:"customer_reply", name:"Hello", body:"Welcome", category:"Introduction"};
  const extract = vi.fn();
  render(<ReplyList agent={{agent_name:"Nkosie",agent_initials:"NM"}} templates={[reply]} favorites={[reply]} onExtract={extract} />);
  expect(screen.getByRole("heading",{name:"Customer Replies"})).toBeTruthy();
  expect(screen.getByRole("button",{name:"Customer Support Book"})).toBeTruthy();
  const label = screen.getByText("WinBucks_Support_Handbook");
  expect(screen.getByText("Favorites").compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(screen.getByText("Smart Extractor"));
  expect(extract).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button",{name:"Nkosie (NM) Sticky Notes"}));
  expect(screen.getByText("My_Sticky_notes")).toBeTruthy();
  expect(screen.queryByText("WinBucks_Support_Handbook")).toBeNull();
});

it("shows the renamed tools without Smart Extractor", async () => {
  const {default: ToolMenu} = await import("../components/ToolMenu");
  const choose = vi.fn();
  const proto = HTMLDialogElement.prototype;
  const original = [proto.showModal, proto.close];
  try {
    proto.showModal = function(){this.open=true;};
    proto.close = function(){this.open=false;};
    const {unmount} = render(<ToolMenu screen="quick_access" agent={currentAgent} onChoose={choose} />);
    expect(screen.queryByText("Smart Extractor")).toBeNull();
    for (const [name,id] of [["Tech Escalation","tech_escalation"],["Translator","translator"],["My Timetable","timetable"]]){
      fireEvent.click(screen.getByRole("button",{name}));
      expect(choose).toHaveBeenLastCalledWith(id);
    }
    unmount();
  } finally {
    [proto.showModal,proto.close] = original;
  }
});

it("inserts Sticky Notes on click and explicitly appends on Shift-click", async () => {
  const {default: QuickAccess} = await import("../screens/QuickAccess");
  const note = {id:"priv_21", name:"Greeting note", category:"Greetings", body:"Welcome!", is_private_note:true};
  const insertTemplate = vi.fn().mockResolvedValue(true);
  const trackPrivateNoteUsage = vi.fn();
  render(<QuickAccess simpleReplies activeScreen="quick_access" currentAgent={currentAgent}
    favoriteTemplates={[note]} privateNotesHook={{privateNotes:[note],trackPrivateNoteUsage}}
    insertTemplate={insertTemplate} generateMessage={(_,t)=>t.body} />);
  fireEvent.click(screen.getByText("Sticky Notes"));
  fireEvent.click(screen.getByText("Greeting note"));
  expect(insertTemplate).toHaveBeenCalledWith("Welcome!", "Note copied", note.id);
  fireEvent.click(screen.getByText("Greeting note"), {shiftKey:true});
  expect(insertTemplate).toHaveBeenLastCalledWith("Welcome!", "Note copied", note.id, false, true);
  await waitFor(()=>expect(trackPrivateNoteUsage).toHaveBeenCalledTimes(2));
});

it("offers General as the only default while retaining custom Sticky Notes folders", async () => {
  const {default: QuickAccess} = await import("../screens/QuickAccess");
  const note = {id:"priv_1",name:"Payment help",body:"Thank you",category:"Refunds & Payments",is_private_note:true};
  render(<QuickAccess simpleReplies activeScreen="quick_access" currentAgent={currentAgent}
    quickTab="favorites" privateNotesHook={{privateNotes:[note],customCategories:["My replies"]}}/>);
  fireEvent.click(screen.getByText("Sticky Notes"));
  fireEvent.click(screen.getByText("General"));
  expect(screen.getByText("Payment help")).toBeTruthy();
  fireEvent.click(screen.getByText("+ New note"));
  expect([...document.querySelectorAll("#sticky-categories option")].map(o=>o.value)).toEqual(["General","My replies"]);
});
