import { useChatSelection } from "../hooks/useChatSelection";
import { fieldPaste, normalizeChatValue, escalationSource } from "../utils/escalation";
import { useEffect, useMemo, useState, useRef } from "react";
import { getDateAutoValues, resolveConditionalMappings, formatDateTimeString, sanitizeAccountNumber, toHTMLDateValue, toHTMLTimeValue } from "../services/api";
import { processExtractableFields } from "../services/extractableFieldService";
import Icon from "./Icon";

// A Custom Default Value made of one single space means "this parameter may be left empty".
export function isSkippableConfig(cfg) {
  return Boolean(cfg) && cfg.auto_fill_type === "custom" && cfg.custom_default === " ";
}

export function parseTemplateConfig(template) {
  if (!template?.placeholder_config) return {};
  try {
    const parsed = typeof template.placeholder_config === "string"
      ? JSON.parse(template.placeholder_config)
      : template.placeholder_config;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (e) {
    return {};
  }
}

// Works out how each response parameter of a template behaves in the agent mini-form.
//   fields -> every parameter the form may ever show, with its current value
//   Always Hidden (Silent value) parameters are dropped here, so they can never appear.
export function computeParameterModel({ template, placeholderList, values, currentAgent }) {
  const parsedCfgMap = parseTemplateConfig(template);
  const valuesSafe = values || {};
  const { resolvedValues, mappedTargetKeys, dynamicOptionsMap, silencedTargetKeys } = resolveConditionalMappings(placeholderList, parsedCfgMap, valuesSafe);
  const isAgentPh = (ph) => {
    if (!ph) return false;
    const clean = ph.trim().toLowerCase().replace(/\?$/, "");
    if (["agent_name", "agent_initials", "agent", "agent_fullname", "agent_name_or_initials"].includes(clean)) return true;
    const cfg = parsedCfgMap[ph] || parsedCfgMap[clean];
    if (cfg?.auto_fill_type && ["agent_name", "agent_initials", "agent_fullname", "agent"].includes(cfg.auto_fill_type)) return true;
    return false;
  };
  const combinedPlaceholdersSet = new Set(placeholderList || []);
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

  const fields = visiblePlaceholders
    .filter((ph) => (parsedCfgMap[ph]?.visibility_mode || "show") !== "always_hidden")
    .map((ph) => {
      const customCfg = parsedCfgMap[ph] || null;
      const autoVal = getAutoVal(ph, customCfg);
      const visMode = customCfg?.visibility_mode || "show";
      const effectiveVal = (valuesSafe[ph] !== undefined && valuesSafe[ph] !== null)
        ? valuesSafe[ph]
        : (resolvedValues[ph] !== undefined && resolvedValues[ph] !== null && String(resolvedValues[ph]).trim() !== ""
            ? resolvedValues[ph]
            : autoVal);
      const hasVal = Boolean(String(effectiveVal ?? "").trim());
      return { ph, customCfg, autoVal, visMode, effectiveVal, hasVal };
    });

  // Always Visible fields, plus Hide-if-Auto-Filled fields that have nothing filled in yet
  const shownFields = fields.filter((f) => f.visMode === "show" || (f.visMode === "hide_if_autofilled" && !f.hasVal));
  // Hide-if-Auto-Filled fields that are already filled: only the "Hidden by Config" button reveals them
  const hiddenFields = fields.filter((f) => f.visMode === "hide_if_autofilled" && f.hasVal);

  return { parsedCfgMap, resolvedValues, dynamicOptionsMap, fields, shownFields, hiddenFields };
}

export default function ParameterMiniForm({
  template,
  placeholderList,
  values,
  setValues,
  currentAgent,
  generateMessage,
  copyText,
  copyToast = "Customer reply copied to clipboard! 📋",
  initialShowHidden = false,
  onClose,
}) {
  const [showHiddenFields, setShowHiddenFields] = useState(initialShowHidden);

  const model = computeParameterModel({ template, placeholderList, values, currentAgent });
  const { parsedCfgMap, dynamicOptionsMap, fields } = model;

  // Which fields the form shows is decided once, when it opens, so a field does not vanish
  // from under the agent's cursor the moment its first character makes it "auto-filled".
  const [shownKeys] = useState(() => new Set(model.shownFields.map((f) => f.ph)));
  const autoStarted = useRef(false);
  const [nothingToAsk, setNothingToAsk] = useState(() => model.shownFields.length === 0 && !initialShowHidden);
  const shownFields = fields.filter((f) => shownKeys.has(f.ph));
  const hiddenFields = fields.filter((f) => !shownKeys.has(f.ph) && f.visMode === "hide_if_autofilled");
  const hiddenByConfigCount = hiddenFields.length;

  // Nothing for the agent to fill in (and the agent did not ask to see hidden fields): copy and close.
  useEffect(() => {
    if (!nothingToAsk || autoStarted.current) return;
    autoStarted.current = true;
    const msg = generateMessage ? generateMessage(values || {}, template) : (template?.body || "");
    Promise.resolve(copyText?.(msg, copyToast, template?.id)).then(ok => {
      if (ok) onClose?.();
      else setNothingToAsk(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);



  const handleFieldChange = (ph, newText) => {
    let textToSet = newText;
    if (ph === "account_number" || ph.toLowerCase().includes("account_number")) {
      textToSet = sanitizeAccountNumber(newText);
    }
    const updates = processExtractableFields(ph, textToSet, parsedCfgMap);
    setValues((prev) => ({ ...prev, [ph]: textToSet, ...updates }));
  };

  const displayedFields = showHiddenFields ? fields : shownFields;

  // Work out the control type of each displayed field (same rules as before the mini-form existed)
  const controlTypeOf = (ph, customCfg) => {
    const isReasonField = ph.toLowerCase().includes("reason") || ph.toLowerCase().includes("details") || ph.toLowerCase().includes("note") || ph.toLowerCase().includes("description");
    const isTimeUnitField = /^time_unit/i.test(ph);
    const isDayField = ph === "day" || ph === "day_number" || ph === "day_num" || ph === "dd";
    const isMonthNumberField = ph === "month_number" || ph === "month_num" || ph === "month" || ph === "mm";
    const cleanKey = ph.startsWith(":") ? ph.slice(1) : ph;
    const colonKey = ph.startsWith(":") ? ph : `:${ph}`;
    const dynamicOpts = dynamicOptionsMap[ph] || dynamicOptionsMap[cleanKey] || dynamicOptionsMap[colonKey];
    const controlType = dynamicOpts ? "combobox" : customCfg?.control_type || (
      ph.endsWith("?") ? "combobox" :
      isReasonField ? "textarea" :
      isTimeUnitField ? "time_units_select" :
      isDayField || isMonthNumberField ? "number" :
      "text"
    );
    return { controlType, dynamicOpts, isDayField, isMonthNumberField };
  };

  const [chosen, setChosen] = useState(null);
  const [selectionError, setSelectionError] = useState("");
  const candidates = displayedFields.filter(f => {
    const {controlType} = controlTypeOf(f.ph, f.customCfg);
    return !f.hasVal && !["combobox","time_units_select"].includes(controlType);
  });
  const target = candidates.find(f => f.ph === chosen) || candidates[0];
  const {ready, source} = useChatSelection(!nothingToAsk && !!template, text => {
    if (!target) return;
    const chat=escalationSource(source.current?.url)==="chat";
    if (chat) text=normalizeChatValue(text);
    const account=chat && /^((263|0)?7\d{8})$/.test(text) &&
      displayedFields.filter(f=>/account_number|phone|mobile/i.test(f.ph));
    if (account?.length && (account.length!==1 || !candidates.includes(account[0]))) return;
    const {ph, customCfg} = account?.[0] || target;
    const {controlType, isDayField, isMonthNumberField} = controlTypeOf(ph, customCfg);
    const result = fieldPaste(text, ph, isDayField ? "day" : isMonthNumberField ? "month" : controlType);
    if (result.error) {
      setSelectionError(result.error);
      return;
    }
    setSelectionError("");
    handleFieldChange(ph, result.value);
    setChosen(null);
  });
  if (nothingToAsk || !template) return null;

  // A field blocks "Copy" only when it is Always Visible, empty, and not allowed to stay empty.
  const missingRequired = displayedFields.filter((f) => {
    const { controlType } = controlTypeOf(f.ph, f.customCfg);
    if (f.visMode !== "show") return false;
    if (isSkippableConfig(f.customCfg)) return false;
    return !(f.hasVal || ["combobox", "time_units_select"].includes(controlType));
  });
  const skippedFields = displayedFields.filter((f) => isSkippableConfig(f.customCfg) && !f.hasVal);

  const previewMsg = generateMessage ? generateMessage(values || {}, template) : (template.body || "");
  const niceName = (ph) => ph.replace(/^:/, "").replace(/_/g, " ");

  const handleConfirm = async () => {
    if (missingRequired.length > 0) return;
    if (await copyText?.(previewMsg, copyToast, template.id, false, false, source.current)) onClose?.();
  };

  const confirmLabel = skippedFields.length ? "Skip optional fields" : "Use reply";

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 backdrop-blur-md"
      style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
      role="dialog"
      aria-modal="true"
      aria-label={`Fill in response parameters for ${template.name}`}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border p-5 shadow-2xl space-y-4"
        style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg-solid, var(--app-bg))", color: "var(--app-text)" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold truncate" title={template.name}>{template.name}</h3>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>{ready && target ? (escalationSource(source.current?.url)==="chat" ? "Double-click a value in chat. For a phrase, highlight it first, then double-click it." : "Double-click a word or highlight text in the chat to fill the marked field.") : "Review the details before using this reply."}</p>
          </div>
          <button
            type="button"
            onClick={() => onClose?.()}
            className="shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold hover:opacity-80"
            style={{ borderColor: "var(--badge-border)", color: "var(--neutral-text)" }}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {hiddenByConfigCount > 0 && (
          <button
            type="button"
            onClick={() => setShowHiddenFields((prev) => !prev)}
            className="text-xs font-semibold text-[#4cd34c] bg-[#4cd34c]/10 border border-[#4cd34c]/30 px-3 py-1 rounded-full hover:bg-[#4cd34c]/20 transition flex items-center gap-1.5 cursor-pointer"
          >
            <span>{showHiddenFields ? "👁️ Hide Auto-Filled Fields" : `🙈 ${hiddenByConfigCount} Field${hiddenByConfigCount > 1 ? "s" : ""} Hidden by Config`}</span>
          </button>
        )}

        <div className="space-y-3">
          {displayedFields.map((f, idx) => {
            const ph = f.ph;
            const customCfg = f.customCfg;
            const autoVal = f.autoVal;
            const { controlType, dynamicOpts, isDayField, isMonthNumberField } = controlTypeOf(ph, customCfg);
            const skippable = isSkippableConfig(customCfg);
            // A lone-space default is not a real value: show the box empty
            const effectiveVal = skippable && !f.hasVal ? "" : f.effectiveVal;
            let options = dynamicOpts || (Array.isArray(customCfg?.options) ? customCfg.options : []);
            if (options.length === 0 && ph.endsWith("?")) {
              options = ["Elephant", "Rhino", "Lion", "Buffalo", "Leopard"];
            }
            return (
          <div key={ph} onFocusCapture={() => { setChosen(ph); setSelectionError(""); }}
            onChangeCapture={() => setSelectionError("")}
            className={ready && target?.ph === ph ? "rounded-xl ring-1 ring-[#4cd34c] ring-offset-2 ring-offset-[var(--app-bg)]" : ""}>
            <div className="mb-1">
              <span className="text-xs capitalize font-medium flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                {ph.replace("_", " ")}:
                  {ready && target?.ph === ph && <span className="text-[10px] normal-case text-[var(--section-arrow)]">From chat</span>}
                  {skippable && <span className="text-[10px] font-normal opacity-70">(optional)</span>}
              </span>
            </div>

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
                min={1}
                max={999999}
                value={effectiveVal}
                onChange={(e) => handleFieldChange(ph, e.target.value)}
                placeholder={`Enter ${ph.replace("_", " ")}`}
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
              type="datetime-local"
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
              <option value="hour(s)">hour(s)</option>
              <option value="minutes">minutes</option>
            </select>
          ) : controlType === "textarea" ? (
            <textarea
              rows={3}
              value={effectiveVal}
              onChange={(e) => handleFieldChange(ph, e.target.value)}
              placeholder={`Enter ${ph.replace("_", " ")}...`}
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
              placeholder={customCfg?.auto_fill_type === "formatted_date" ? (customCfg?.date_format || "DD/MM/YYYY") : `Enter ${ph.replace("_", " ")}`}
              className="w-full rounded-xl border p-2.5 text-sm placeholder:text-[var(--field-placeholder)] font-mono"
              style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
            />
          )}
        </div>
            );
          })}
        </div>

        <div>
          <label className="text-[10px] uppercase font-bold block mb-1" style={{ color: "var(--text-muted)" }}>Preview</label>
          <div
            className="select-none rounded-xl border p-3 text-sm whitespace-pre-wrap break-words max-h-40 overflow-y-auto"
            style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)" }}
          >
            {previewMsg}
          </div>
        </div>

        {selectionError && <p role="status" className="text-xs text-[var(--subsection)]">{selectionError}</p>}
        {missingRequired.length > 0 && (
          <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            Fill in {missingRequired.map((f) => niceName(f.ph)).join(", ")} to continue.
          </p>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onClose?.()}
            className="rounded-xl border px-4 py-2.5 text-sm font-medium hover:opacity-90"
            style={{ borderColor: "var(--badge-border)", color: "var(--neutral-text)", backgroundColor: "var(--neutral-bg)" }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={missingRequired.length > 0}
            className="min-w-0 flex-1 rounded-xl bg-[linear-gradient(135deg,#4cd34c_0%,#0f9b00_100%)] px-4 py-2.5 text-sm font-bold text-[#071007] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            <Icon src="/save.png" fallback="📋" className="h-4 w-4" />
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
