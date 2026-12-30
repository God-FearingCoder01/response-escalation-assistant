import { useState } from "react";
import { DEFAULT_AGENTS } from "../services/api";

const colors = ["bg-emerald-400/15", "bg-sky-400/15", "bg-violet-400/15", "bg-rose-400/15"];

export default function WelcomeScreen({activeScreen,currentAgent,agents,handleSelectAgent}) {
  const [query,setQuery]=useState("");
  if (currentAgent && activeScreen !== "welcome") return null;
  const active=(Array.isArray(agents) && agents.length ? agents : DEFAULT_AGENTS)
    .filter(agent=>agent.is_active!==false);
  const matches=active.filter(agent=>[agent.agent_name,agent.agent_initials,agent.agent]
    .some(value=>value?.toLowerCase().includes(query.trim().toLowerCase())));

  return <section className="max-w-2xl mx-auto px-1 pb-6">
    <div className="relative overflow-hidden pt-7 pb-5">
      <svg aria-hidden="true" viewBox="0 0 116 80" className="absolute right-0 top-1 w-[32%] max-w-32 text-[var(--section-arrow)]" fill="none" stroke="currentColor">
        {Array.from({length:14},(_,i)=><path key={i} opacity={0.16+i*.043}
          d={`M 0 ${34+i*2} C 45 ${-12+i*2}, 65 ${110-i*4}, 124 ${10+i*3}`}/>)}
      </svg>
      <h1 className="relative text-3xl font-bold tracking-tight">Welcome</h1>
      <p className="relative text-sm text-[var(--text-muted)] mt-2">Choose your profile to sign in with your PIN.</p>
    </div>
    <div className="flex items-center gap-2.5 rounded-xl border border-[var(--field-border)] bg-[var(--field-bg)] px-3 focus-within:border-[var(--section-arrow)]">
      <svg aria-hidden="true" className="w-5 h-5 shrink-0 text-[var(--text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></svg>
      <input type="search" value={query} aria-label="Search profiles" placeholder="Search by name or initials" autoComplete="off"
        className="bg-transparent text-sm w-full min-w-0 py-3 outline-none"
        onChange={e=>setQuery(e.target.value)}
        onKeyDown={e=>{
          if(e.key==="Escape") setQuery("");
          if(e.key==="Enter" && matches.length===1 && !e.nativeEvent.isComposing) handleSelectAgent(matches[0]);
        }}/>
    </div>
    <h2 className="mt-6 mb-2 flex justify-between items-center text-xs font-semibold text-[var(--text-muted)]">
      <span>Agent profiles</span><span aria-live="polite">{matches.length}</span>
    </h2>
    <div className="rounded-2xl border border-[var(--panel-border)] bg-[var(--panel-bg)] divide-y divide-[var(--panel-border)] overflow-hidden">
      {matches.map(agent=><button type="button" key={agent.id} onClick={()=>handleSelectAgent(agent)}
        className="group flex w-full text-left items-center gap-3 px-3 py-3.5 transition-colors hover:bg-[#4cd34c]/10 focus-visible:outline-offset-[-3px] focus-visible:outline-[var(--section-arrow)]">
        <span className={`shrink-0 grid place-items-center h-11 w-11 rounded-full text-sm font-bold ${agent.is_admin?"bg-amber-400/15":colors[(agent.agent_initials?.charCodeAt(0)||0)%4]}`}>{agent.agent_initials}</span>
        <span className="flex-1 min-w-0">
          <span className="block font-bold text-[15px] break-words">{agent.agent_name}</span>
          <span className="block text-xs mt-0.5 text-[var(--text-muted)]">{agent.is_admin?"System admin":"Support agent"}</span>
        </span>
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5 text-[var(--text-muted)] group-hover:text-[var(--section-arrow)]"><path d="m7 5 5 5-5 5"/></svg>
      </button>)}
      {!matches.length && <div className="p-5 text-center text-sm">No profiles found.
        {query && <button className="ml-2 underline" onClick={()=>setQuery("")}>Clear search</button>}
      </div>}
    </div>
  </section>;
}
