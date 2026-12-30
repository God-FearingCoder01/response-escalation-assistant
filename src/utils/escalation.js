import { validParameter } from "./clipboard";

export async function landingScreen(browser = globalThis.chrome) {
  const home = "quick_access";
  if (!browser?.runtime?.id || !browser.tabs?.query) return home;
  try {
    const [tab] = await browser.tabs.query({active: true, currentWindow: true});
    return tab?.url && new URL(tab.url).origin === "https://usd-win.betfounders.com"
      ? "tech_escalation" : home;
  } catch {
    return home;
  }
}

export async function readFieldClipboard() {
  const browser = globalThis.chrome;
  if (browser?.runtime?.id && browser.permissions?.request) {
    const allowed = await browser.permissions.request({permissions:["clipboardRead"]});
    if (!allowed) throw new Error("Clipboard access denied");
  }
  return navigator.clipboard.readText();
}

const pad = value => String(value).padStart(2,"0");

function parseTimestamp(text, native) {
  const parts = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(:\d{2})?\s*(AM|PM)?$/i);
  if (!parts) return null;
  const [,first,second,year,h,min,seconds="",period] = parts;
  const month = pad(period ? first : second);
  const day = pad(period ? second : first);
  if (period && (+h < 1 || +h > 12)) return null;
  const hour = period ? +h % 12 + (period.toUpperCase() === "PM" ? 12 : 0) : +h;
  const time = pad(hour) + ":" + min + seconds;
  const iso = year + "-" + month + "-" + day + "T" + time;
  if (!validParameter(iso, "datetime")) return null;
  return native ? iso : day + "/" + month + "/" + year + " " + time;
}

export function fieldPaste(raw, field, type = "text") {
  const text = raw.trim();
  const key = field.toLowerCase().replace(/[ -]/g, "_");
  if (!text) return {error:"Clipboard is empty. Copy a value or type it here."};
  if (key.includes("account_number")) {
    const match = text.match(/^(?:263|0)?(7\d{8})$/);
    return match ? {value:match[1]} : {error:"Use 2637XXXXXXXX, 07XXXXXXXX or 7XXXXXXXX."};
  }
  if (type === "datetime" || /(^|_)date_?time($|_)/.test(key)) {
    const value = parseTimestamp(text,type === "datetime");
    return value ? {value} : {error:"Use DD/MM/YYYY HH:mm or MM/DD/YYYY h:mm:ss AM/PM."};
  }
  if (type === "time") {
    const value = text.replace(/^(\d\d)(\d\d)$/, "$1:$2");
    return validParameter(value,"time") && value.length === 5 ? {value:value.replace(":","")} : {error:"Use HH:mm."};
  }
  if (type === "date") {
    return validParameter(text,"date") && !/[T\s]/.test(text) ? {value:text} : {error:"Use a valid date such as 27/12/2026."};
  }
  if (type === "day" || type === "month") {
    return /^\d{1,2}$/.test(text) && +text >= 1 && +text <= (type === "month" ? 12 : 31)
      ? {value:pad(text)} : {error:"Copy a valid " + type + " number."};
  }
  if (type === "number" || key.includes("amount")) {
    return validParameter(text,"number") ? {value:text.replaceAll(",","").replace(/^\+/,"")} : {error:"Use a number such as 1250 or 1,250.50."};
  }
  return {value:text};
}

export function matchSelection({text,label=""}, fields) {
  const compact = s=>s.toLowerCase().replace(/[^a-z0-9]/g,"");
  const column=compact(label);
  const keyOf=key=>{
    if (/accountnumber|phone|mobile|msisdn/.test(key)) return "account_number";
    if (/datetime|creationdate|modifydate|timestamp/.test(key)) return "date_time";
    if (key.includes("amount")) return "amount";
    return key;
  };
  const kind=column ? keyOf(column) :
    fieldPaste(text,"account_number").value ? "account_number" :
    fieldPaste(text,"date_time").value ? "date_time" :
    /^\+?[\d,]{1,8}(?:\.\d+)?$/.test(text) ? "amount" : "";
  if (!kind) return null;
  const matches=fields.filter(({ph,type})=>keyOf(compact(ph))===kind ||
    (kind==="date_time" && type==="datetime"));
  const exact=matches.filter(({ph})=>compact(ph)===column);
  const eligible=exact.length ? exact : matches;
  if (eligible.length!==1) return null;
  const {ph,type}=eligible[0];
  const result=fieldPaste(text,["account_number","date_time","amount"].includes(kind) ? kind : ph,type);
  return result.error ? null : {ph,value:result.value};
}

export function escalationSource(url) {
  if (!url?.startsWith("https://")) return null;
  const {hostname,pathname}=new URL(url);
  if (hostname==="usd-win.betfounders.com") return "dashboard";
  if (["dashboard.tawk.to","web.telegram.org","messenger.com","www.messenger.com"].includes(hostname) ||
      (hostname==="business.facebook.com" && pathname.includes("/inbox")) ||
      (["facebook.com","www.facebook.com"].includes(hostname) && pathname.startsWith("/messages/"))) return "chat";
  return null;
}

export function normalizeChatValue(text) {
  const digits=text.replace(/[\s()-]/g,"").replace(/^\+263/,"263");
  return /^(?:263|0)?7\d{8}$/.test(digits) ? digits : text;
}
