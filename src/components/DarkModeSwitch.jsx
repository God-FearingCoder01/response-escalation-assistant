export default function DarkModeSwitch({ enabled, onChange }) {
  return <button type="button" role="switch" aria-label="Dark mode" aria-checked={enabled}
    onClick={() => onChange(!enabled)}
    className="flex w-full justify-between items-center text-sm font-semibold px-2 py-3">
    Dark mode
    <span aria-hidden className={`relative flex items-center h-6 w-14 px-1.5 rounded-full text-[11px] font-bold ${enabled ? "bg-[#4cd34c] text-black" : "justify-end bg-slate-600 text-white"}`}>
      {enabled ? "ON" : "OFF"}
      <span className={`absolute h-4 w-4 bg-white rounded-full shadow ${enabled ? "right-1" : "left-1"}`} />
    </span>
  </button>;
}
