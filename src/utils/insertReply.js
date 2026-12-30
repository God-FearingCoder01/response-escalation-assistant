export const chatHosts = new Set([
  "dashboard.tawk.to", "www.messenger.com", "messenger.com", "facebook.com",
  "www.facebook.com", "business.facebook.com", "web.telegram.org",
  "mail.google.com", "web.whatsapp.com",
]);

export async function insertReply(text, telegramOnly = false, browser = globalThis.chrome, append = false, source) {
  if (!browser?.runtime?.id || !browser.tabs?.query) return "unsupported";
  try {
    const [tab] = await browser.tabs.query({active:true, currentWindow:true});
    if (source && (tab?.id !== source.id || tab.url !== source.url || tab.pendingUrl)) return "changed";
    if (!tab?.id || !tab.url || tab.pendingUrl) return "unsupported";
    const url = new URL(tab.url);
    if (url.protocol !== "https:" || !chatHosts.has(url.host) ||
        (telegramOnly && url.host !== "web.telegram.org")) return "unsupported";
    const result = await browser.tabs.sendMessage(tab.id, {
      action:"rea_insert_reply", text, url:tab.url, ...(append ? {append:true} : {}),
    }, {frameId:0});
    if (!result?.token) return result;
    return {status:result.status, undo:async()=>{
      const [current]=await browser.tabs.query({active:true,currentWindow:true});
      if (current?.id!==tab.id || current.url!==tab.url || current.pendingUrl) return false;
      return browser.tabs.sendMessage(tab.id,{action:"rea_undo",token:result.token},{frameId:0});
    }};
  } catch {
    return "missing";
  }
}

export const fallbackMessages = {
  draft: "Draft preserved. Message copied for manual pasting.",
  multiple: "Multiple reply boxes open. Message copied.",
  changed: "Conversation changed. Message copied.",
  unconfirmed: "Check the draft before pasting. Message copied.",
  length: "Message exceeds the field limit. Copied to clipboard.",
};
