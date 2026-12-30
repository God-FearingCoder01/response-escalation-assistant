import EmojiText from "./EmojiText";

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
        {toast.icon ? (
          <img
            src={toast.icon}
            alt=""
            className="h-5 w-5 shrink-0 object-contain"
            onError={(event) => {
              event.currentTarget.style.display = "none"; // missing image: show nothing, not a broken icon
            }}
          />
        ) : (
          <span className="flex h-3 w-3 rounded-full bg-[#4cd34c] animate-ping" />
        )}
        <span className="text-sm font-semibold">
          <EmojiText text={toast.message} />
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
            ✕
          </button>
        )}
      </div>
    </div>
  );
}
