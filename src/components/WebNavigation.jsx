import {useState} from "react";
import DarkModeSwitch from "./DarkModeSwitch";
import {agentLabel} from "./ToolMenu";
import {deadline} from "../utils/shiftSession";
import {AGENT_TOKEN_KEY} from "../services/api";

const groups=[
  ["Customer support",[
    ["quick_access","Customer Replies","M3 4h18v13H9l-6 4z M7 9h10M7 13h6"],
    ["tech_escalation","Tech Escalation","M4 19L19 4M7 4h12v12"],
    ["translator","Translator","M2 5h12M8 2v3M4 9l7 7M12 5Q10 14 3 17M12 21l5-12 5 12M14 17h6"],
    ["ask_rea","Ask REA","M10 3Q10 12 2 13Q10 13 10 22Q11 13 19 13Q10 12 10 3ZM19 2v6M16 5h6"]
  ]],
  ["My shift",[
    ["timetable","My Timetable","M3 5h18v16H3zM3 10h18M7 3v4M17 3v4M7 15h3M14 15h3"],
    ["shift_register","Shift register","M8 5H4v16h16V5h-4M8 3h8v4H8zM8 12h8M8 16h5"],
    ["suggestions","Suggestions","M8 17h8M9 21h6M8 14C-2 0 26 0 16 14"]
  ]],
  ["Library",[
    ["customer_reply","Template library","M3 4h7l2 2h9v14H3zM3 10h18"],
    ["history","Favorites & recents","M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z"],
    ["admin","Administration","M12 2l9 4v6q-1 7-9 10-8-3-9-10V6zM8 12l3 3 5-6"]
  ]]
];
export default function WebNavigation({company,agent,screen,navigate,theme,setTheme,onPin,logout,online}){
  const [open,setOpen]=useState(false);
  const expires=deadline(sessionStorage.getItem(AGENT_TOKEN_KEY));
  return <div className="web-nav">
    <div className="web-brand"><img width="36" height="36" src="/REA.png" alt="REA"/>
      <strong>{company?.name}</strong>
      <button className="web-menu" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?"Close ×":"Menu ☰"}</button>
    </div>
    <div className="web-links" hidden={!open}>
      <nav aria-label="Workspace">{groups.map(([label,items])=><div key={label}>
        <h2>{label}</h2>
        {items.filter(([id])=>id!=="admin"||agent.is_admin).map(([id,title,path])=>
          <button key={id} aria-current={screen===id?"page":undefined} onClick={()=>{setOpen(false);navigate(id);}}>
            <svg aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" viewBox="0 0 24 24"><path d={path}/></svg>{title}
          </button>)}
      </div>)}</nav>
      <div className="web-account">
        <DarkModeSwitch enabled={theme==="night"} onChange={v=>setTheme(v?"night":"day")}/>
        <strong>{agentLabel(agent)}</strong>
        <p>{online?"Connected":"Offline"}{expires>0 && " · Ends "+new Date(expires).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</p>
        <div className="flex justify-between mt-2 text-xs font-semibold">
          <button onClick={()=>{setOpen(false);onPin();}}>Change PIN</button>
          <button onClick={logout}>Sign out</button>
        </div>
      </div>
    </div>
  </div>;
}
