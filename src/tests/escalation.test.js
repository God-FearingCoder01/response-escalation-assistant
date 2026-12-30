import { it, expect, vi } from "vitest";
import { fieldPaste, landingScreen, matchSelection, escalationSource, normalizeChatValue } from "../utils/escalation";

it.each(["263712345678","0712345678","712345678"])("normalizes account %s", input => {
  expect(fieldPaste(input,"account_number")).toEqual({value:"712345678"});
});
it.each([
  ["date_time","27/12/2026 12:56","27/12/2026 12:56"],
  ["date_time","12/26/2026  6:10:42 PM","26/12/2026 18:10:42"],
  ["date_time","12/26/2026 12:10:42 AM","26/12/2026 00:10:42"],
  ["date_time","12/26/2026 12:10:42 PM","26/12/2026 12:10:42"],
  ["amount","1,000,000.75","1000000.75"],
  ["deposit_amount","250.12","250.12"],
])("accepts %s %s",(key,input,value)=>expect(fieldPaste(input,key)).toEqual({value}));
it.each([
  ["account_number","001712345678"],["account_number","071234567"],["amount","12,34"],
  ["amount","1.2.3"],["date_time","31/02/2026 13:00"],["date_time","12/26/2026 13:10:42 PM"],
  ["date_time","27/12/2026 25:56"],["date_time","12/26/2026 6:10:61 AM"],
])("rejects %s %s",(key,input)=>expect(fieldPaste(input,key).error).toBeTruthy());
it.each([
  ["https://usd-win.betfounders.com/", "tech_escalation"],
  ["https://usd-win.betfounders.com/players?active=true","tech_escalation"],
  ["https://usd-win.betfounders.com.other.example/","quick_access"],
  ["http://usd-win.betfounders.com/","quick_access"],
  [undefined,"quick_access"],
])("chooses the landing screen for %s",async (url,expected)=>{
  const query=vi.fn(async()=>[{url}]);
  expect(await landingScreen({runtime:{id:"rea"},tabs:{query}})).toBe(expected);
  expect(query).toHaveBeenCalledWith({active:true,currentWindow:true});
});

const fields=["amount","account_number","date_time"].map(ph=>({ph,type:"text"}));
it.each([
 ["Phone","263712345678","account_number","712345678"],
 ["Amount","1,200.55","amount","1200.55"],
 ["CreationDate","29/12/2026 08:31","date_time","29/12/2026 08:31"],
 ["","0712345678","account_number","712345678"],
 ["","300","amount","300"],
])("routes selected %s %s",(label,text,ph,value)=>{
 expect(matchSelection({label,text},fields)).toEqual({ph,value});
});
it.each([["PaymentID","123"],["CreationDate","29"],["Phone","300"],["","31/02/2026 08:31"],["","123456789012"]])("ignores unrelated or incomplete %s %s",(label,text)=>{
 expect(matchSelection({label,text},fields)).toBeNull();
});

it.each([
  ["https://dashboard.tawk.to/chat","chat"],
  ["https://www.messenger.com/t/1","chat"],
  ["https://business.facebook.com/latest/inbox","chat"],
  ["https://web.telegram.org/k/","chat"],
  ["https://usd-win.betfounders.com/path","dashboard"],
  ["https://www.facebook.com/feed",null],
  ["https://dashboard.tawk.to.example.org/",null],
])("scopes selection to supported pages %s",(url,expected)=>{
  expect(escalationSource(url)).toBe(expected);
});

it.each(["+263 71 234 5678","071-234-5678","712345678"])("recognizes phone %s before amount",raw=>{
  expect(matchSelection({text:normalizeChatValue(raw)},fields)).toEqual({ph:"account_number",value:"712345678"});
});
