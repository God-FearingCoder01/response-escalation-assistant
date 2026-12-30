import { useEffect, useRef, useState } from "react";
import { chatHosts } from "../utils/insertReply";

export function useChatSelection(enabled, onSelection) {
  const [ready, setReady] = useState(false);
  const receive = useRef(onSelection);
  const source = useRef(null);
  useEffect(() => { receive.current = onSelection; });
  useEffect(() => {
    const browser = globalThis.chrome;
    if (!enabled || !browser?.runtime?.id || !browser.tabs?.connect) return;
    let closed = false;
    let port;
    const query = () => browser.tabs.query({active:true,currentWindow:true});
    async function connect() {
      const [tab] = await query();
      if (closed || !tab?.id || !tab.url || tab.pendingUrl) return;
      const url = new URL(tab.url);
      if (url.protocol !== "https:" || !chatHosts.has(url.host)) return;
      port = browser.tabs.connect(tab.id, {name:"rea-form-selection",frameId:0});
      port.onDisconnect.addListener(() => {
        // Chrome sets lastError if the open page predates the extension update.
        void browser.runtime.lastError;
        if (!closed) setReady(false);
        closed = true;
      });
      port.onMessage.addListener(async message => {
        if (closed || message.url !== tab.url) return;
        if (message.ready) {
          source.current = {id:tab.id,url:tab.url};
          setReady(true);
          return;
        }
        if (!message.text || typeof message.text !== "string") return;
        const [active] = await query().catch(() => []);
        if (!closed && active?.id === tab.id && active.url === tab.url && !active.pendingUrl)
          receive.current(message.text);
      });
    }
    connect().catch(() => {});
    return () => { closed = true; port?.disconnect(); };
  }, [enabled]);
  return {ready, source};
}
