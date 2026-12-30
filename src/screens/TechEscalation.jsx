import {useEscalationSelection} from "../hooks/useEscalationSelection";
import { matchSelection, fieldPaste, readFieldClipboard } from "../utils/escalation";
import { sortTemplatesBySearchRelevance } from "../utils/searchUtils";
import { useState, useRef } from "react";
import { getDateAutoValues, resolveConditionalMappings, formatDateTimeString, sanitizeAccountNumber, toHTMLDateValue, toHTMLTimeValue } from "../services/api";
import { processExtractableFields } from "../services/extractableFieldService";
import Icon from "../components/Icon";

export default function TechEscalation({
  activeScreen, onExtract,
  currentAgent,
  techTemplates,
  setSelectedTechId,
  favoriteIds,
  toggleFavorite,
  activeTemplate,
  placeholders,
  values,
  setValues,
  generatedMsg,
  copyText,
  insertTemplate = copyText,
}) {
  const [query, setQuery] = useState("");
  const [showHiddenFields, setShowHiddenFields] = useState(false);

  const [feedback, setFeedback] = useState(null);
  const pending = useRef(0);

  async function pasteEmptyField(event, ph, type) {
    const input = event.target;
    if (!input.matches("input,textarea") || input.value || input.readOnly || input.disabled) return;
    const request = ++pending.current;
    setFeedback(null);
    let result;
    try {
      result = fieldPaste(await readFieldClipboard(), ph, type);
    } catch {
      result = {error:"Clipboard unavailable. Paste manually or type the value."};
    }
    if (request !== pending.current || !input.isConnected || input.value || document.activeElement !== input) return;
    if (result.error) {
      setFeedback({ph, error:result.error});
      return;
    }
    handleFieldChange(ph, result.value);
  }

  const handleFieldChange = (ph, newText) => {
    let textToSet = newText;
    if (ph === "account_number" || ph.toLowerCase().includes("account_number")) {
      textToSet = sanitizeAccountNumber(newText);
    }

    let parsedCfgMap = {};
    if (activeTemplate?.placeholder_config) {
      try {
        parsedCfgMap = typeof activeTemplate.placeholder_config === "string"
          ? JSON.parse(activeTemplate.placeholder_config)
          : activeTemplate.placeholder_config;
      } catch (e) {}
    }

    const updates = processExtractableFields(ph, textToSet, parsedCfgMap);

    setValues((prev) => ({
      ...prev,
      [ph]: textToSet,
      ...updates,
    }));
  };

  const panel = useRef(null);
  const connected = useEscalationSelection(
    activeScreen==="tech_escalation" && currentAgent && activeTemplate?.id,
    message=>{
      const fields = Array.from(panel.current?.querySelectorAll("[data-escalation-field]") || [],
        node=>({ph:node.dataset.escalationField,type:node.dataset.type,filled:node.dataset.filled==="true"}));
      const match=matchSelection(message,fields);
      if (!match) return;
      const {ph,value}=match;
      if (fields.find(field=>field.ph===ph).filled) {
        setFeedback({ph,error:"Already filled. Clear this field to select a new value."});
        return;
      }
      pending.current++;
      handleFieldChange(ph,value);
      setFeedback({ph,error:"Filled from selection."});
    }
  );

  if (activeScreen !== "tech_escalation" || !currentAgent) return null;

  const term = query.trim().toLowerCase();
  const matches = (techTemplates || []).filter(t => !term ||
    [t.name, t.body].some(value => value?.toLowerCase().includes(term)));
  const starred = matches.filter(t => favoriteIds?.includes(t.id));
  const groups = term ? [["Results", sortTemplatesBySearchRelevance(matches, term)]] : [
    ["Favorites", starred],
    [starred.length ? "Other templates" : "Templates", matches.filter(t => !favoriteIds?.includes(t.id))],
  ];
  return (
    <section ref={panel} className="grid grid-cols-1 lg:grid-cols-12 gap-3 max-w-7xl mx-auto">
      {/* Left Panel: Template & Inputs */}
      <div
        className="lg:col-span-7 min-w-0 rounded-2xl border p-3 shadow-[var(--panel-shadow)] backdrop-blur space-y-3"
        style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}
      >
        <div className="flex items-center justify-between text-xs font-semibold">
          <span>Telegram template</span>
          <button onClick={onExtract} className="text-[var(--section-arrow)] py-1">Smart Extractor</button>
        </div>
        <details className="rounded-xl border border-[var(--field-border)] bg-[var(--field-bg)] text-sm">
          <summary className="cursor-pointer p-3 font-semibold">{activeTemplate?.name || "Choose a template"}</summary>
          <div className="px-2 pb-2">
            <input type="search" aria-label="Search escalations" value={query} onChange={e=>setQuery(e.target.value)}
              placeholder="Search escalations" className="w-full p-2 rounded-lg bg-[var(--app-bg)]" />
            <div className="max-h-60 overflow-auto">
              {groups.map(([label, items]) => {
                if (!items.length) return null;
                return <div key={label}>
                  <h3 className="text-xs font-semibold p-2 text-[var(--section-arrow)]">{label}</h3>
                  {items.map(t =>
                    <button key={t.id} className="w-full p-2 text-left border-t border-[var(--field-border)] hover:bg-[#4cd34c]/10"
                      onClick={e => {
                        const panel = e.currentTarget.closest("details");
                        panel.open = false;
                        panel.querySelector("summary").focus();
                        setFeedback(null);
                        setSelectedTechId(t.id);
                        setQuery("");
                      }}>{t.name}<span className="block truncate text-xs text-[var(--text-muted)]">{t.body}</span></button>)}
                </div>;
              })}
              {!matches.length &&
                <p className="p-2 text-xs">No matching templates</p>}
            </div>
          </div>
        </details>

        <p className="text-xs text-[var(--text-muted)]">{connected==="dashboard" && "Double-click or highlight a value in Dashbord to fill a matching empty field. "}
          {connected==="chat" && "Double-click a value in the chat to fill a matching empty field. For several words, highlight them first, then double-click the selection. "}Click an empty field to paste from your clipboard.</p>
        {/* Dynamic Inputs */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#4cd34c]">
              Details
            </h3>
            {activeTemplate && (
              <button
                type="button"
                onClick={() => toggleFavorite(activeTemplate.id)}
                className="text-xs font-semibold flex items-center gap-1.5 transition hover:scale-105"
                style={{ color: (favoriteIds || []).includes(activeTemplate.id) ? "#facc15" : "var(--neutral-text)" }}
              >
                {(favoriteIds || []).includes(activeTemplate.id) ? (
                  <>
                    <Icon src="/favorites.png" fallback="★" className="h-4 w-4" /> Favorite
                  </>
                ) : (
                  <>
                    <Icon src="/favorites.png" fallback="☆" className="h-4 w-4 opacity-40 grayscale" /> Add to Favorites
                  </>
                )}
              </button>
            )}
          </div>

          {/* Dynamic Parameters */}
          {(() => {
            let parsedCfgMap = {};
            if (activeTemplate?.placeholder_config) {
              try {
                parsedCfgMap = typeof activeTemplate.placeholder_config === "string"
                  ? JSON.parse(activeTemplate.placeholder_config)
                  : activeTemplate.placeholder_config;
              } catch (e) {}
            }
            const { resolvedValues, mappedTargetKeys, dynamicOptionsMap, silencedTargetKeys } = resolveConditionalMappings(placeholders, parsedCfgMap, values);
            const isAgentPh = (ph) => {
              if (!ph) return false;
              const clean = ph.trim().toLowerCase().replace(/\?$/, "");
              if (["agent_name", "agent_initials", "agent", "agent_fullname", "agent_name_or_initials"].includes(clean)) return true;
              const cfg = parsedCfgMap[ph] || parsedCfgMap[clean];
              if (cfg?.auto_fill_type && ["agent_name", "agent_initials", "agent_fullname", "agent"].includes(cfg.auto_fill_type)) return true;
              return false;
            };
            const combinedPlaceholdersSet = new Set(placeholders || []);
            if (parsedCfgMap && typeof parsedCfgMap === "object") {
              Object.keys(parsedCfgMap).forEach((k) => {
                if (parsedCfgMap[k]?.is_silent || parsedCfgMap[k]?.is_extractable) {
                  combinedPlaceholdersSet.add(k);
                }
              });
            }
            const allPlaceholdersList = Array.from(combinedPlaceholdersSet);
            const visiblePlaceholders = allPlaceholdersList.filter((ph) => {
              if (isAgentPh(ph)) return false;
              const cleanKey = ph.replace(/^:/, "");
              const colonKey = ":" + cleanKey;

              const isSilenced =
                silencedTargetKeys.has(ph) ||
                silencedTargetKeys.has(cleanKey) ||
                silencedTargetKeys.has(colonKey);

              if (isSilenced) return false;

              const isMappedTarget =
                mappedTargetKeys.has(ph) ||
                mappedTargetKeys.has(cleanKey) ||
                mappedTargetKeys.has(colonKey) ||
                ph.startsWith(":");

              if (isMappedTarget) {
                const hasDynamicOpts =
                  (dynamicOptionsMap[ph] && dynamicOptionsMap[ph].length > 0) ||
                  (dynamicOptionsMap[cleanKey] && dynamicOptionsMap[cleanKey].length > 0) ||
                  (dynamicOptionsMap[colonKey] && dynamicOptionsMap[colonKey].length > 0);
                return Boolean(hasDynamicOpts);
              }
              return true;
            });

            const getAutoVal = (ph, customCfg) => {
              const dateAuto = getDateAutoValues();
              const isAgentField = ph === "agent_name" || ph === "agent_initials" || ph === "agent";
              const isDateField = dateAuto[ph] !== undefined || dateAuto[ph.toLowerCase()] !== undefined;
              const isTimeUnitField = /^time_unit/i.test(ph);

              if (customCfg?.auto_fill_type === "date_day") return dateAuto.day;
              if (customCfg?.auto_fill_type === "date_month") return dateAuto.month_number;
              if (customCfg?.auto_fill_type === "date_year") return dateAuto.year;
              if (customCfg?.auto_fill_type === "date_time") return dateAuto.time;
              if (customCfg?.auto_fill_type === "greeting" || customCfg?.auto_fill_type === "time_of_day") return dateAuto.greeting;
              if (customCfg?.auto_fill_type === "Greeting" || customCfg?.auto_fill_type === "greeting_cap") return dateAuto.Greeting;
              if (customCfg?.auto_fill_type === "good_greeting") return dateAuto.good_greeting;
              if (customCfg?.auto_fill_type === "agent_name") return currentAgent?.agent_name ?? "";
              if (customCfg?.auto_fill_type === "agent_fullname" || customCfg?.auto_fill_type === "agent") return (currentAgent?.agent || currentAgent?.agent_name) ?? "";
              if (customCfg?.auto_fill_type === "agent_initials") return currentAgent?.agent_initials ?? "";
              if (customCfg?.auto_fill_type === "custom") return customCfg.custom_default ?? "";
              if (customCfg?.auto_fill_type === "formatted_date") return "";
              if (isAgentField) return ph === "agent_initials" ? currentAgent?.agent_initials : (ph === "agent" ? (currentAgent?.agent || currentAgent?.agent_name) : currentAgent?.agent_name);
              if (isDateField) return dateAuto[ph] ?? dateAuto[ph.toLowerCase()];
              if (isTimeUnitField) return "hour(s)";
              return "";
            };

            const hiddenByConfigCount = visiblePlaceholders.filter((ph) => {
              const cfg = parsedCfgMap[ph] || {};
              const mode = cfg.visibility_mode || "show";
              if (mode === "always_hidden") return true;
              if (mode === "hide_if_autofilled") {
                const autoVal = getAutoVal(ph, cfg);
                const val = (values[ph] !== undefined && values[ph] !== null)
                  ? values[ph]
                  : (resolvedValues[ph] !== undefined && resolvedValues[ph] !== null && String(resolvedValues[ph]).trim() !== ""
                      ? resolvedValues[ph]
                      : autoVal);
                return Boolean(String(val).trim());
              }
              return false;
            }).length;

            return visiblePlaceholders.length > 0 ? (
              <div className="space-y-3">
                {hiddenByConfigCount > 0 && (
                  <div className="flex justify-end pb-1">
                    <button
                      type="button"
                      onClick={() => setShowHiddenFields((prev) => !prev)}
                      className="text-xs font-semibold text-[#4cd34c] bg-[#4cd34c]/10 border border-[#4cd34c]/30 px-3 py-1 rounded-full hover:bg-[#4cd34c]/20 transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{showHiddenFields ? "👁️ Hide Auto-Filled Fields" : `🙈 ${hiddenByConfigCount} Field${hiddenByConfigCount > 1 ? "s" : ""} Hidden by Config`}</span>
                    </button>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {visiblePlaceholders.map((ph) => {
                    const customCfg = parsedCfgMap[ph] || null;
                    const isReasonField = ph.toLowerCase().includes("reason") || ph.toLowerCase().includes("details") || ph.toLowerCase().includes("note") || ph.toLowerCase().includes("description");
                    const isTimeUnitField = /^time_unit/i.test(ph);
                    const isDayField = ph === "day" || ph === "day_number" || ph === "day_num" || ph === "dd";
                    const isMonthNumberField = ph === "month_number" || ph === "month_num" || ph === "month" || ph === "mm";

                    const cleanKey = ph.startsWith(":") ? ph.slice(1) : ph;
                    const colonKey = ph.startsWith(":") ? ph : `:${ph}`;
                    const dynamicOpts = dynamicOptionsMap[ph] || dynamicOptionsMap[cleanKey] || dynamicOptionsMap[colonKey];

                    let controlType = dynamicOpts ? "combobox" : customCfg?.control_type || (
                      ph.endsWith("?") ? "combobox" :
                      isReasonField ? "textarea" :
                      isTimeUnitField ? "time_units_select" :
                      isDayField || isMonthNumberField ? "number" :
                      "text"
                    );

                    const autoVal = getAutoVal(ph, customCfg);
                    const visMode = customCfg?.visibility_mode || "show";
                    const effectiveVal = (values[ph] !== undefined && values[ph] !== null)
                      ? values[ph]
                      : (resolvedValues[ph] !== undefined && resolvedValues[ph] !== null && String(resolvedValues[ph]).trim() !== ""
                          ? resolvedValues[ph]
                          : autoVal);
                    const hasVal = Boolean(String(effectiveVal).trim());

                    if (!showHiddenFields) {
                      if (visMode === "always_hidden") return null;
                      if (visMode === "hide_if_autofilled" && hasVal) return null;
                    }

                    let options = dynamicOpts || (Array.isArray(customCfg?.options) ? customCfg.options : []);
                    if (options.length === 0 && ph.endsWith("?")) {
                      options = ["Elephant", "Rhino", "Lion", "Buffalo", "Leopard"];
                    }

                    return (
                      <div key={activeTemplate.id + ":" + ph}
                        data-escalation-field={["text","textarea","number","datetime","date","time"].includes(controlType) ? ph : undefined}
                        data-type={controlType} data-filled={hasVal}
                        onClick={event => pasteEmptyField(event, ph,
                          isDayField || customCfg?.auto_fill_type === "day_number" ? "day" :
                          isMonthNumberField || customCfg?.auto_fill_type === "month_number" ? "month" :
                          customCfg?.auto_fill_type === "formatted_date" ? "date" : controlType)}
                        onChangeCapture={() => { pending.current++; setFeedback(null); }}
                        className={controlType === "textarea" ? "col-span-full md:col-span-2" : ""}>
                        <div className="mb-1">
                          <span className="text-xs capitalize font-medium flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                            {ph.replace("_", " ")}:
                          </span>
                        </div>

                    {feedback?.ph === ph && <p role="status" className="mb-1 text-xs text-[var(--subsection)]">{feedback.error}</p>}
                    {controlType === "combobox" ? (
                      <select
                        value={effectiveVal || (options[0] || autoVal)}
                        onChange={(e) => setValues((s) => ({ ...s, [ph]: e.target.value }))}
                        className="w-full rounded-xl border p-2.5 text-sm font-medium"
                        style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                      >
                        {options.length > 0 ? (
                          options.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))
                        ) : (
                          <option value={autoVal || "Default"}>{autoVal || "Default"}</option>
                        )}
                      </select>
                    ) : controlType === "number" ? (
                      (isMonthNumberField || isDayField || customCfg?.auto_fill_type === "month_number" || customCfg?.auto_fill_type === "day_number" || ["month_number", "month_num", "month", "mm", "day_number", "day_num", "day", "dd"].includes(ph.toLowerCase())) ? (
                        <div className="flex items-center rounded-xl border overflow-hidden" style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)" }}>
                          <input
                            type="text"
                            maxLength={2}
                            value={
                              effectiveVal
                                ? String(parseInt(effectiveVal, 10) || 1).padStart(2, "0")
                                : ""
                            }
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, "");
                              if (!digits) {
                                setValues((s) => ({ ...s, [ph]: "" }));
                                return;
                              }
                              let n = parseInt(digits, 10);
                              const maxVal = (isMonthNumberField || customCfg?.auto_fill_type === "month_number" || ["month_number", "month_num", "month", "mm"].includes(ph.toLowerCase())) ? 12 : 31;
                              if (n > maxVal) n = maxVal;
                              setValues((s) => ({ ...s, [ph]: String(n).padStart(2, "0") }));
                            }}
                            placeholder="01"
                            className="w-full p-2.5 text-sm font-bold font-mono tracking-wider text-center bg-transparent focus:outline-none"
                            style={{ color: "var(--app-text)" }}
                          />
                          <div className="flex flex-col border-l" style={{ borderColor: "var(--field-border)" }}>
                            <button
                              type="button"
                              onClick={() => {
                                const maxVal = (isMonthNumberField || customCfg?.auto_fill_type === "month_number" || ["month_number", "month_num", "month", "mm"].includes(ph.toLowerCase())) ? 12 : 31;
                                const current = parseInt(effectiveVal || "1", 10) || 1;
                                let next = current + 1;
                                if (next > maxVal) next = 1;
                                setValues((s) => ({ ...s, [ph]: String(next).padStart(2, "0") }));
                              }}
                              className="px-2.5 py-1 text-[10px] font-black hover:bg-[#4cd34c]/20 transition select-none"
                              style={{ color: "var(--app-text)" }}
                            >
                              ▲
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const maxVal = (isMonthNumberField || customCfg?.auto_fill_type === "month_number" || ["month_number", "month_num", "month", "mm"].includes(ph.toLowerCase())) ? 12 : 31;
                                const current = parseInt(effectiveVal || "1", 10) || 1;
                                let next = current - 1;
                                if (next < 1) next = maxVal;
                                setValues((s) => ({ ...s, [ph]: String(next).padStart(2, "0") }));
                              }}
                              className="px-2.5 py-1 text-[10px] font-black hover:bg-[#4cd34c]/20 transition border-t select-none"
                              style={{ borderColor: "var(--field-border)", color: "var(--app-text)" }}
                            >
                              ▼
                            </button>
                          </div>
                        </div>
                      ) : (
                        <input
                          type="number"
                          step="any"
                          value={effectiveVal}
                          onChange={(e) => handleFieldChange(ph, e.target.value)}
                          placeholder={autoVal ? `Auto: ${autoVal}` : `Enter ${ph.replace("_", " ")}`}
                          className="w-full rounded-xl border p-2.5 text-sm font-semibold"
                          style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                        />
                      )
                    ) : controlType === "date" ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="date"
                          value={toHTMLDateValue(effectiveVal)}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw) {
                              const [y, m, d] = raw.split("-");
                              handleFieldChange(ph, `${d}/${m}/${y}`);
                            }
                          }}
                          className="rounded-xl border p-2 text-sm font-medium shrink-0 cursor-pointer"
                          style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                        />
                        <input
                          type="text"
                          value={effectiveVal ? formatDateTimeString(effectiveVal, "date", customCfg?.date_format) : ""}
                          onChange={(e) => handleFieldChange(ph, e.target.value)}
                          placeholder={customCfg?.date_format || "DD/MM/YYYY"}
                          className="w-full rounded-xl border p-2.5 text-sm font-semibold font-mono tracking-wider"
                          style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                        />
                      </div>
                    ) : controlType === "time" ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="time"
                          value={toHTMLTimeValue(effectiveVal)}
                          onChange={(e) => {
                            const clean = (e.target.value || "").replace(/:/g, "");
                            handleFieldChange(ph, clean);
                          }}
                          className="rounded-xl border p-2 text-sm font-medium shrink-0 cursor-pointer"
                          style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                        />
                        <input
                          type="text"
                          maxLength={4}
                          value={(effectiveVal ?? "").toString().replace(/:/g, "")}
                          onChange={(e) => {
                            const clean = e.target.value.replace(/:/g, "").replace(/\D/g, "").slice(0, 4);
                            handleFieldChange(ph, clean);
                          }}
                          placeholder="HHMM (e.g. 0945)"
                          className="w-full rounded-xl border p-2.5 text-sm font-semibold font-mono tracking-wider"
                          style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                        />
                      </div>
                    ) : controlType === "datetime" ? (
                      <input
                        type="datetime-local" step="1"
                        value={effectiveVal}
                        onChange={(e) => handleFieldChange(ph, e.target.value)}
                        className="w-full rounded-xl border p-2.5 text-sm font-medium"
                        style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                      />
                    ) : controlType === "time_units_select" ? (
                      <select
                        value={effectiveVal || "hour(s)"}
                        onChange={(e) => setValues((s) => ({ ...s, [ph]: e.target.value }))}
                        className="w-full rounded-xl border p-2.5 text-sm font-medium"
                        style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                      >
                        <option value="minute(s)">minute(s)</option>
                        <option value="hour(s)">hour(s)</option>
                        <option value="day(s)">day(s)</option>
                        <option value="week(s)">week(s)</option>
                      </select>
                    ) : controlType === "textarea" ? (
                      <textarea
                        rows={3}
                        value={effectiveVal}
                        onChange={(e) => handleFieldChange(ph, e.target.value)}
                        placeholder={autoVal ? `Auto: ${autoVal}` : `Enter ${ph.replace("_", " ")}...`}
                        className="w-full rounded-xl border p-2.5 text-sm resize-y font-sans leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#4cd34c]"
                        style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                      />
                    ) : (
                      <input
                        value={
                          customCfg?.auto_fill_type === "formatted_date"
                            ? formatDateTimeString(effectiveVal, "date", customCfg?.date_format)
                            : effectiveVal
                        }
                        onChange={(e) => handleFieldChange(ph, e.target.value)}
                        placeholder={customCfg?.auto_fill_type === "formatted_date" ? (customCfg?.date_format || "DD/MM/YYYY") : (autoVal ? `Auto: ${autoVal}` : `Enter ${ph.replace("_", " ")}...`)}
                        className="w-full rounded-xl border p-2.5 text-sm font-mono"
                        style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                      />
                    )}
                  </div>
                );
              })}
                </div>
              </div>
          ) : (
            <div className="p-4 text-center rounded-xl border text-xs italic" style={{ borderColor: "var(--field-border)", color: "var(--text-muted)" }}>
              No parameters required for this escalation template.
            </div>
          );
        })()}
        </div>
      </div>

      {/* Right Panel: Output & Instant Copy */}
      <div
        className="lg:col-span-5 min-w-0 rounded-2xl border p-3 shadow-[var(--panel-shadow)] backdrop-blur flex flex-col justify-between min-w-0"
        style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}
      >
        <div className="space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-base font-bold" style={{ color: "var(--app-text)" }}>
            Telegram preview
          </h2>

          </div>
          <p className="text-sm text-[var(--text-muted)]">{globalThis.chrome?.runtime?.id ? "Click to insert into Telegram Web or copy elsewhere." : "Click the preview to copy the message."}</p>
          <button type="button" aria-label="Use Telegram message"
            disabled={!generatedMsg || !activeTemplate}
            onClick={event => insertTemplate(generatedMsg, "Telegram message copied", activeTemplate.id, true, event.shiftKey)}
            className="flex items-start w-full min-h-[10rem] p-4 text-left rounded-2xl font-mono [overflow-wrap:anywhere] border border-[var(--field-border)] bg-[var(--field-bg)] text-sm leading-relaxed whitespace-pre-wrap break-words hover:border-[#4cd34c] focus-visible:outline-[#4cd34c] active:bg-[#4cd34c]/10">
            {generatedMsg || "Choose an escalation template"}
          </button>
          <p className="text-xs italic text-[var(--text-muted)]">
            <Icon src="/bulb.png" fallback="💡" className="inline-block h-4 w-4 mr-1" />
            Tech Escalation messages automatically end with signature{" "}
            <code className="text-[var(--section-arrow)]">#{currentAgent.agent_name}</code>.
          </p>
        </div>

        <div className="space-y-2 mt-4">

          <button
            type="button"
            onClick={() => {pending.current++; setFeedback(null); setValues({});}}
            className="w-full rounded-xl border py-2 text-sm font-medium transition hover:opacity-90"
            style={{ borderColor: "var(--badge-border)", color: "var(--neutral-text)", backgroundColor: "var(--neutral-bg)" }}
          >
            Clear Customer-Specific Details
          </button>
        </div>
      </div>
    </section>
  );
}
