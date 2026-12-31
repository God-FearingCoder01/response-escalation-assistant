import Icon from "./Icon";
import EmojiText from "./EmojiText";

export default function HeaderStatusBar({
  activeScreen,
  apiStatus,
  loading,
  currentAgent,
  statusMessage,
  error,
  setError,
  companies = [],
  activeCompanyId = 1,
  handleNavigate = () => {},
  checkHealth = () => {},
}) {
  return (
    <>
      {/* TOP HEADER BAR */}
      {activeScreen === "welcome" ? (
        <header className="max-w-2xl mx-auto flex items-center gap-2.5 py-2 px-1">
          <img src="/REA.png" alt="REA" className="w-9 h-9 rounded-xl"/>
          <div className="flex-1 min-w-0 font-bold text-base truncate">
            {companies?.find(c=>String(c.id)===String(activeCompanyId))?.name || companies?.[0]?.name || "Agent portal"}
          </div>
          <button onClick={() => checkHealth()} title="Check connection" className="flex items-center gap-2 text-xs font-medium px-2 py-2 rounded-lg hover:bg-[var(--field-bg)]">
            <span className={`rounded-full w-2 h-2 ${apiStatus==="offline"?"bg-red-500":apiStatus==="online"?"bg-[#4cd34c]":"bg-amber-400"}`}/>
            {apiStatus==="offline"?"Offline · Retry":apiStatus==="online"?"Connected":"Connecting…"}
          </button>
        </header>
      ) : <header
        className="mb-6 flex flex-col gap-4 rounded-3xl border p-4 shadow-[var(--panel-shadow)] backdrop-blur md:flex-row md:items-center md:justify-between min-w-0"
        style={{ borderColor: "var(--header-border)", backgroundColor: "var(--header-bg)" }}
      >
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <img
            src="/REA.png"
            alt="REA Logo"
            className="h-10 w-10 sm:h-12 sm:w-12 shrink-0 object-contain rounded-2xl shadow-md border border-[#4cd34c]/30"
          />
          <div className="min-w-0">
            <div
              className="mb-1 inline-flex rounded-full border px-2.5 py-0.5 text-[10px] sm:text-xs uppercase tracking-[0.15em] sm:tracking-[0.2em] truncate max-w-full"
              style={{
                borderColor: "var(--badge-border)",
                backgroundColor: "var(--badge-bg)",
                color: "var(--badge-text)",
              }}
            >
              RESPONSE & ESCALATION ASSISTANT
            </div>
            <h1 className="text-xl sm:text-2xl font-bold md:text-3xl truncate" style={{ color: "var(--header-text)" }}>
              {activeScreen === "welcome"
                ? "Welcome Portal"
                : activeScreen === "monitor"
                  ? "Organization Monitor"
                  : activeScreen === "tech_escalation"
                    ? "Tech Escalation Builder"
                    : activeScreen === "customer_reply"
                      ? "Customer Reply Center"
                      : activeScreen === "quick_access"
                        ? "Quick Access & Favorites"
                        : activeScreen === "suggestions"
                          ? "Template Suggestions Hub"
                          : activeScreen === "translator"
                            ? "Translator Center"
                            : activeScreen === "ask_rea"
                              ? "Ask REA"
                              : activeScreen === "shift_register"
                              ? "Shift Issue Register (SIR)"
                              : "System Admin Dashboard"}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs sm:text-sm shrink-0" style={{ color: "var(--header-muted)" }}>
          {companies && companies.length > 0 ? (
            <div
              className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs"
              style={{ borderColor: "var(--badge-border)", backgroundColor: "var(--badge-bg)" }}
            >
              <span className="text-[#4cd34c] font-semibold">Org:</span>
              <span className="font-bold truncate max-w-[140px]" style={{ color: "var(--header-text)" }}>
                {companies.find((c) => String(c.id) === String(activeCompanyId))?.name || companies[0]?.name || "Default Organization"}
              </span>
            </div>
          ) : null}

          <button
            onClick={() => checkHealth()}
            title="Click to re-check backend database connection"
            className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-all hover:opacity-80 cursor-pointer"
            style={{ borderColor: "var(--badge-border)", backgroundColor: "var(--badge-bg)" }}
          >
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                loading || apiStatus === "checking"
                  ? "bg-[#f1c84b] animate-pulse"
                  : apiStatus === "offline"
                    ? "bg-[#b83838]"
                    : "bg-[#4cd34c]"
              }`}
            />
            <span className="whitespace-nowrap font-medium" style={{ color: "var(--header-text)" }}>
              {loading
                ? "Connecting..."
                : apiStatus === "offline"
                  ? "Offline Mode (Click to retry)"
                  : "Backend Connected"}
            </span>
          </button>

          {currentAgent ? (
            <div className="flex items-center gap-2">
              <div
                className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs"
                style={{ borderColor: "var(--badge-border)", backgroundColor: "var(--badge-bg)" }}
              >
                <span className="hidden sm:inline">Signed in:</span>
                <strong className="text-[#4cd34c] truncate max-w-[140px]">
                  {currentAgent.agent_name} ({currentAgent.agent_initials})
                </strong>
              </div>
            </div>
          ) : null}
        </div>
      </header>}

      {/* GREY-ISH STATUS BAR (Hides on Welcome Screen) */}
      {statusMessage && apiStatus !== "offline" && activeScreen !== "welcome" ? (
        <div
          className="mb-4 rounded-2xl border px-4 py-2.5 text-sm backdrop-blur"
          style={{
            borderColor: "var(--status-border)",
            backgroundColor: "var(--status-bg)",
            color: "var(--app-text)",
          }}
        >
          {statusMessage}
        </div>
      ) : null}

      {error ? (
        <div
          className="mb-4 flex items-center justify-between rounded-2xl border px-4 py-3 text-sm shadow-md transition-all"
          style={{
            borderColor: "var(--error-border)",
            backgroundColor: "var(--error-bg)",
            color: "var(--error-text)",
          }}
        >
          <div className="flex items-center gap-2">
            <span><EmojiText text="⚠️" /></span>
            <span>{error}</span>
          </div>
          {setError && (
            <button
              onClick={() => setError("")}
              className="ml-4 font-bold opacity-75 hover:opacity-100 transition"
              title="Dismiss error"
            >
              <Icon name="close" alt="Close" />
            </button>
          )}
        </div>
      ) : null}
    </>
  );
}
