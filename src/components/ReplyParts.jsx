import {useEffect, useRef, useState} from "react";

// Split at line boundaries and sentence ends followed by whitespace.
// Keep URLs, addresses, decimal amounts and numbered list markers intact.
function partsOf(body) {
  return body.trim().replace(/\r\n?/g,"\n").split(/(\n+|(?<=[.!?])[^\S\n]+)/)
    .reduce((parts, text, i, chunks)=>{
      if (i%2 || !text.trim()) return parts;
      const gap = chunks[i-1] || "";
      if (gap && !gap.includes("\n") && /^(?:\d+|Mr|Mrs|Ms|Dr)\.$/i.test(parts.at(-1)?.text))
        parts.at(-1).text += gap + text;
      else parts.push({gap, text});
      return parts;
    },[]);
}

export default function ReplyParts({template,onPick}) {
  const [selected,setSelected]=useState([]);
  const [hover,setHover]=useState(false);
  const timer=useRef();
  const cancel=()=>clearTimeout(timer.current);
  useEffect(()=>cancel,[]);
  const parts=partsOf(template.body || "");
  function toggle(i){
    cancel();
    setSelected(old=>old.includes(i) ? old.filter(n=>n!==i) : [...old,i]);
  }
  const body=parts.filter((_,i)=>selected.includes(i)).map(p=>p.gap+p.text).join("").trim();
  return <div className="rounded-xl bg-[var(--field-bg)] mb-2 text-sm">
    <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-[var(--text-muted)]">
      <span>{hover?"Pause over a part to toggle it":"Click parts to select or deselect"}</span>
      <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={hover}
        onChange={e=>{cancel();setHover(e.target.checked);}}/>Hover</label>
    </div>
    <div className="px-3 pb-2 whitespace-pre-wrap leading-6 [overflow-wrap:anywhere]">
      {parts.map(({gap,text},i)=><span key={i}>{gap}<button type="button"
        aria-pressed={selected.includes(i)}
        className="inline text-left whitespace-pre-wrap rounded hover:bg-[#4cd34c]/20 aria-pressed:bg-[#4cd34c]/30 aria-pressed:underline underline-offset-4"
        onPointerEnter={e=>{cancel();if(hover && e.pointerType==="mouse") timer.current=setTimeout(()=>toggle(i),450);}}
        onPointerLeave={cancel} onPointerDown={cancel} onClick={()=>toggle(i)}>{text}</button></span>)}
    </div>
    <div className="sticky bottom-0 flex items-center justify-between px-3 py-2 bg-[var(--field-bg)] rounded-b-xl border-t border-[var(--field-border)]">
      <button disabled={!body} className="text-xs disabled:opacity-50" onClick={()=>setSelected([])}>Clear</button>
      <button disabled={!body} className="rounded-lg px-3 py-2 text-xs font-bold bg-[#4cd34c] text-black disabled:opacity-50"
        onClick={e=>onPick({...template,body},e.shiftKey)}>{globalThis.chrome?.runtime?.id?"Insert":"Copy"} selected ({selected.length})</button>
    </div>
  </div>;
}
