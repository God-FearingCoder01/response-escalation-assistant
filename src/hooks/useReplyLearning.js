import {useEffect, useState} from "react";
import {chatHosts} from "../utils/insertReply";

export function useReplyLearning(agent, active) {
  const key = agent && "rea_learn_" + JSON.stringify([agent.company_id,agent.id,agent.agent_initials]);
  const [,refresh] = useState(0);
  const enabled = !!key && localStorage.getItem(key)==="yes";
  const [offer,setOffer] = useState(null);
  useEffect(()=>{
    setOffer(null);
    const browser = globalThis.chrome;
    if (!enabled || !browser?.tabs?.connect) return;
    const counts = new Map();
    let port, generation=0;
    async function connect(){
      const id=++generation;
      port?.disconnect();
      if (!active) return;
      const [tab]=await browser.tabs.query({active:true,currentWindow:true}).catch(()=>[]);
      if (id!==generation || !tab?.url?.startsWith("https://") || !chatHosts.has(new URL(tab.url).host)) return;
      port=browser.tabs.connect(tab.id,{name:"rea-learning",frameId:0});
      port.onDisconnect.addListener(()=>{void browser.runtime.lastError;});
      port.onMessage.addListener(({phrase})=>{
        if (generation!==id || typeof phrase!=="string") return;
        const normalized=phrase.toLowerCase().replace(/[.!?]+$/,"");
        const count=(counts.get(normalized)||0)+1;
        counts.set(normalized,count);
        if (counts.size>150) counts.delete(counts.keys().next().value);
        if (count===3) setOffer({key,phrase});
      });
    }
    const loaded=(_,change)=>{if(change.status==="complete") connect();};
    connect();
    browser.tabs.onActivated.addListener(connect);
    browser.tabs.onUpdated.addListener(loaded);
    return ()=>{
      generation++;
      port?.disconnect();
      browser.tabs.onActivated.removeListener(connect);
      browser.tabs.onUpdated.removeListener(loaded);
    };
  },[key,enabled,active]);
  return {enabled, phrase:enabled && offer?.key===key ? offer.phrase : null,
    dismiss:()=>setOffer(null),
    toggle:()=>{localStorage.setItem(key,enabled?"no":"yes"); refresh(n=>n+1);}};
}
