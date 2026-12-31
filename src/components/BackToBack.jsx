import {soloShifts} from "../utils/shiftCoverage";
import {useEffect, useState} from "react";
import {fetchMasterTimetableApi} from "../services/api";
import Icon from "./Icon";

const day = 86400000;
const iso = ms => new Date(ms).toISOString().slice(0,10);
const label = date => new Date(date).toLocaleDateString("en-GB", {
  weekday:"short", day:"numeric", month:"short", year:"numeric", timeZone:"UTC"
});

function shiftType(value) {
  const hours = String(value).toLowerCase().replace(/to|[–—−]/g,"-").replace(/[.\s]/g,"");
  const parts = hours.match(/^0?(\d{1,2})(?::00)?([ap]m?)?-0?(\d{1,2})(?::00)?([ap]m?)?$/);
  if (!parts) return;
  const [,start,from,end,to] = parts;
  if ((start==="2" && from?.startsWith("p") || start==="14" && !from || start==="2" && !from && to?.startsWith("p"))
      && (end==="10" && !to?.startsWith("a") || end==="22" && !to)) return "night";
  if (start==="7" && !from?.startsWith("p") && (end==="4" && !to?.startsWith("a") || end==="16" && !to)) return "morning";

}

export function backToBack(schedules) {
  const people = new Map();
  for (const row of schedules) {
    const id = row.agent_initials?.trim().toUpperCase() || "";
    if (!people.has(id)) people.set(id, {name: row.agent_name, dates:new Map()});
    const {dates} = people.get(id);
    for (const {date,shift} of row.entries) dates.set(date,shiftType(shift));
  }
  const pairs = [];
  for (const [id,{name,dates}] of people) {
    for (const [date,type] of dates) {
      if (type !== "night" || !Number.isFinite(Date.parse(date))) continue;
      const next = iso(Date.parse(date)+day);
      if (dates.get(next)==="morning") pairs.push({id,name,date,next});
    }
  }
  return pairs.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}

export function BackToBack({schedules,agents=[],personal=false}) {
  const pairs = backToBack(schedules);
  if (!pairs.length) return personal ? null : <p role="status" className="text-sm text-[var(--text-muted)]">
    <Icon name="tick" /> No back-to-back shifts found in this timetable.</p>;
  return <section aria-label="Back-to-back shifts" className="rounded-xl border border-amber-500/60 bg-amber-500/10 p-3 text-sm text-[var(--app-text)]">
    <h4 className="font-bold" role="status"><Icon name="warning" className="h-4 w-4 mr-1" /> Back-to-back shifts · {pairs.length} {pairs.length===1?"pair":"pairs"}</h4>
    <p className="text-xs mt-1">2 pm–10 pm followed by 7 am–4 pm the next day. Only 9 hours between shifts.</p>
    <ul className="mt-2 max-h-56 overflow-auto divide-y divide-amber-500/30">
      {pairs.map(({id,name,date,next})=>{
        const agent = agents.find(a=>a.agent_initials?.toUpperCase()===id);
        return <li key={id+date} className="py-2">
          {!personal && <strong>{agent?.agent_name || name || id}{(agent?.agent_name || name) && (agent?.agent_name || name)!==id ? " ("+id+")":""}</strong>}
          <div className="text-xs leading-5">{label(date)} → {label(next)}</div>
        </li>;
      })}
    </ul>
  </section>;
}

// Read the same published weeks as the master timetable, including spillover days.
export function SavedShiftCheck({record,initials,agents}) {
  const [rows,setRows] = useState(null);
  const [retry,setRetry] = useState(0);
  useEffect(()=>{
    let active=true;
    setRows(null);
    const {year,month}=record;
    const first=Date.UTC(year,month-1,1);
    const requests=[];
    for(let start=first-new Date(first).getUTCDay()*day;start<Date.UTC(year,month,1);start+=7*day){
      requests.push(fetchMasterTimetableApi(initials,year,month,iso(start)));
    }
    Promise.all(requests).then(weeks=>{
      if (!active) return;
      if (weeks.some(w=>!Array.isArray(w?.agents)) || new Set(weeks.map(w=>w.imported_at)).size>1) throw Error();
      setRows(weeks.flatMap(w=>w.agents));
    }).catch(()=>{if(active)setRows(false);});
    return ()=>{active=false;};
  },[record,initials,retry]);
  if(rows===false) return <p role="alert">Could not check shifts. <button className="underline" onClick={()=>setRetry(n=>n+1)}>Retry</button></p>;
  return rows ? <ShiftChecks schedules={rows} agents={agents}/> : <p role="status">Checking saved shifts…</p>;
}

export function ShiftChecks({schedules,agents=[]}) {
  const solo = soloShifts(schedules);
  const names = new Map(agents.map(a=>[a.agent_initials?.toUpperCase(),a.agent_name]));
  return <div className="space-y-3">
    <BackToBack schedules={schedules} agents={agents}/>
    {solo.length ? <section aria-label="Solo shifts" className="rounded-xl border border-orange-500/60 bg-orange-500/10 p-3 text-sm text-[var(--app-text)]">
      <h4 role="status" className="font-bold"><Icon name="warning" /> Solo shifts · {solo.length}</h4>
      <p className="mt-1 text-xs">Only one agent is listed on each shift below. Starts at 7 and 8 am count as one team, as do 2 and 3 pm.</p>
      <ul className="mt-2 max-h-56 overflow-auto divide-y divide-orange-500/30">
        {solo.map(({id,name,date,shift,team})=>{
          const display = names.get(id) || name;
          return <li key={date+":"+team} className="py-2 flex flex-wrap items-center justify-between gap-2">
            <div><strong>{display && display!==id ? display+" ("+id+")" : id}</strong>
              <div className="text-xs">{label(date)}</div>
            </div>
            <span className="rounded-md bg-orange-500/15 px-2 py-1 font-semibold text-xs">{shift}</span>
          </li>;
        })}
      </ul>
    </section> : <p role="status" className="text-sm text-[var(--text-muted)]">
      <Icon name="tick" /> No solo shifts found among recognised shifts.</p>}
  </div>;
}
