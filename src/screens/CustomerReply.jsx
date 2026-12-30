import { useState, useEffect, useRef } from "react";
import { translateText } from "../services/translationService";
import SentenceSnippetSelector from "../components/SentenceSnippetSelector";
import Icon from "../components/Icon";
import ParameterMiniForm, { computeParameterModel } from "../components/ParameterMiniForm";

export default function CustomerReply({
  activeScreen,
  currentAgent,
  replyChannel,
  setReplyChannel,
  searchQuery,
  setSearchQuery,
  customerCategories,
  selectedCategory,
  setSelectedCategory,
  customerSubcategories,
  selectedSubcategory,
  setSelectedSubcategory,
  filteredCustomerTemplates,
  setSelectedCustId,
  activeTemplate,
  favoriteIds,
  toggleFavorite,
  placeholders,
  values,
  setValues,
  generatedMsg,
  generateMessage,
  copyText,
  insertTemplate = copyText,
  privateNotesHook,
}) {
  const [translatedText, setTranslatedText] = useState("");
  const [translatedLangLabel, setTranslatedLangLabel] = useState("Shona");
  const [isTranslating, setIsTranslating] = useState(false);
  const [viewMode, setViewMode] = useState("english"); // 'english' | 'translated'
  // Mini-form (blurred background) for the response parameters of the clicked template
  const [paramForm, setParamForm] = useState(null); // { templateId, showHidden } | null

  const prevTemplateIdRef = useRef(activeTemplate?.id);

  // Automatically reset view mode to English preview whenever a new template is selected
  useEffect(() => {
    if (activeTemplate?.id !== prevTemplateIdRef.current) {
      prevTemplateIdRef.current = activeTemplate?.id;
      setViewMode("english");
      setTranslatedText("");
    }
  }, [activeTemplate?.id]);

  const handleInlineTranslate = async (targetLang = "sn") => {
    if (!generatedMsg) return;
    setIsTranslating(true);
    try {
      const res = await translateText(generatedMsg, "en", targetLang);
      setTranslatedText(res.translatedText);
      setTranslatedLangLabel(targetLang === "nd" ? "IsiNdebele" : "Shona");
      setViewMode("translated");
    } catch (e) {
      console.error(e);
    } finally {
      setIsTranslating(false);
    }
  };

  const { createPrivateNote, trackPrivateNoteUsage, showToast } = privateNotesHook || {};

  const categoriesList = customerCategories || [];
  const subcategoriesList = customerSubcategories || [];
  const templatesList = filteredCustomerTemplates || [];
  const placeholderList = placeholders || [];
  const favIds = favoriteIds || [];
  const valMap = values || {};

  if (activeScreen !== "customer_reply" || !currentAgent) return null;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-7xl mx-auto">
      {/* Left Panel: Hierarchical Category Browser & Inputs */}
      <div
        className="lg:col-span-7 rounded-3xl border p-6 shadow-[var(--panel-shadow)] backdrop-blur space-y-5"
        style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}
      >
        <div>
          <h2 className="text-xl font-bold mb-1 flex items-center gap-2" style={{ color: "var(--app-text)" }}>
            <img src="/chat.png" alt="Customer Reply" className="h-6 w-6 shrink-0 object-contain" />
            Customer Reply Center
          </h2>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Browse categorized response templates for Signed and Unsigned customer replies.
          </p>
        </div>



        {/* SEARCH & CATEGORY BROWSER */}
        <div className="space-y-3 pt-2 border-t" style={{ borderColor: "var(--field-border)" }}>
          {/* Search Bar */}
          <div className="relative flex items-center">
            <img src="/search.png" alt="Search" className="absolute left-3 h-4 w-4 shrink-0 object-contain pointer-events-none" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer reply templates..."
              className="w-full rounded-xl border p-2.5 text-sm pl-9 placeholder:text-[var(--field-placeholder)]"
              style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
            />
          </div>

          {/* Level 1: Category Pills (Always Alphabetical) */}
          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wider block mb-1.5" style={{ color: "var(--text-muted)" }}>
              Primary Category:
            </label>
            <div className="flex flex-wrap gap-2">
              {(["All", ...categoriesList.filter((c) => c !== "All").sort((a, b) => a.localeCompare(b))]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setSelectedSubcategory("All");
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    selectedCategory === cat
                      ? "bg-[linear-gradient(135deg,#4cd34c_0%,#0f9b00_100%)] text-[#071007] border-[#4cd34c] shadow-sm"
                      : "hover:bg-[var(--neutral-bg)] text-[var(--neutral-text)]"
                  }`}
                  style={{ borderColor: selectedCategory === cat ? "#4cd34c" : "var(--badge-border)" }}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Level 2: Subcategory Chips (Collapsible - Hover to Reveal All Options) */}
          {subcategoriesList.length > 1 ? (
            <div className="group space-y-1 rounded-2xl border p-2.5 transition-all duration-300" style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)" }}>
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase tracking-wider block" style={{ color: "var(--text-muted)" }}>
                  Subcategory ({subcategoriesList.length}):
                </label>
                <span className="text-[10px] text-[#4cd34c] font-semibold transition-opacity duration-200 opacity-70 group-hover:opacity-100 flex items-center gap-1">
                  <span>Hover to reveal options</span>
                  <span className="transition-transform duration-300 group-hover:rotate-180">▾</span>
                </span>
              </div>
              <div className="relative overflow-hidden transition-all duration-300 max-h-[2.8rem] group-hover:max-h-[24rem]">
                <div className="flex flex-wrap gap-1.5 pb-1 pt-0.5">
                  {subcategoriesList.map((subcat) => (
                    <button
                      key={subcat}
                      type="button"
                      onClick={() => setSelectedSubcategory(subcat)}
                      className={`rounded-xl border px-2.5 py-1 text-[11px] transition ${
                        selectedSubcategory === subcat
                          ? "border-[#4cd34c] bg-[#4cd34c]/20 text-[#4cd34c] font-bold"
                          : "hover:bg-[var(--neutral-bg)] text-[var(--text-muted)]"
                      }`}
                      style={{ borderColor: selectedSubcategory === subcat ? "#4cd34c" : "var(--field-border)" }}
                    >
                      {subcat}
                    </button>
                  ))}
                </div>
                {/* Visual fade hint at bottom when collapsed */}
                <div className="absolute bottom-0 left-0 right-0 h-4 bg-gradient-to-t from-[var(--field-bg)] to-transparent pointer-events-none transition-opacity duration-200 group-hover:opacity-0" />
              </div>
            </div>
          ) : null}

          {/* Categorized Template List Cards */}
          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wider block mb-1.5" style={{ color: "var(--text-muted)" }}>
              Select Response Template ({templatesList.length}):
            </label>
            <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
              {templatesList.length === 0 ? (
                <div className="text-xs italic p-3 rounded-xl border" style={{ borderColor: "var(--field-border)", color: "var(--text-muted)" }}>
                  No templates found matching your category filter.
                </div>
              ) : (
                templatesList.map((t) => (
                  <div
                    key={t.id}
                    onClick={() => {
                      setSelectedCustId(t.id);
                      setValues({});
                      setViewMode("english");
                      setTranslatedText("");
                      // Templates with response parameters open the mini-form; it copies the finished message
                      if (t.body && /\{[^}]+\}/.test(t.body)) {
                        setParamForm({ templateId: t.id, showHidden: false });
                        return;
                      }
                      const msgToCopy = generateMessage ? generateMessage({}, t) : (t.body || "");
                      if (msgToCopy && copyText) {
                        insertTemplate(msgToCopy, "Customer reply copied to clipboard! 📋", t.id);
                      }
                    }}
                    className={`p-3 rounded-2xl border cursor-pointer transition flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 ${
                      String(t.id) === String(activeTemplate?.id)
                        ? "border-[#4cd34c] ring-1 ring-[#4cd34c]/30 bg-[#4cd34c]/5"
                        : "hover:border-[#4cd34c]/50"
                    }`}
                    style={{ borderColor: String(t.id) === String(activeTemplate?.id) ? "#4cd34c" : "var(--field-border)", backgroundColor: "var(--field-bg)" }}
                  >
                    <div className="select-none min-w-[10rem] flex-1 pr-2">
                      <div className="font-semibold text-sm truncate" title={t.name}>{t.name}</div>
                      <div className="text-xs truncate mt-0.5" style={{ color: "var(--text-muted)" }}>
                        {t.body}
                      </div>
                    </div>
                    <div className="flex min-w-0 max-w-full items-center gap-2 ml-auto">
                      <span
                        className="min-w-0 max-w-[12rem] truncate text-[10px] rounded-full border px-2 py-0.5"
                        style={{ borderColor: "var(--badge-border)", color: "var(--badge-text)" }}
                        title={t.category ?? "General"}
                      >
                        {t.category ?? "General"}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(t.id);
                        }}
                        className="p-1 text-sm hover:scale-125 transition"
                        title={favIds.includes(t.id) ? "Remove from Favorites" : "Add to Favorites"}
                      >
                        {favIds.includes(t.id) ? (
                          <Icon src="/favorites.png" fallback="⭐" className="h-5 w-5" />
                        ) : (
                          <Icon src="/favorites.png" fallback="☆" className="h-5 w-5 opacity-40 grayscale" />
                        )}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Response parameters now open in a mini-form (blurred background) when a template is clicked */}
          {(() => {
            if (!activeTemplate || placeholderList.length === 0) return null;
            const model = computeParameterModel({ template: activeTemplate, placeholderList, values: valMap, currentAgent });
            if (model.shownFields.length === 0 && model.hiddenFields.length === 0) return null;
            return (
              <div className="pt-3 border-t flex flex-wrap items-center gap-2" style={{ borderColor: "var(--field-border)" }}>
                <h3 className="text-xs font-semibold uppercase tracking-wider mr-auto" style={{ color: "var(--text-muted)" }}>
                  Response Parameters:
                </h3>
                {model.shownFields.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setParamForm({ templateId: activeTemplate.id, showHidden: false })}
                    className="text-xs font-semibold text-[#4cd34c] bg-[#4cd34c]/10 border border-[#4cd34c]/30 px-3 py-1 rounded-full hover:bg-[#4cd34c]/20 transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Icon src="/edit.png" fallback="✏️" className="h-3.5 w-3.5" />
                    <span>Edit parameters</span>
                  </button>
                )}
                {model.hiddenFields.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setParamForm({ templateId: activeTemplate.id, showHidden: true })}
                    className="text-xs font-semibold text-[#4cd34c] bg-[#4cd34c]/10 border border-[#4cd34c]/30 px-3 py-1 rounded-full hover:bg-[#4cd34c]/20 transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{`🙈 ${model.hiddenFields.length} Field${model.hiddenFields.length > 1 ? "s" : ""} Hidden by Config`}</span>
                  </button>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Right Panel: Live Message Preview */}
      <div
        className="lg:col-span-5 rounded-3xl border p-6 shadow-[var(--panel-shadow)] backdrop-blur flex flex-col justify-between min-w-0"
        style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}
      >
        <div className="space-y-4 min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold" style={{ color: "var(--app-text)" }}>
              Customer Reply Preview
            </h2>
            <div className="flex items-center gap-2">
              {translatedText && (
                <div className="flex items-center rounded-xl border p-1 text-xs" style={{ borderColor: "var(--badge-border)" }}>
                  <button
                    type="button"
                    onClick={() => setViewMode("english")}
                    className={`px-2.5 py-1 rounded-lg font-bold transition ${viewMode === "english" ? "bg-[#4cd34c] text-[#071007]" : "opacity-70"}`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("translated")}
                    className={`px-2.5 py-1 rounded-lg font-bold transition ${viewMode === "translated" ? "bg-[#4cd34c] text-[#071007]" : "opacity-70"}`}
                  >
                    {translatedLangLabel === "IsiNdebele" ? "ND" : "SN"}
                  </button>
                </div>
              )}
              <span className="text-xs uppercase font-bold text-[#4cd34c] bg-[#4cd34c]/10 border border-[#4cd34c]/30 px-3 py-1 rounded-full flex items-center gap-1.5">
                {replyChannel === "signed" ? (
                  <>
                    <img src="/signed.png" alt="Signed" className="h-3.5 w-3.5 object-contain" />
                    Signed
                  </>
                ) : (
                  <>
                    <img src="/unsigned.png" alt="Unsigned" className="h-3.5 w-3.5 object-contain" />
                    Unsigned
                  </>
                )}
              </span>
            </div>
          </div>

          <SentenceSnippetSelector
            generatedMsg={viewMode === "translated" && translatedText ? translatedText : generatedMsg}
            activeTemplate={activeTemplate}
            copyText={copyText}
            trackPrivateNoteUsage={trackPrivateNoteUsage}
            createPrivateNote={createPrivateNote}
            showToast={showToast}
            replyChannel={replyChannel}
            setReplyChannel={setReplyChannel}
            currentAgent={currentAgent}
          />

          {replyChannel === "signed" ? (
            <p className="text-xs italic mt-2" style={{ color: "var(--text-muted)" }}>
              <Icon src="/bulb.png" fallback="💡" className="h-4 w-4 mr-1" />Signed format automatically appends agent initials signature <code className="text-[#4cd34c]">^{currentAgent?.agent_initials || ""}</code>.
            </p>
          ) : (
            <p className="text-xs italic mt-2" style={{ color: "var(--text-muted)" }}>
              <Icon src="/bulb.png" fallback="💡" className="h-4 w-4 mr-1" />Unsigned format presents clean customer-facing response text without trailing signature.
            </p>
          )}
        </div>

        <div className="space-y-2 mt-4">

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleInlineTranslate("sn")}
              disabled={!generatedMsg || isTranslating}
              className="rounded-xl border border-[#4cd34c]/40 bg-[#4cd34c]/10 py-2.5 text-xs font-bold text-[#4cd34c] hover:bg-[#4cd34c] hover:text-[#071007] transition disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              <img src="/globe.png" alt="Globe" className="h-3.5 w-3.5 shrink-0 object-contain" />
              Shona
            </button>
            <button
              type="button"
              onClick={() => handleInlineTranslate("nd")}
              disabled={!generatedMsg || isTranslating}
              className="rounded-xl border border-[#4cd34c]/40 bg-[#4cd34c]/10 py-2.5 text-xs font-bold text-[#4cd34c] hover:bg-[#4cd34c] hover:text-[#071007] transition disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              <img src="/globe.png" alt="Globe" className="h-3.5 w-3.5 shrink-0 object-contain" />
              IsiNdebele
            </button>
          </div>

          <button
            type="button"
            onClick={() => setValues({})}
            className="w-full rounded-xl border py-2 text-sm font-medium transition hover:opacity-90"
            style={{ borderColor: "var(--badge-border)", color: "var(--neutral-text)", backgroundColor: "var(--neutral-bg)" }}
          >
            Clear Input Parameters
          </button>
        </div>
      </div>

      {paramForm && activeTemplate && String(activeTemplate.id) === String(paramForm.templateId) && activeTemplate.category_type !== "tech_escalation" && (
        <ParameterMiniForm
          key={`${activeTemplate.id}-${paramForm.showHidden}`}
          template={activeTemplate}
          placeholderList={placeholderList}
          values={valMap}
          setValues={setValues}
          currentAgent={currentAgent}
          generateMessage={generateMessage}
          copyText={insertTemplate}
          copyToast="Customer reply copied to clipboard! 📋"
          initialShowHidden={paramForm.showHidden}
          onClose={() => setParamForm(null)}
        />
      )}
    </section>
  );
}
