import {ImportText} from "../components/Notepad";
import {downloadNotepad} from "../utils/notepad";
import ReplyList from "../components/ReplyList";
import { useState, useEffect, useMemo, useRef } from "react";
import { getDateAutoValues, resolveConditionalMappings, formatDateTimeString, sanitizeAccountNumber, toHTMLDateValue, toHTMLTimeValue } from "../services/api";
import { processExtractableFields } from "../services/extractableFieldService";
import { parseNotesFile } from "../hooks/usePrivateNotes";
import SentenceSnippetSelector from "../components/SentenceSnippetSelector";
import { sortTemplatesBySearchRelevance, sortTemplatesByLastUsed } from "../utils/searchUtils";
import Icon from "../components/Icon";
import ParameterMiniForm, { computeParameterModel } from "../components/ParameterMiniForm";
import EmojiText from "../components/EmojiText";

export default function QuickAccess({
  learning, replyStatus, retryReplies, simpleReplies, onTools, onExtract,
  activeScreen,
  currentAgent,
  quickTab,
  setQuickTab,
  favoriteTemplates = [],
  mostUsedTemplates = [],
  recentlyUsedTemplates = [],
  templates = [],
  setSelectedQuickId,
  activeTemplate,
  toggleFavorite,
  moveFavorite = () => {},
  favoriteIds = [],
  usageCounts = {},
  placeholders = [],
  values = {},
  setValues,
  generatedMsg,
  generateMessage,
  copyText,
  insertTemplate = copyText,
  privateNotesHook,
  replyChannel = "unsigned",
  setReplyChannel,
  translatorState,
  showToast,
}) {
  const [showCreateNote, setShowCreateNote] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [newNoteName, setNewNoteName] = useState("");
  const [newNoteBody, setNewNoteBody] = useState("");
  const [newNoteType, setNewNoteType] = useState("customer_reply");
  const [newNoteCategory, setNewNoteCategory] = useState("General");
  const [selectedNoteCategory, setSelectedNoteCategory] = useState("All");
  const [creatingNote, setCreatingNote] = useState(false);
  const [showHiddenFields, setShowHiddenFields] = useState(false);
  // Mini-form (blurred background) for Customer Reply templates that have response parameters
  const [paramForm, setParamForm] = useState(null); // { templateId, showHidden } | null
  const usesMiniForm = t => Boolean(t) && (t.category_type !== "tech_escalation" || t.is_private_note);
  const [noteSearchQuery, setNoteSearchQuery] = useState("");
  const [expandedPreviewId, setExpandedPreviewId] = useState(null);

  const [customCategories, setCustomCategories] = useState(() => {
    try {
      const agentKey = `${currentAgent?.company_id}_${currentAgent?.agent_initials}`;
      const saved = localStorage.getItem(`rea_custom_private_note_categories_${agentKey}`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [newCustomCategoryName, setNewCustomCategoryName] = useState("");
  const [categoryError, setCategoryError] = useState("");

  const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
  const [selectedNoteIds, setSelectedNoteIds] = useState([]);
  const [batchTargetCategory, setBatchTargetCategory] = useState("General");

  const [isCategoryHovered, setIsCategoryHovered] = useState(false);
  const [isCategoryPinExpanded, setIsCategoryPinExpanded] = useState(false);

  useEffect(() => {
    try {
      const agentKey = `${currentAgent?.company_id}_${currentAgent?.agent_initials}`;
      const savedCustom = localStorage.getItem(`rea_custom_private_note_categories_${agentKey}`);
      if (savedCustom) {
        setCustomCategories(JSON.parse(savedCustom));
      }
    } catch (e) {
      console.error("Failed to load custom or deleted categories:", e);
    }
  }, [currentAgent?.agent_initials]);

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

  const {
    privateNotes = [],
    customCategories: hookCustomCategories = [],
    createPrivateNote,
    updatePrivateNote,
    deletePrivateNote,
    createCustomCategory,
    deleteCustomCategory,
    trackPrivateNoteUsage,
    promoteToSuggestion,
    promptBannerNote,
    dismissPromptBanner,
    exportPrivateNotes,
    importPrivateNotes, reshapeNote, importTextNotes, loading:notesLoading,
  } = privateNotesHook || {};

  const [textFile,setTextFile]=useState(null);
  const fileInputRef = useRef(null);
  const [showExportMenu, setShowExportMenu] = useState(false);

  const handleFileImportSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (/\.txt$/i.test(file.name)){setTextFile(file);e.target.value="";return;}
    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target?.result;
      if (content && typeof content === "string") {
        const parsed = parseNotesFile(content, file.name);
        if (parsed && parsed.length > 0) {
          if (importPrivateNotes) {
            await importPrivateNotes(parsed);
          }
        } else {
          if (showToast) showToast("Could not find valid sticky notes in file", "error");
        }
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const {
    sourceLang = "en",
    setSourceLang,
    targetLang = "sn",
    setTargetLang,
    translatedText = "",
    setTranslatedText,
    isTranslating = false,
    translationProvider = "",
    handleSwapLanguages = () => {},
    handleTranslate = () => {},
    handleSelectPreset = () => {},
    presetPhrases = [],
    handleClear = () => {},
  } = translatorState || {};

  const favList = favoriteTemplates || [];
  const mostList = mostUsedTemplates || [];
  const recList = recentlyUsedTemplates || [];

  const allTemplates = templates || [];
  const favIds = favoriteIds || [];
  const counts = usageCounts || {};
  const phList = placeholders || [];

  const allCustomCategories = useMemo(() => {
    const combined = new Set([...customCategories, ...hookCustomCategories]);
    return Array.from(combined);
  }, [customCategories, hookCustomCategories]);

  // Retired built-in categories are displayed under General without changing stored notes.
  const privList = useMemo(() => {
    const retired = new Set(["Personal Notes", "Private Notes", "Personal Snippets",
      "Refunds & Payments", "Account Verification", "Escalation Checklists", "Customer Support"]);
    return privateNotes.map(note => {
      const category = note.category?.trim();
      return !category || (retired.has(category) && !allCustomCategories.includes(category))
        ? {...note, category:"General"} : note;
    });
  }, [privateNotes, allCustomCategories]);

  const privateNoteCategories = useMemo(() => {
    const cats = new Set(["All", "General"]);
    for (const name of [...allCustomCategories, ...privList.map(n => n.category)]) {
      if (name?.trim()) cats.add(name.trim());
    }
    return [...cats];
  }, [privList, allCustomCategories]);

  const handleAddCustomCategory = async (nameToUse) => {
    const targetName = typeof nameToUse === "string" ? nameToUse : newCustomCategoryName;
    const trimmed = (targetName || "").trim();
    if (!trimmed) {
      setCategoryError("Category name cannot be empty");
      return;
    }
    if (trimmed.toLowerCase() === "all") {
      setCategoryError("'All' is a reserved category name");
      return;
    }

    const existingMatch = privateNoteCategories.find((c) => c.toLowerCase() === trimmed.toLowerCase());
    if (existingMatch) {
      setSelectedNoteCategory(existingMatch);
      setNewNoteCategory(existingMatch);
      setShowAddCategoryModal(false);
      setNewCustomCategoryName("");
      setCategoryError("");
      if (showToast) showToast(`📁 Selected category "${existingMatch}"`, "info");
      return;
    }

    if (createCustomCategory) {
      if (!(await createCustomCategory(trimmed))) return;
    }

    const updated = [...customCategories, trimmed];
    setCustomCategories(updated);
    try {
      const agentKey = `${currentAgent?.company_id}_${currentAgent?.agent_initials}`;
      localStorage.setItem(`rea_custom_private_note_categories_${agentKey}`, JSON.stringify(updated));
    } catch (e) {
      console.error("Failed to save custom category to localStorage:", e);
    }
    setSelectedNoteCategory(trimmed);
    setNewNoteCategory(trimmed);
    setShowAddCategoryModal(false);
    setNewCustomCategoryName("");
    setCategoryError("");
  };

  const handleDeleteAnyCategory = async (catToDelete) => {
    if (!catToDelete || catToDelete === "All" || catToDelete === "General") return;
    const isCustom = allCustomCategories.includes(catToDelete);
    if (isCustom) {
      if (deleteCustomCategory) {
        if (await deleteCustomCategory(catToDelete) === false) return;
      }
      const updated = customCategories.filter((c) => c !== catToDelete);
      setCustomCategories(updated);
      try {
        const agentKey = `${currentAgent?.company_id}_${currentAgent?.agent_initials}`;
        localStorage.setItem(`rea_custom_private_note_categories_${agentKey}`, JSON.stringify(updated));
      } catch (e) {
        console.error("Failed to update custom categories in localStorage:", e);
      }
    }

    if (selectedNoteCategory === catToDelete) {
      setSelectedNoteCategory("All");
    }
  };

  const handleToggleNoteSelection = (noteId) => {
    setSelectedNoteIds((prev) =>
      prev.includes(noteId) ? prev.filter((id) => id !== noteId) : [...prev, noteId]
    );
  };

  const handleSelectAllNotes = () => {
    const allNoteIds = filteredTabTemplates.map((t) => t.id);
    setSelectedNoteIds(allNoteIds);
  };

  const handleDeselectAllNotes = () => {
    setSelectedNoteIds([]);
  };

  const handleBatchAssignCategory = async () => {
    if (selectedNoteIds.length === 0 || !batchTargetCategory) return;
    setCreatingNote(true);
    try {
      await Promise.all(
        selectedNoteIds.map((noteId) =>
          updatePrivateNote(noteId, { category: batchTargetCategory })
        )
      );
      if (showToast) {
        showToast(
          `📁 Moved ${selectedNoteIds.length} sticky notes to category "${batchTargetCategory}"!`,
          "success"
        );
      }
      setSelectedNoteIds([]);
      setIsMultiSelectMode(false);
    } catch (e) {
      if (showToast) showToast("Failed to update some notes", "error");
    } finally {
      setCreatingNote(false);
    }
  };

  // Newest -> oldest ids of used templates (drives "last used" ordering)
  const recentIdOrder = useMemo(() => (recentlyUsedTemplates || []).map((t) => t.id), [recentlyUsedTemplates]);

  const currentTabTemplates =
    quickTab === "favorites"
      ? favList
      : quickTab === "most_used"
        ? mostList
        : quickTab === "private_notes"
          ? privList
          : recList;

  const filteredTabTemplates = useMemo(() => {
    const candidates = !currentTabTemplates.length && quickTab !== "private_notes" && noteSearchQuery.trim()
      ? allTemplates
      : currentTabTemplates;
    const matched = candidates.filter((t) => {
      if (quickTab === "private_notes" && selectedNoteCategory !== "All") {
        const noteCat = (t.category || "General").trim();
        if (noteCat !== selectedNoteCategory) return false;
      }

      if (!noteSearchQuery.trim()) return true;
      const q = noteSearchQuery.toLowerCase().trim();
      return (
        (t.name && t.name.toLowerCase().includes(q)) ||
        (t.body && t.body.toLowerCase().includes(q)) ||
        (t.category && t.category.toLowerCase().includes(q)) ||
        (t.category_type && t.category_type.toLowerCase().includes(q))
      );
    });
    // Favorites, Most Used and Recents keep their own order; Sticky Notes go most recently used first
    if (quickTab === "favorites") return matched;
    const ordered = quickTab === "private_notes" ? sortTemplatesByLastUsed(matched, recentIdOrder) : matched;
    return sortTemplatesBySearchRelevance(ordered, noteSearchQuery);
  }, [allTemplates, currentTabTemplates, quickTab, selectedNoteCategory, noteSearchQuery, recentIdOrder]);

  const allSameCategory = useMemo(() => {
    if (!filteredTabTemplates || filteredTabTemplates.length === 0) return false;
    const firstCat = (filteredTabTemplates[0].category || "General").trim();
    return filteredTabTemplates.every(
      (t) => (t.category || "General").trim() === firstCat
    );
  }, [filteredTabTemplates]);

  const allSameGroupType = useMemo(() => {
    if (!filteredTabTemplates || filteredTabTemplates.length === 0) return false;
    const getTypeKey = (t) => {
      const isPriv = t.is_private_note || String(t.id).startsWith("priv_") || t.agent_initials !== undefined;
      if (isPriv) return "private_note";
      return t.category_type || "customer_reply";
    };
    const firstType = getTypeKey(filteredTabTemplates[0]);
    return filteredTabTemplates.every((t) => getTypeKey(t) === firstType);
  }, [filteredTabTemplates]);

  const handleStartCreateNote = () => {
    setEditingNote(null);
    setNewNoteName("");
    setNewNoteBody("");
    setNewNoteType("customer_reply");
    setNewNoteCategory(selectedNoteCategory !== "All" ? selectedNoteCategory : "General");
    setShowCreateNote(true);
  };

  // Bring the edit form into view (and focus its first field) whenever the agent starts editing a note
  const noteFormRef = useRef(null);
  const [editScrollTick, setEditScrollTick] = useState(0);
  useEffect(() => {
    if (!editingNote) return;
    const timer = setTimeout(() => {
      const form = noteFormRef.current;
      if (!form) return;
      form.scrollIntoView({ behavior: "smooth", block: "start" });
      const firstField = form.querySelector("input, textarea");
      if (firstField && typeof firstField.focus === "function") firstField.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(timer);
  }, [editingNote, editScrollTick]);

  const handleStartEditNote = (note) => {
    setEditingNote(note);
    setEditScrollTick((n) => n + 1);
    setNewNoteName(note.name || "");
    setNewNoteBody(note.body || "");
    setNewNoteType(note.category_type || "customer_reply");
    setNewNoteCategory(note.category || "General");
    setShowCreateNote(true);
  };

  const handleSavePrivateNote = async (e) => {
    e.preventDefault();
    if (!newNoteName.trim() || !newNoteBody.trim()) return;
    setCreatingNote(true);
    const cat = newNoteCategory.trim() || "General";
    try {
      if (editingNote && updatePrivateNote) {
        const updated = await updatePrivateNote(editingNote.id, {
          name: newNoteName.trim(),
          body: newNoteBody.trim(),
          category_type: newNoteType,
          category: cat,
        });
        if (updated && setSelectedQuickId) {
          setSelectedQuickId(updated.id);
        }
      } else if (createPrivateNote) {
        const created = await createPrivateNote({
          name: newNoteName.trim(),
          body: newNoteBody.trim(),
          category_type: newNoteType,
          category: cat,
        });
        if (created && setSelectedQuickId) {
          setSelectedQuickId(created.id);
        }
      }
      setEditingNote(null);
      setNewNoteName("");
      setNewNoteBody("");
      setNewNoteCategory("General");
      setShowCreateNote(false);
    } catch (e) {
    } finally {
      setCreatingNote(false);
    }
  };


  const handleCopyAction = async () => {
    if (!(await copyText(generatedMsg, "Quick message copied to clipboard! 📋", activeTemplate?.id))) return;
    if (activeTemplate && (activeTemplate.is_private_note || activeTemplate.agent_initials || quickTab === "private_notes" || privList.some(n => n.id === activeTemplate.id))) {
      if (trackPrivateNoteUsage) {
        trackPrivateNoteUsage(activeTemplate.id);
      }
    }
  };

  if (activeScreen !== "quick_access" || !currentAgent) return null;

  function deliverTemplate(t, message, notice, append = false, source) {
    const escalation = t.category_type === "tech_escalation";
    if (append || escalation || source) return insertTemplate(message, notice, t.id, escalation, append, ...(source ? [source] : []));
    return insertTemplate(message, notice, t.id);
  }

  const formTemplate = paramForm?.selection || activeTemplate;
  const parameterDialog = paramForm && activeTemplate && String(activeTemplate.id) === String(paramForm.templateId) && usesMiniForm(activeTemplate) && (
        <ParameterMiniForm
          key={`${activeTemplate.id}-${paramForm.showHidden}`}
          template={formTemplate}
          placeholderList={paramForm.selection ? phList.filter(ph=>formTemplate.body.includes("{"+ph+"}")) : phList}
          values={values}
          setValues={setValues}
          currentAgent={currentAgent}
          generateMessage={generateMessage}
          copyText={async (message, notice, id, telegramOnly, append, source) => {
            const ok = await deliverTemplate(activeTemplate, message, notice, paramForm.append, source);
            if (ok && activeTemplate.is_private_note) trackPrivateNoteUsage?.(activeTemplate.id);
            return ok;
          }}
          copyToast="Quick message copied to clipboard! 📋"
          initialShowHidden={paramForm.showHidden}
          onClose={() => setParamForm(null)}
        />
      );

  if (simpleReplies) return <>
    <ReplyList reshapeNote={reshapeNote} deleteNote={deletePrivateNote} notesLoading={notesLoading} importTextNotes={importTextNotes} key={JSON.stringify([currentAgent?.company_id,currentAgent?.agent_initials])} learning={learning} replyStatus={replyStatus} retryReplies={retryReplies} agent={currentAgent} onExtract={onExtract} categories={privateNoteCategories.filter(c => c !== "All")} notes={privList} createNote={createPrivateNote} updateNote={updatePrivateNote}
      onMove={(id, target) => {
        const index = key => favoriteIds.findIndex(value => String(value) === String(key));
        const from = index(id), to = index(target);
        if (from >= 0 && to >= 0) return moveFavorite(id, to - from);
      }}
      templates={allTemplates} favorites={favList} onStar={toggleFavorite}
      channel={replyChannel} setChannel={setReplyChannel} onTools={onTools}
      onPick={async (t, append) => {
        setSelectedQuickId?.(t.id);
        if (/\{[^}]+\}/.test(t.body || "")) {
          setValues({});
          setParamForm({ templateId: t.id, showHidden: false, append, selection: t });
          return;
        }
        if (t.is_private_note || String(t.id).startsWith("priv_")) {
          if (await deliverTemplate(t, generateMessage({}, t), "Note copied", append)) trackPrivateNoteUsage?.(t.id);
          return;
        }
        deliverTemplate(t, generateMessage({}, t), "Reply copied", append);
      }} />
    {parameterDialog}
  </>;

  return (


    <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-7xl mx-auto space-y-4 lg:space-y-0">
      {/* High-frequency Sticky Note Smart Suggestion Banner */}
      {promptBannerNote && (
        <div className="lg:col-span-12 p-4 rounded-2xl border border-[#4cd34c]/40 bg-[#4cd34c]/10 text-xs flex flex-wrap items-center justify-between gap-3 shadow-md animate-fade-in">
          <div className="flex items-center gap-3">
            <Icon src="/bulb.png" fallback="💡" className="h-7 w-7" />
            <div>
              <div className="font-bold text-sm text-[var(--app-text)]">
                Smart Suggestion: High Daily Frequency Sticky Note!
              </div>
              <div style={{ color: "var(--text-muted)" }}>
                You've used your private template <strong>"{promptBannerNote.name}"</strong> <strong>{promptBannerNote.use_count} times today</strong> (reaching the 150 daily uses threshold!). Would you like to share it as a Team Suggestion?
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => promoteToSuggestion(promptBannerNote)}
              className="px-3.5 py-1.5 rounded-xl bg-[#4cd34c] text-black font-extrabold text-xs shadow-sm hover:opacity-90 transition flex items-center gap-1.5"
            >
              <EmojiText text="🚀" /> Submit to Team Suggestions
            </button>
            <button
              type="button"
              onClick={dismissPromptBanner}
              className="px-2.5 py-1.5 rounded-xl border text-xs font-semibold hover:bg-[var(--neutral-bg)] transition"
              style={{ borderColor: "var(--field-border)", color: "var(--text-muted)" }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Left Panel: Favorites & Recents & Sticky Notes Selector */}
      <div
        className="lg:col-span-7 min-w-0 rounded-2xl border p-3 sm:p-5 shadow-[var(--panel-shadow)] space-y-3"
        style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[var(--app-text)]">Quick Access</h2>
          {quickTab === "private_notes" && (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsMultiSelectMode((prev) => !prev);
                  setSelectedNoteIds([]);
                }}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1 shrink-0 cursor-pointer ${
                  isMultiSelectMode
                    ? "bg-[#4cd34c]/20 border-[#4cd34c] text-[#4cd34c]"
                    : "border-[var(--field-border)] hover:bg-[var(--neutral-bg)] text-[var(--text-muted)]"
                }`}
                title="Multi-select sticky notes to move to a category"
              >
                <Icon src="/batch.png" fallback="☑️" className="h-4 w-4" />
                <span>{isMultiSelectMode ? "Exit Batch Mode" : "Batch Select"}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddCategoryModal((prev) => !prev)}
                className="px-3 py-1.5 rounded-xl border border-[#4cd34c]/40 text-[#4cd34c] font-bold text-xs hover:bg-[#4cd34c]/10 transition flex items-center gap-1 shrink-0 cursor-pointer"
                title="Create a new custom category for sticky notes"
              >
                <Icon src="/folder.png" fallback="📁" className="h-4 w-4" />
                <span>+ Add Category</span>
              </button>

              {/* Import Notes Button */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded-xl border border-[#4cd34c]/40 text-[#4cd34c] font-bold text-xs hover:bg-[#4cd34c]/10 transition flex items-center gap-1 shrink-0 cursor-pointer"
                title="Import sticky notes from TXT, JSON or CSV file"
              >
                <Icon src="/import.png" fallback="📥" className="h-4 w-4" />
                <span>Import Notes</span>
              </button>
              <input
                type="file"
                ref={fileInputRef}
                accept=".json,.csv,.txt"
                onChange={handleFileImportSelect}
                className="hidden"
              />

              {textFile && <ImportText file={textFile} notes={privList} onImport={importTextNotes} loading={notesLoading}
                onClose={ids=>{setTextFile(null);if(ids)showToast?.(ids.length+" notes imported into General.");}}/>}
              {/* Export Notes Dropdown */}
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShowExportMenu((prev) => !prev)}
                  className="px-3 py-1.5 rounded-xl border border-[#4cd34c]/40 text-[#4cd34c] font-bold text-xs hover:bg-[#4cd34c]/10 transition flex items-center gap-1 cursor-pointer"
                  title="Export sticky notes to TXT, JSON or CSV file"
                >
                  <Icon src="/export.png" fallback="📤" className="h-4 w-4" />
                  <span>Export Notes ▾</span>
                </button>
                {showExportMenu && (
                  <div
                    className="absolute right-0 mt-1 w-36 rounded-xl border shadow-xl z-30 overflow-hidden py-1"
                    style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}
                  >
                    <button type="button" disabled={!privList.length} onClick={()=>{downloadNotepad(privList);setShowExportMenu(false);}}
                      className="w-full text-left px-3 py-1.5 text-xs font-bold hover:bg-[#4cd34c]/20">Notepad (.txt)</button>
                    <button
                      type="button"
                      onClick={() => {
                        if (exportPrivateNotes) exportPrivateNotes("json");
                        setShowExportMenu(false);
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs font-bold hover:bg-[#4cd34c]/20 text-[var(--app-text)] transition flex items-center gap-2 cursor-pointer"
                    >
                      <Icon src="/page.png" fallback="📄" className="h-4 w-4" />
                      <span>JSON (.json)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (exportPrivateNotes) exportPrivateNotes("csv");
                        setShowExportMenu(false);
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs font-bold hover:bg-[#4cd34c]/20 text-[var(--app-text)] transition flex items-center gap-2 cursor-pointer"
                    >
                      <Icon src="/bar_chart.png" fallback="📊" className="h-4 w-4" />
                      <span>CSV (.csv)</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (showCreateNote) {
                    setShowCreateNote(false);
                    setEditingNote(null);
                  } else {
                    handleStartCreateNote();
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-[#4cd34c] text-black font-bold text-xs shadow-sm hover:opacity-90 transition flex items-center gap-1 shrink-0 cursor-pointer"
              >
                {showCreateNote ? "✕ Close Form" : "+ Add Sticky Note"}
              </button>
            </div>
          )}
        </div>

        {/* Multi-Select Batch Action Bar */}
        {quickTab === "private_notes" && isMultiSelectMode && (
          <div className="p-3.5 rounded-2xl border bg-[#4cd34c]/10 border-[#4cd34c]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md animate-fade-in">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[var(--app-text)]">
              <span className="inline-flex items-center gap-1"><Icon src="/batch.png" fallback="☑️" className="h-4 w-4" /> {selectedNoteIds.length} notes selected</span>
              <button
                type="button"
                onClick={handleSelectAllNotes}
                className="px-2 py-1 rounded-lg border border-[var(--field-border)] bg-[var(--field-bg)] text-[10px] hover:border-[#4cd34c] cursor-pointer"
              >
                Select All ({filteredTabTemplates.length})
              </button>
              {selectedNoteIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleDeselectAllNotes}
                  className="px-2 py-1 rounded-lg border border-[var(--field-border)] bg-[var(--field-bg)] text-[10px] hover:opacity-80 cursor-pointer"
                >
                  Clear Selection
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <span className="text-[11px] font-bold text-[var(--text-muted)]">Move to:</span>
              <select
                value={batchTargetCategory}
                onChange={(e) => setBatchTargetCategory(e.target.value)}
                className="rounded-xl border p-1.5 text-xs font-semibold focus:outline-none focus:border-[#4cd34c]"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
              >
                {privateNoteCategories.filter((c) => c !== "All").map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={selectedNoteIds.length === 0 || creatingNote}
                onClick={handleBatchAssignCategory}
                className="px-3.5 py-1.5 rounded-xl bg-[#4cd34c] text-black font-extrabold text-xs hover:opacity-90 transition disabled:opacity-50 cursor-pointer"
              >
                {creatingNote ? "Moving..." : `Apply (${selectedNoteIds.length})`}
              </button>
            </div>
          </div>
        )}

        {/* Custom Category Creation Modal/Panel */}
        {showAddCategoryModal && (
          <div className="p-4 rounded-2xl border bg-[var(--field-bg)] space-y-3 shadow-md border-[#4cd34c]/60 animate-fade-in">
            <div className="flex items-center justify-between font-bold text-xs text-[#4cd34c]">
              <span className="flex items-center gap-1.5">
                <Icon src="/folder.png" fallback="📁" className="h-5 w-5" /> Create New Custom Sticky Note Category
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowAddCategoryModal(false);
                  setNewCustomCategoryName("");
                  setCategoryError("");
                }}
                className="text-[var(--text-muted)] hover:text-[var(--app-text)] text-xs font-bold cursor-pointer"
              >
                ✕ Close
              </button>
            </div>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              Add custom categories (e.g. VIP Desk, Billing Escalations, Account Audits) to organize your sticky notes in the Sticky Notes center.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                autoFocus
                placeholder="Enter custom category name e.g. VIP Desk"
                value={newCustomCategoryName}
                onChange={(e) => {
                  setNewCustomCategoryName(e.target.value);
                  if (categoryError) setCategoryError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddCustomCategory();
                  }
                }}
                className="flex-1 rounded-xl border p-2 text-xs font-semibold focus:outline-none focus:border-[#4cd34c]"
                style={{ borderColor: categoryError ? "#f87171" : "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddCategoryModal(false);
                    setNewCustomCategoryName("");
                    setCategoryError("");
                  }}
                  className="px-3 py-2 rounded-xl border text-xs font-semibold hover:bg-[var(--neutral-bg)] cursor-pointer"
                  style={{ borderColor: "var(--field-border)", color: "var(--text-muted)" }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleAddCustomCategory()}
                  className="px-4 py-2 rounded-xl bg-[#4cd34c] text-black font-bold text-xs hover:opacity-90 transition shrink-0 cursor-pointer"
                >
                  Save Category
                </button>
              </div>
            </div>
            {categoryError && <p className="text-[10px] text-red-400 font-bold">{categoryError}</p>}
          </div>
        )}

        {/* Create / Edit Sticky Note Form */}
        {showCreateNote && (
          <form ref={noteFormRef} onSubmit={handleSavePrivateNote} className="scroll-mt-4 p-4 rounded-2xl border bg-[var(--field-bg)] space-y-3 shadow-md" style={{ borderColor: "#4cd34c" }}>
            <div className="font-bold text-xs text-[#4cd34c] flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                {editingNote ? (<><Icon src="/edit.png" fallback="✏️" className="h-4 w-4" /> Edit Private Agent Template</>) : (
                  <>
                    <Icon src="/locked.png" fallback="🔒" className="h-4 w-4" />
                    Create Private Agent Template
                  </>
                )}
              </span>
              {editingNote && (
                <span className="text-[10px] bg-[#4cd34c]/20 px-2 py-0.5 rounded-full">Editing ID: {editingNote.id}</span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[10px] uppercase font-bold block mb-1" style={{ color: "var(--text-muted)" }}>Template Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. My Personal Verification Response"
                  value={newNoteName}
                  onChange={(e) => setNewNoteName(e.target.value)}
                  className="w-full rounded-xl border p-2 text-xs font-semibold focus:outline-none focus:border-[#4cd34c]"
                  style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                />
              </div>
              <div>
                <label className="text-[10px] uppercase font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                  Category / Custom Category *
                </label>
                <input
                  type="text"
                  required
                  list="private-note-categories-list"
                  placeholder="e.g. Refunds, Verification, Personal..."
                  value={newNoteCategory}
                  onChange={(e) => setNewNoteCategory(e.target.value)}
                  className="w-full rounded-xl border p-2 text-xs font-semibold focus:outline-none focus:border-[#4cd34c]"
                  style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                />
                <datalist id="private-note-categories-list">
                  {privateNoteCategories.filter((c) => c !== "All").map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="text-[10px] uppercase font-bold block mb-1" style={{ color: "var(--text-muted)" }}>Template Type</label>
                <select
                  value={newNoteType}
                  onChange={(e) => setNewNoteType(e.target.value)}
                  className="w-full rounded-xl border p-2 text-xs font-semibold focus:outline-none focus:border-[#4cd34c]"
                  style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                >
                  <option value="customer_reply">Customer Reply</option>
                  <option value="tech_escalation">Tech Escalation</option>
                </select>
              </div>
            </div>

            {/* Quick Category Presets */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[10px] font-bold text-[var(--text-muted)]">Quick Presets:</span>
              {privateNoteCategories.filter((c) => c !== "All").map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setNewNoteCategory(preset)}
                  className={`text-[10px] px-2 py-0.5 rounded-lg border font-semibold transition ${
                    newNoteCategory === preset
                      ? "bg-[#4cd34c]/20 text-[#4cd34c] border-[#4cd34c]/40 font-bold"
                      : "bg-[var(--app-bg)] text-[var(--text-muted)] border-[var(--field-border)] hover:opacity-100"
                  }`}
                >
                  {allCustomCategories.includes(preset) ? (
                    <span className="inline-flex items-center gap-1">
                      <Icon src="/sparkling.png" fallback="✨" className="h-3.5 w-3.5" /> {preset}
                    </span>
                  ) : preset}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowAddCategoryModal(true)}
                className="text-[10px] px-2 py-0.5 rounded-lg border border-dashed border-[#4cd34c]/60 text-[#4cd34c] font-bold hover:bg-[#4cd34c]/10 transition cursor-pointer"
              >
                + Custom Category
              </button>
            </div>

            <div>
              <label className="text-[10px] uppercase font-bold block mb-1" style={{ color: "var(--text-muted)" }}>Message Body (Use {"{customer_name}"}, {"{greeting}"}, {"{reason}"} for placeholders) *</label>
              <textarea
                required
                rows={3}
                placeholder="Good {greeting} {customer_name}, your request is being handled..."
                value={newNoteBody}
                onChange={(e) => setNewNoteBody(e.target.value)}
                className="w-full rounded-xl border p-2 text-xs font-mono focus:outline-none focus:border-[#4cd34c]"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowCreateNote(false);
                  setEditingNote(null);
                }}
                className="px-3 py-1.5 rounded-xl border text-xs font-semibold hover:bg-[var(--neutral-bg)]"
                style={{ borderColor: "var(--field-border)", color: "var(--text-muted)" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingNote}
                className="px-4 py-1.5 rounded-xl bg-[#4cd34c] text-black font-bold text-xs hover:opacity-90 transition"
              >
                {creatingNote ? "Saving..." : (editingNote ? "Update Sticky Note" : "Save Sticky Note")}
              </button>
            </div>
          </form>
        )}

        {/* Sub-Tab Navigation */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5" style={{ borderColor: "var(--field-border)" }}>
          <button
            type="button"
            onClick={() => setQuickTab("favorites")}
            className={`rounded-xl border py-2 px-2.5 text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
              quickTab === "favorites"
                ? "border-[#4cd34c] bg-[#4cd34c]/10 text-[#4cd34c] shadow-sm"
                : "hover:bg-[var(--neutral-bg)] text-[var(--text-muted)]"
            }`}
            style={{ borderColor: quickTab === "favorites" ? "#4cd34c" : "var(--field-border)" }}
          >
            <span className="flex items-center gap-1.5"><Icon src="/favorites.png" fallback="⭐" className="h-4 w-4" /> Favorites</span>
            <span className="text-[10px] rounded-full px-1.5 py-0.2 bg-[#4cd34c]/20 font-bold">{favList.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setQuickTab("most_used")}
            className={`rounded-xl border py-2 px-2.5 text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
              quickTab === "most_used"
                ? "border-[#4cd34c] bg-[#4cd34c]/10 text-[#4cd34c] shadow-sm"
                : "hover:bg-[var(--neutral-bg)] text-[var(--text-muted)]"
            }`}
            style={{ borderColor: quickTab === "most_used" ? "#4cd34c" : "var(--field-border)" }}
          >
            <span className="flex items-center gap-1 truncate">
              <img src="/fire.png" alt="Most Used" className="h-3.5 w-3.5 shrink-0 object-contain" />
              Most Used
            </span>
            <span className="text-[10px] rounded-full px-1.5 py-0.2 bg-[#4cd34c]/20 font-bold">{mostList.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setQuickTab("recently_used")}
            className={`rounded-xl border py-2 px-2.5 text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
              quickTab === "recently_used"
                ? "border-[#4cd34c] bg-[#4cd34c]/10 text-[#4cd34c] shadow-sm"
                : "hover:bg-[var(--neutral-bg)] text-[var(--text-muted)]"
            }`}
            style={{ borderColor: quickTab === "recently_used" ? "#4cd34c" : "var(--field-border)" }}
          >
            <span className="flex items-center gap-1 truncate">
              <img src="/clock.png" alt="Recents" className="h-3.5 w-3.5 shrink-0 object-contain" />
              Recents
            </span>
            <span className="text-[10px] rounded-full px-1.5 py-0.2 bg-[#4cd34c]/20 font-bold">{recList.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setQuickTab("private_notes")}
            className={`rounded-xl border py-2 px-2.5 text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
              quickTab === "private_notes"
                ? "border-[#4cd34c] bg-[#4cd34c]/10 text-[#4cd34c] shadow-sm"
                : "hover:bg-[var(--neutral-bg)] text-[var(--text-muted)]"
            }`}
            style={{ borderColor: quickTab === "private_notes" ? "#4cd34c" : "var(--field-border)" }}
          >
            <span className="flex items-center gap-1.5"><Icon src="/locked.png" fallback="🔒" className="h-4 w-4" /> Sticky Notes</span>
            <span className="text-[10px] rounded-full px-1.5 py-0.2 bg-[#4cd34c]/20 font-bold">{privList.length}</span>
          </button>
        </div>

        {/* Category Filter Chips for Personal Notes (Collapsible & Expandable on Mouse Hover) */}
        {quickTab === "private_notes" && (
          <div
            onMouseEnter={() => setIsCategoryHovered(true)}
            onMouseLeave={() => setIsCategoryHovered(false)}
            className="rounded-2xl border p-3 bg-[var(--field-bg)] transition-all duration-300 space-y-2.5 shadow-sm"
            style={{ borderColor: "var(--field-border)" }}
          >
            <div
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer select-none"
              onClick={() => setIsCategoryPinExpanded((prev) => !prev)}
              title="Click to lock expand/collapse, or hover mouse to view categories"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#4cd34c] flex items-center gap-1.5">
                  <Icon src="/folder.png" fallback="📁" className="h-4 w-4" /> Category Filter
                </span>
                <span className="text-[10px] px-2.5 py-0.5 rounded-full border bg-[var(--app-bg)] text-[var(--app-text)] font-bold border-[#4cd34c]/40 flex items-center gap-1 truncate max-w-full">
                  Active: {selectedNoteCategory === "All" ? (<><Icon src="/tag.png" fallback="🏷️" className="h-3.5 w-3.5" /> All Notes</>) : (<><Icon src="/folder.png" fallback="📁" className="h-3.5 w-3.5" /> {selectedNoteCategory}</>)}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-[var(--text-muted)] hover:text-[#4cd34c] transition">
                <span>
                  {isCategoryHovered || isCategoryPinExpanded
                    ? `Expanded (${privateNoteCategories.length - 1} categories)`
                    : `Hover to Expand (${privateNoteCategories.length - 1} categories)`}
                </span>
                <span className="text-xs transition-transform duration-200">
                  {isCategoryHovered || isCategoryPinExpanded ? "▴" : "▾"}
                </span>
              </div>
            </div>

            {(isCategoryHovered || isCategoryPinExpanded) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--field-border)] animate-fade-in">
                {privateNoteCategories.map((cat) => {
                  const count = cat === "All" ? privList.length : privList.filter((n) => (n.category || "General").trim() === cat).length;
                  const isSelected = selectedNoteCategory === cat;
                  const isCustom = allCustomCategories.includes(cat);
                  return (
                    <div key={cat} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setSelectedNoteCategory(cat)}
                        className={`px-2.5 py-1 rounded-xl text-xs font-bold transition border flex items-center gap-1.5 cursor-pointer ${
                          isSelected
                            ? "bg-[#4cd34c] text-black border-[#4cd34c] shadow-sm"
                            : "bg-[var(--app-bg)] text-[var(--text-muted)] border-[var(--field-border)] hover:border-[#4cd34c]/40 hover:text-[var(--app-text)]"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1">
                          {cat === "All" ? (
                            <><Icon src="/tag.png" fallback="🏷️" className="h-3.5 w-3.5" /> All Notes</>
                          ) : isCustom ? (
                            <><Icon src="/sparkling.png" fallback="✨" className="h-3.5 w-3.5" /> {cat}</>
                          ) : (
                            <><Icon src="/folder.png" fallback="📁" className="h-3.5 w-3.5" /> {cat}</>
                          )}
                        </span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${isSelected ? "bg-black/20 text-black" : "bg-[#4cd34c]/20 text-[#4cd34c]"}`}>
                          {count}
                        </span>
                      </button>
                      {isCustom && cat !== "General" && cat !== "All" && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteAnyCategory(cat);
                          }}
                          className="text-[10px] p-1 text-[var(--text-muted)] hover:text-red-400 transition cursor-pointer"
                          title={`Remove category "${cat}"`}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShowAddCategoryModal(true)}
                  className="px-2 py-1 rounded-xl text-xs font-bold border border-dashed border-[#4cd34c]/50 text-[#4cd34c] hover:bg-[#4cd34c]/10 transition flex items-center gap-1 cursor-pointer"
                  title="Create custom category"
                >
                  <span>+ Custom Category</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Search Bar for Notes & Templates (Positioned Under Category Filter) */}
        <div className="sticky top-0 z-10 bg-[var(--panel-bg)] py-1">
          <input
            type="text"
            value={noteSearchQuery}
            onChange={(e) => setNoteSearchQuery(e.target.value)}
            placeholder={
              quickTab === "private_notes"
                ? "🔍 Search Sticky Notes by title or content..."
                : "🔍 Search templates by title or content..."
            }
            className="w-full rounded-xl border px-3 py-2 text-xs font-semibold focus:outline-none focus:border-[#4cd34c] transition pr-8"
            style={{
              borderColor: "var(--field-border)",
              backgroundColor: "var(--field-bg)",
              color: "var(--app-text)",
            }}
          />
          {noteSearchQuery && (
            <button
              type="button"
              onClick={() => setNoteSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold opacity-60 hover:opacity-100 transition"
              title="Clear search query"
            >
              ✕
            </button>
          )}
        </div>

        {/* Template List Cards */}
        <div className="space-y-1.5 max-h-[32rem] overflow-y-auto pr-1">
          {noteSearchQuery.trim() && filteredTabTemplates.length === 0 ? (
            <div
              className="p-6 text-center rounded-2xl border backdrop-blur space-y-2"
              style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--text-muted)" }}
            >
              <div className="flex justify-center"><Icon src="/search.png" fallback="🔍" className="h-8 w-8" /></div>
              <div className="font-bold text-sm text-[var(--app-text)]">
                No matching {quickTab === "private_notes" ? "sticky notes" : "templates"} found
              </div>
              <p className="text-xs max-w-sm mx-auto">
                No items match your search for "{noteSearchQuery}". Try broadening your search terms.
              </p>
              <button
                type="button"
                onClick={() => setNoteSearchQuery("")}
                className="mt-1 px-3 py-1.5 rounded-xl border border-[#4cd34c]/40 text-[#4cd34c] font-bold text-xs hover:bg-[#4cd34c]/10 transition"
              >
                Clear Search Filter
              </button>
            </div>
          ) : currentTabTemplates.length === 0 && !noteSearchQuery.trim() ? (
            <div className="space-y-4">
              <div
                className="p-6 text-center rounded-2xl border backdrop-blur space-y-2"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--text-muted)" }}
              >
                <div className="flex justify-center"><Icon src="/favorites.png" fallback="⭐" className="h-8 w-8" /></div>
                <div className="font-bold text-sm text-[var(--app-text)]">
                  {quickTab === "favorites"
                    ? "Choose your favorites"
                    : quickTab === "most_used"
                      ? "No Copy Statistics Recorded Yet"
                      : quickTab === "private_notes"
                        ? "No Sticky Notes Created Yet"
                        : "No Recently Used Templates"}
                </div>
                <p className="text-xs max-w-sm mx-auto">
                  {quickTab === "private_notes"
                    ? "Create private response templates that are visible only to you. High-frequency notes can be shared with the team!"
                    : (<>Click the <Icon src="/favorites.png" fallback="⭐" className="h-4 w-4" /> to pin a template to Favorites.</>)}
                </p>
                {quickTab === "private_notes" && (
                  <button
                    type="button"
                    onClick={handleStartCreateNote}
                    className="mt-2 px-4 py-2 rounded-xl bg-[#4cd34c] text-black font-bold text-xs shadow-sm hover:opacity-90 transition"
                  >
                    + Create First Sticky Note
                  </button>
                )}
              </div>

              {quickTab !== "private_notes" && (
                <div className="space-y-2">
                  <label className="text-[11px] font-semibold uppercase tracking-wider block" style={{ color: "var(--text-muted)" }}>
                    All Templates Library (Click <Icon src="/favorites.png" fallback="⭐" className="h-3.5 w-3.5" /> to add to Favorites):
                  </label>
                  {sortTemplatesByLastUsed(allTemplates, recentIdOrder).map((t) => (
                    <div
                      key={t.id}
                      onClick={() => {
                        setSelectedQuickId(t.id);
                        if (usesMiniForm(t) && t.body && /\{[^}]+\}/.test(t.body)) {
                          setValues({});
                          setParamForm({ templateId: t.id, showHidden: false });
                          return;
                        }
                        const msgToCopy = generateMessage ? generateMessage({}, t) : (t.body || "");
                        if (msgToCopy && copyText) {
                          deliverTemplate(t, msgToCopy, "Quick message copied to clipboard! 📋");
                        }
                      }}
                      className={`p-3 rounded-2xl border cursor-pointer transition flex items-center justify-between ${
                        t.id === activeTemplate?.id
                          ? "border-[#4cd34c] ring-1 ring-[#4cd34c]/30 bg-[#4cd34c]/5"
                          : "hover:border-[#4cd34c]/50"
                      }`}
                      style={{ borderColor: t.id === activeTemplate?.id ? "#4cd34c" : "var(--field-border)", backgroundColor: "var(--field-bg)" }}
                    >
                      <div className="select-none space-y-0.5 min-w-0 flex-1 pr-2">
                        <div className="font-bold text-sm flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="truncate">{t.name}</span>
                          <span className="text-[10px] shrink-0 rounded-full border px-2 py-0.5" style={{ borderColor: "var(--badge-border)", color: "var(--badge-text)" }}>
                            {t.category_type === "tech_escalation" ? "Tech Escalation" : "Customer Reply"}
                          </span>
                        </div>
                        <div className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                          {t.body}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(t.id);
                        }}
                        className="p-1 rounded-lg text-sm hover:scale-125 transition shrink-0 ml-1"
                        title={favIds.includes(t.id) ? "Remove from Favorites" : "Add to Favorites"}
                      >
                        {favIds.includes(t.id) ? (
                          <Icon src="/favorites.png" fallback="⭐" className="h-5 w-5" />
                        ) : (
                          <Icon src="/favorites.png" fallback="☆" className="h-5 w-5 opacity-40 grayscale" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            filteredTabTemplates.map((t) => {

              const isPrivateNote = t.is_private_note || String(t.id).startsWith("priv_") || t.agent_initials !== undefined;
              const favoriteIndex = favIds.findIndex((id) => String(id) === String(t.id));
              const copyCount = isPrivateNote ? (t.use_count || 0) : (counts[t.id] || 0);
              const isPreviewExpanded = String(expandedPreviewId) === String(t.id);
              const hasLongBody = Boolean(t.body);

              const isSelectedInBatch = selectedNoteIds.includes(t.id);

              return (
                <div
                  key={t.id}
                  onClick={async () => {
                    if (isMultiSelectMode && isPrivateNote) {
                      handleToggleNoteSelection(t.id);
                    } else {
                      setSelectedQuickId(t.id);
                      if (usesMiniForm(t) && t.body && /\{[^}]+\}/.test(t.body)) {
                        setValues({});
                        setParamForm({ templateId: t.id, showHidden: false });
                        return;
                      }
                      const msgToCopy = generateMessage ? generateMessage({}, t) : (t.body || "");
                      if (!(await deliverTemplate(t, msgToCopy, "Quick message copied to clipboard! 📋"))) return;
                      if (isPrivateNote && trackPrivateNoteUsage) {
                        trackPrivateNoteUsage(t.id);
                      }
                    }
                  }}
                  className={`px-3 py-2 rounded-xl border cursor-pointer transition flex items-center justify-between gap-2 min-w-0 ${isPrivateNote ? "flex-col sm:flex-row" : ""} ${
                    isSelectedInBatch
                      ? "border-[#4cd34c] ring-2 ring-[#4cd34c]/50 bg-[#4cd34c]/15"
                      : t.id === activeTemplate?.id
                        ? "border-[#4cd34c] ring-1 ring-[#4cd34c]/30 bg-[#4cd34c]/5"
                        : "hover:border-[#4cd34c]/50"
                  }`}
                  style={{ borderColor: isSelectedInBatch || t.id === activeTemplate?.id ? "#4cd34c" : "var(--field-border)", backgroundColor: "var(--field-bg)" }}
                >
                  {quickTab === "private_notes" && isMultiSelectMode && isPrivateNote && (
                    <input
                      type="checkbox"
                      checked={isSelectedInBatch}
                      onChange={(e) => {
                        e.stopPropagation();
                        handleToggleNoteSelection(t.id);
                      }}
                      className="h-4 w-4 rounded accent-[#4cd34c] cursor-pointer mr-3 shrink-0"
                    />
                  )}
                  <div className="select-none space-y-1 min-w-0 flex-1 w-full sm:w-auto pr-0 sm:pr-2">
                    <div className="font-bold text-sm flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="font-bold truncate max-w-full">{t.name}</span>
                      {t.category && !allSameCategory && (
                        <span className="text-[10px] shrink-0 rounded-full border px-2 py-0.5 font-semibold bg-[#4cd34c]/10 text-[#4cd34c] border-[#4cd34c]/30 flex items-center gap-1 max-w-full truncate">
                          <Icon src="/folder.png" fallback="📁" className="h-3 w-3" /> {t.category}
                        </span>
                      )}
                      {!allSameGroupType && (
                        quickTab !== "private_notes" && isPrivateNote ? (
                          <span className="text-[10px] shrink-0 rounded-full border px-2 py-0.5 font-semibold border-[#4cd34c] text-[#4cd34c]">
                            <Icon src="/locked.png" fallback="🔒" className="h-3 w-3 mr-1" />Sticky Note
                          </span>
                        ) : (
                          quickTab !== "private_notes" && (
                            <span className="text-[10px] shrink-0 rounded-full border px-2 py-0.5" style={{ borderColor: "var(--badge-border)", color: "var(--badge-text)" }}>
                              {t.category_type === "tech_escalation" ? "Tech Escalation" : "Customer Reply"}
                            </span>
                          )
                        )
                      )}
                    </div>

                    <div
                      className={`text-xs max-w-full min-w-0 break-words ${isPreviewExpanded ? "whitespace-pre-wrap" : "line-clamp-1"}`}
                      style={{ color: "var(--text-muted)" }}
                    >
                      {t.body}
                    </div>
                    {hasLongBody && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedPreviewId(isPreviewExpanded ? null : t.id);
                        }}
                        className="pt-0.5 text-[10px] font-bold text-[#4cd34c] hover:underline"
                        aria-expanded={isPreviewExpanded}
                      >
                        {isPreviewExpanded ? "Show less" : "Preview"}
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0 self-start sm:self-center">
                    {copyCount > 0 && (isPrivateNote || isPreviewExpanded) ? (
                      <span className="text-[10px] font-semibold rounded-full bg-[#4cd34c]/10 text-[#4cd34c] border border-[#4cd34c]/30 px-2 py-0.5">
                        {copyCount} {copyCount === 1 ? "use" : "uses"}
                      </span>
                    ) : null}

                    {isPrivateNote && copyCount >= 150 && !t.submitted_as_suggestion && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (promoteToSuggestion) promoteToSuggestion(t);
                        }}
                        className="px-2 py-1 rounded-lg bg-[#4cd34c]/20 text-[#4cd34c] text-[10px] font-bold border border-[#4cd34c]/40 hover:bg-[#4cd34c] hover:text-black transition cursor-pointer"
                        title="Submit this high-frequency note (150+ daily uses) as a Team Suggestion"
                      >
                        <EmojiText text="🚀" /> Suggest
                      </button>
                    )}

                    {isPrivateNote && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartEditNote(t);
                        }}
                        className="p-1 rounded-lg text-xs hover:text-[#4cd34c] transition cursor-pointer"
                        title="Edit Sticky Note"
                      >
                        <Icon src="/edit.png" fallback="✏️" className="h-4 w-4" />
                      </button>
                    )}

                    {isPrivateNote && quickTab === "private_notes" && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (deletePrivateNote && confirm(`Delete sticky note "${t.name}"?`)) {
                            deletePrivateNote(t.id);
                          }
                        }}
                        className="p-1 rounded-lg text-xs hover:text-red-400 transition cursor-pointer"
                        title="Delete Sticky Note"
                      >
                        <Icon src="/bin.png" fallback="🗑️" className="h-4 w-4" />
                      </button>
                    )}

                    {quickTab === "favorites" && !noteSearchQuery.trim() && (
                      <div className="flex flex-col" aria-label={`Reorder ${t.name}`}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveFavorite(t.id, -1);
                          }}
                          disabled={favoriteIndex <= 0}
                          className="px-1 text-[10px] leading-3 hover:text-[#4cd34c] disabled:opacity-30 disabled:cursor-not-allowed"
                          title="Move up in Starred templates"
                          aria-label={`Move ${t.name} up`}
                        >
                          ▲
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveFavorite(t.id, 1);
                          }}
                          disabled={favoriteIndex < 0 || favoriteIndex >= favIds.length - 1}
                          className="px-1 text-[10px] leading-3 hover:text-[#4cd34c] disabled:opacity-30 disabled:cursor-not-allowed"
                          title="Move down in Starred templates"
                          aria-label={`Move ${t.name} down`}
                        >
                          ▼
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(t.id);
                      }}
                      className="p-1 rounded-lg text-sm hover:scale-125 transition cursor-pointer"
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
              );
            })
          )}
        </div>
      </div>

      {/* Right Panel: Live Message Preview & Instant Parameters */}
      <div
        className="lg:col-span-5 rounded-3xl border p-6 shadow-[var(--panel-shadow)] backdrop-blur flex flex-col justify-between"
        style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}
      >
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-xl font-bold" style={{ color: "var(--app-text)" }}>
              Quick Message Preview
            </h2>
            {activeTemplate ? (
              <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0">
                <span className="text-xs font-semibold text-[#4cd34c] bg-[#4cd34c]/10 border border-[#4cd34c]/30 px-2.5 py-0.5 rounded-full truncate max-w-[200px]">
                  {activeTemplate.name}
                </span>
                {activeTemplate.is_private_note && (
                  <button
                    type="button"
                    onClick={() => handleStartEditNote(activeTemplate)}
                    className="text-xs text-[#4cd34c] font-bold hover:underline cursor-pointer"
                  >
                    <Icon src="/edit.png" fallback="✏️" className="h-4 w-4 mr-1" />Edit
                  </button>
                )}
              </div>
            ) : null}
          </div>
          {(() => {
            let parsedCfgMap = {};
            if (activeTemplate?.placeholder_config) {
              try {
                parsedCfgMap = typeof activeTemplate.placeholder_config === "string"
                  ? JSON.parse(activeTemplate.placeholder_config)
                  : activeTemplate.placeholder_config;
              } catch (e) {}
            }
            if (usesMiniForm(activeTemplate)) {
              if (phList.length === 0) return null;
              const model = computeParameterModel({ template: activeTemplate, placeholderList: phList, values, currentAgent });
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
            }
            const { resolvedValues, mappedTargetKeys, dynamicOptionsMap, silencedTargetKeys } = resolveConditionalMappings(phList, parsedCfgMap, values);
            const isAgentPh = (ph) => {
              if (!ph) return false;
              const clean = ph.trim().toLowerCase().replace(/\?$/, "");
              if (["agent_name", "agent_initials", "agent", "agent_fullname", "agent_name_or_initials"].includes(clean)) return true;
              const cfg = parsedCfgMap[ph] || parsedCfgMap[clean];
              if (cfg?.auto_fill_type && ["agent_name", "agent_initials", "agent_fullname", "agent"].includes(cfg.auto_fill_type)) return true;
              return false;
            };
            const combinedPlaceholdersSet = new Set(phList || []);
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
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1 border-b pb-3" style={{ borderColor: "var(--field-border)" }}>
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold uppercase tracking-wider block" style={{ color: "var(--text-muted)" }}>
                    Fill Template Parameters:
                  </label>
                  {hiddenByConfigCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowHiddenFields((prev) => !prev)}
                      className="text-[10px] font-semibold text-[#4cd34c] bg-[#4cd34c]/10 border border-[#4cd34c]/30 px-2 py-0.5 rounded-full hover:bg-[#4cd34c]/20 transition flex items-center gap-1 cursor-pointer"
                    >
                      <span>{showHiddenFields ? "👁️ Hide" : `🙈 ${hiddenByConfigCount} Hidden`}</span>
                    </button>
                  )}
                </div>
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
                    <div key={ph}>
                      <div className="mb-1">
                        <span className="text-xs capitalize font-medium flex items-center gap-1.5 min-w-0" style={{ color: "var(--text-muted)" }}>
                          {ph.replace("_", " ")}:
                        </span>
                      </div>

                    {controlType === "combobox" ? (
                      <select
                        value={effectiveVal || (options[0] || autoVal)}
                        onChange={(e) => setValues((s) => ({ ...s, [ph]: e.target.value }))}
                        className="w-full rounded-xl border p-2 text-xs font-medium"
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
                            className="w-full p-1.5 text-xs font-bold font-mono tracking-wider text-center bg-transparent focus:outline-none"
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
                              className="px-2 py-0.5 text-[9px] font-black hover:bg-[#4cd34c]/20 transition select-none"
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
                              className="px-2 py-0.5 text-[9px] font-black hover:bg-[#4cd34c]/20 transition border-t select-none"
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
                          className="w-full rounded-xl border p-2 text-xs font-semibold"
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
                          className="rounded-xl border p-1.5 text-xs font-medium shrink-0 cursor-pointer"
                          style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                        />
                        <input
                          type="text"
                          value={effectiveVal ? formatDateTimeString(effectiveVal, "date", customCfg?.date_format) : ""}
                          onChange={(e) => handleFieldChange(ph, e.target.value)}
                          placeholder={customCfg?.date_format || "DD/MM/YYYY"}
                          className="w-full rounded-xl border p-2 text-xs font-semibold font-mono tracking-wider"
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
                          className="rounded-xl border p-1.5 text-xs font-medium shrink-0 cursor-pointer"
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
                          className="w-full rounded-xl border p-2 text-xs font-semibold font-mono tracking-wider"
                          style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                        />
                      </div>
                    ) : controlType === "datetime" ? (
                      <input
                        type="datetime-local"
                        value={effectiveVal}
                        onChange={(e) => handleFieldChange(ph, e.target.value)}
                        className="w-full rounded-xl border p-2 text-xs font-medium"
                        style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                      />
                    ) : controlType === "time_units_select" ? (
                      <select
                        value={effectiveVal || "hour(s)"}
                        onChange={(e) => setValues((s) => ({ ...s, [ph]: e.target.value }))}
                        className="w-full rounded-xl border p-2 text-xs font-medium"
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
                        className="w-full rounded-xl border p-2 text-xs placeholder:text-[var(--field-placeholder)] font-mono"
                        style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                      />
                    )}
                  </div>
                  );
                })}
              </div>
            ) : null;
          })()}

          <SentenceSnippetSelector
            generatedMsg={generatedMsg}
            activeTemplate={activeTemplate}
            copyText={copyText}
            trackPrivateNoteUsage={trackPrivateNoteUsage}
            createPrivateNote={createPrivateNote}
            showToast={showToast}
            quickTab={quickTab}
            privList={privList}
            replyChannel={replyChannel}
            setReplyChannel={setReplyChannel}
            currentAgent={currentAgent}
          />

          {/* Quick Access Multilingual Translator Widget */}
          <div className="mt-4 pt-4 border-t space-y-3" style={{ borderColor: "var(--field-border)" }}>
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                <img src="/globe.png" alt="Translation" className="h-4 w-4 shrink-0 object-contain" />
                Multilingual Support Translation
              </label>
              {translatedText && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="text-[10px] font-bold text-red-400 hover:underline"
                >
                  Clear Translation
                </button>
              )}
            </div>

            {/* Language Selectors & Swap */}
            <div className="flex items-center gap-2 rounded-xl border p-1.5 bg-[var(--field-bg)]" style={{ borderColor: "var(--field-border)" }}>
              <select
                value={sourceLang}
                onChange={(e) => setSourceLang && setSourceLang(e.target.value)}
                className="w-full rounded-lg border px-2 py-1 text-xs font-bold uppercase tracking-wider text-[#4cd34c] outline-none cursor-pointer"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)" }}
              >
                <option value="en">English 🇬🇧</option>
                <option value="sn">Shona 🇿🇼</option>
                <option value="nd">IsiNdebele 🇿🇼</option>
              </select>

              <button
                type="button"
                onClick={handleSwapLanguages}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition hover:scale-110 active:scale-95 bg-[var(--neutral-bg)] text-[var(--neutral-text)] border"
                style={{ borderColor: "var(--field-border)" }}
                title="Swap Languages"
              >
                ⇄
              </button>

              <select
                value={targetLang}
                onChange={(e) => setTargetLang && setTargetLang(e.target.value)}
                className="w-full rounded-lg border px-2 py-1 text-xs font-bold uppercase tracking-wider text-[#4cd34c] outline-none cursor-pointer"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)" }}
              >
                <option value="sn">Shona 🇿🇼</option>
                <option value="nde">isiNdebele (Zimbabwe) 🇿🇼</option>
                <option value="en">English 🇬🇧</option>
              </select>
            </div>

            {/* Translation Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleTranslate && handleTranslate(generatedMsg, sourceLang, targetLang)}
                disabled={isTranslating || !generatedMsg}
                className="flex-1 px-3 py-2 rounded-xl bg-[linear-gradient(135deg,#4cd34c_0%,#0f9b00_100%)] text-black font-extrabold text-xs shadow-sm hover:opacity-90 transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <img src="/globe.png" alt="Globe" className="h-4 w-4 shrink-0 object-contain" />
                <span>{isTranslating ? "Translating..." : "Translate Quick Message"}</span>
              </button>

              {presetPhrases && presetPhrases.length > 0 && (
                <select
                  value=""
                  onChange={(e) => {
                    const idx = parseInt(e.target.value, 10);
                    const selected = presetPhrases[idx];
                    if (selected && handleSelectPreset) handleSelectPreset(selected);
                  }}
                  className="rounded-xl border px-2.5 py-2 text-xs font-semibold max-w-[140px] truncate cursor-pointer"
                  style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                >
                  <option value="" disabled>Presets...</option>
                  {presetPhrases.map((p, idx) => (
                    <option key={p.id || idx} value={idx}>
                      {p.en || p.label || `Preset ${idx + 1}`}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Translated Output Card */}
            {translatedText && (
              <div className="p-3.5 rounded-2xl border bg-[#4cd34c]/10 border-[#4cd34c]/40 space-y-2 animate-fade-in shadow-md">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold text-[#4cd34c] uppercase tracking-wider">
                    Translated Output ({targetLang === "en" ? "English" : targetLang === "sn" ? "Shona" : "IsiNdebele"}):
                  </span>
                  {translationProvider && (
                    <span className="rounded-full bg-[#4cd34c]/20 px-2 py-0.5 text-[#4cd34c] font-semibold border border-[#4cd34c]/30">
                      {translationProvider}
                    </span>
                  )}
                </div>
                <div className="text-xs font-medium leading-relaxed font-sans" style={{ color: "var(--app-text)" }}>
                  {translatedText}
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!(await copyText?.(translatedText, "Translated quick response copied to clipboard! 📋", activeTemplate?.id))) return;
                      if (activeTemplate && (activeTemplate.is_private_note || activeTemplate.agent_initials || quickTab === "private_notes" || privList.some((n) => n.id === activeTemplate.id))) {
                        if (trackPrivateNoteUsage) {
                          trackPrivateNoteUsage(activeTemplate.id);
                        }
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#4cd34c] text-black font-extrabold text-xs shadow-sm hover:opacity-90 transition flex items-center gap-1 cursor-pointer"
                  >
                    <Icon src="/clipboard.png" fallback="📋" className="h-4 w-4" /> Copy Translation
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setValues({})}
            className="w-full rounded-xl border py-2 text-sm font-medium transition hover:opacity-90 mt-3"
            style={{ borderColor: "var(--badge-border)", color: "var(--neutral-text)", backgroundColor: "var(--neutral-bg)" }}
          >
            Clear Parameter Inputs
          </button>
        </div>
      </div>

      {parameterDialog}
    </section>
  );
}
