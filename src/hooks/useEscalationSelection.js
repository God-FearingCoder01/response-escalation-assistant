import {escalationSource,normalizeChatValue} from "../utils/escalation";
import {useEffect,useRef,useState} from "react";

export function useEscalationSelection(templateId, receive) {
  const callback=useRef(receive);
  const [ready,setReady]=useState(false);
  useEffect(()=>{callback.current=receive;});
  useEffect(()=>{
    const browser=globalThis.chrome;
    const tabs=browser?.tabs;
    if (!templateId || !browser?.runtime?.id || !tabs?.connect) return;
    let generation=0, port;
    const active=async()=> (await tabs.query({active:true,currentWindow:true}).catch(()=>[]))[0];
    async function connect(){
      const id=++generation;
      port?.disconnect();
      setReady(false);
      const tab=await active();
      const source=escalationSource(tab?.url);
      if (generation!==id || tab?.pendingUrl || !source) return;
      port=tabs.connect(tab.id,{frameId:0,name:"rea-escalation"});
      setReady(source);
      port.onDisconnect.addListener(()=>{
        void browser.runtime.lastError;
        if (generation===id) setReady(false);
      });
      port.onMessage.addListener(async message=>{
        const current=await active();
        if (generation===id && current?.id===tab.id && !current.pendingUrl && current.url===message.url && escalationSource(current.url)===source && typeof message.text==="string")
          callback.current(source==="chat" ? {text:normalizeChatValue(message.text)} : message);
      });
    }
    const loaded=(_,change,tab)=>{if(tab.active && (change.status==="complete" || change.url)) connect();};
    connect();
    tabs.onActivated.addListener(connect);
    tabs.onUpdated.addListener(loaded);
    return ()=>{
      generation++;
      port?.disconnect();
      tabs.onActivated.removeListener(connect);
      tabs.onUpdated.removeListener(loaded);
    };
  },[templateId]);
  return templateId && ready;
}
