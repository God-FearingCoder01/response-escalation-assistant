import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { insertReply } from "../utils/insertReply";
import { useUserInteractions } from "../hooks/useUserInteractions";

function browserFor(url) {
  return {
    runtime:{ id:"rea" },
    tabs:{
      query:vi.fn(async () => [{id:42,url}]),
      sendMessage:vi.fn(async () => "inserted"),
    },
  };
}
afterEach(() => {
  vi.unstubAllGlobals();
  delete navigator.clipboard;
});
describe("reply delivery", () => {
  it.each(["https://dashboard.tawk.to/#/chat","https://www.messenger.com/t/123",
    "https://business.facebook.com/latest/inbox","https://mail.google.com/mail/",
    "https://web.telegram.org/k/","https://web.whatsapp.com/"])("targets only the active tab on %s", async url => {
    const browser=browserFor(url);
    expect(await insertReply("Hello",false,browser)).toBe("inserted");
    expect(browser.tabs.query).toHaveBeenCalledWith({active:true,currentWindow:true});
    expect(browser.tabs.sendMessage).toHaveBeenCalledWith(42,{action:"rea_insert_reply",text:"Hello",url},{frameId:0});
  });
  it.each(["https://dashboard.tawk.to.example.com/","https://usd-win.betfounders.com/",
    "http://web.telegram.org/", undefined])("never transfers templates to %s",async url=>{
    const browser=browserFor(url);
    expect(await insertReply("Hello",false,browser)).toBe("unsupported");
    expect(browser.tabs.sendMessage).not.toHaveBeenCalled();
  });
  it("restricts escalation previews to Telegram", async()=>{
    const browser=browserFor("https://mail.google.com/");
    expect(await insertReply("Private",true,browser)).toBe("unsupported");
    expect(browser.tabs.sendMessage).not.toHaveBeenCalled();
  });
  it("validates before sending and falls back to the clipboard for an existing draft",async()=>{
    const browser=browserFor("https://dashboard.tawk.to/");
    vi.stubGlobal("chrome",browser);
    navigator.clipboard={writeText:vi.fn(async()=>{})};
    const {result}=renderHook(()=>useUserInteractions({currentAgent:null,apiStatus:"offline"}));
    await act(async()=>{await result.current.insertTemplate("Hello {name}");});
    expect(browser.tabs.query).not.toHaveBeenCalled();
    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
    browser.tabs.sendMessage.mockResolvedValueOnce("draft");
    await act(async()=>{await result.current.insertTemplate("Hello");});
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("Hello");
    expect(result.current.toast.message).toContain("Draft preserved");
  });
});

it("does not deliver a form to a different conversation", async () => {
  const browser = browserFor("https://dashboard.tawk.to/chat/2");
  expect(await insertReply("Hello Rose", false, browser, false,
    {id:42,url:"https://dashboard.tawk.to/chat/1"})).toBe("changed");
  expect(browser.tabs.sendMessage).not.toHaveBeenCalled();
});

it("only accepts fresh selections from the form's original active tab", async () => {
  const {useChatSelection} = await import("../hooks/useChatSelection");
  const url = "https://dashboard.tawk.to/chat/1";
  const browser = browserFor(url);
  const receive = vi.fn();
  let publish;
  const disconnect = vi.fn();
  browser.tabs.connect = () => ({
    disconnect, onDisconnect:{addListener(){}},
    onMessage:{addListener(fn){publish=fn;}},
  });
  vi.stubGlobal("chrome",browser);
  const {unmount} = renderHook(()=>useChatSelection(true,receive));
  await act(async()=>{});
  await act(async()=>publish({url,ready:true}));
  await act(async()=>publish({url,text:"Rose"}));
  expect(receive).toHaveBeenCalledWith("Rose");
  browser.tabs.query.mockResolvedValue([{id:90,url}]);
  await act(async()=>publish({url,text:"Other"}));
  unmount();
  expect(disconnect).toHaveBeenCalled();
  await publish({url,text:"Closed"});
  expect(receive).toHaveBeenCalledTimes(1);
});
