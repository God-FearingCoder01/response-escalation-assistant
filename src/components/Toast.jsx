import Icon from "./Icon";
import {EMOJI_ICONS, PATTERN} from "./EmojiText";

export default function Toast({ toast, onClose }) {
  if (!toast?.show) return null;

  return (
    <div className="fixed bottom-6 right-3 max-w-[94vw] z-50">
      <div
        onClick={onClose}
        className="flex items-center gap-3 rounded-2xl border px-5 py-3.5 shadow-2xl backdrop-blur-md cursor-pointer hover:opacity-95 transition"
        style={{
          borderColor: "var(--panel-border-strong)",
          backgroundColor: "var(--panel-bg)",
          color: "var(--app-text)",
        }}
      >
        <Icon src={toast.icon} name={toast.type==="error" ? "error" : toast.type==="warning" ? "warning" :
          toast.type==="success" ? "green_circle" : toast.icon ? undefined : "info"} className="h-5 w-5" />
        <span className="text-sm font-semibold">
          {String(toast.message).split(PATTERN).filter(part=>!EMOJI_ICONS[part]).join("").trim()}
        </span>
        {toast.undo && <button className="font-bold text-sm underline p-2" onClick={e=>{
          e.stopPropagation();
          onClose();
          toast.undo();
        }}>Undo</button>}
        {onClose && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="ml-2 text-xs font-bold opacity-60 hover:opacity-100 transition"
            title="Dismiss notification"
          >
            <Icon name="close" alt="Close" />
          </button>
        )}
      </div>
    </div>
  );
}
