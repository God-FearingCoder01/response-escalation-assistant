import Icon from "./Icon";
import DarkModeSwitch from "./DarkModeSwitch";
import { useEffect, useRef } from "react";

export const toolNames = {
  quick_access: "Customer Replies",
  tech_escalation: "Tech Escalation",
  translator: "Translator",
  timetable: "My Timetable",
};

export function agentLabel(agent) {
  return [agent?.agent_name, agent?.agent_initials && `(${agent.agent_initials})`].filter(Boolean).join(" ");
}

export default function ToolMenu({ learning, themeMode, setThemeMode, agent, screen, onChoose, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  const options = { ...toolNames, more: "More tools & settings", logout: "Sign out" };
  return <dialog ref={dialog} aria-label="Tools" onCancel={onClose}
    onClick={e => { if (e.target === dialog.current) onClose(); }}
    className="m-auto w-80 max-w-[94vw] rounded-2xl border border-[var(--field-border)] bg-[var(--app-bg)] text-[var(--app-text)] backdrop:bg-black/60">
    <div className="p-4">
      <div className="flex items-center justify-between">
        <div className="min-w-0"><h2 className="font-bold text-lg">Tools</h2>
          <p className="text-xs break-words text-[var(--text-muted)]">{agentLabel(agent)}</p></div>
        <button aria-label="Close tools" className="p-2" onClick={onClose}><Icon name="close" alt="Close" /></button>
      </div>
      <nav className="mt-3 divide-y divide-[var(--field-border)]">
        <DarkModeSwitch enabled={themeMode === "night"} onChange={dark => setThemeMode(dark ? "night" : "day")} />
        {learning && <div className="px-2 py-3">
          <button role="switch" aria-checked={learning.enabled} onClick={learning.toggle}
            className="flex items-center justify-between w-full font-semibold text-sm">
            Learn frequent replies<span aria-hidden className="text-[var(--section-arrow)]">{learning.enabled?"ON":"OFF"}</span>
          </button>
          <p className="text-xs mt-1 text-[var(--text-muted)]">Suggest a Sticky Note after you type and send the same common phrase three times. Counts stay in this Customer Replies session.</p>
        </div>}
        {Object.entries(options).map(([id, label]) =>
          <button key={id} aria-current={id === screen ? "page" : undefined} onClick={() => onChoose(id)}
            className="w-full flex justify-between text-left text-sm font-semibold px-2 py-3 hover:bg-[#4cd34c]/10 aria-[current=page]:text-[var(--section-arrow)]">
            {label}<span aria-hidden><Icon name={id === screen ? "tick" : "right"} /></span>
          </button>)}
      </nav>
    </div>
  </dialog>;
}
