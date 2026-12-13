import { useRef, useEffect, useState, useMemo, useCallback } from "react";
import { getPresetPhrases, savePresetPhrases, DEFAULT_PRESET_PHRASES } from "../services/translationService";
import ExtractableFieldEditor from "../components/ExtractableFieldEditor";
import SmartExtractorRuleManager from "../components/SmartExtractorRuleManager";
import { sortTemplatesBySearchRelevance } from "../utils/searchUtils";
import TimetableImportPanel from "../components/TimetableImportPanel";

import {
  fetchGlobalVariables,
  createGlobalVariable,
  updateGlobalVariable,
  deleteGlobalVariable,
  fetchGlobalVariableUsage,
  searchTemplatesForMigration,
  previewTemplateMigration,
  applyTemplateMigration,
} from "../services/globalVariableService";
import EmojiText from "../components/EmojiText";
import Icon from "../components/Icon";


export default function AdminDashboard({
  activeScreen,
  currentAgent,
  saving,
  templates,
  exportTemplates,
  importTemplatesFile,
  handleDeduplicateTemplates,
  handleBatchDeleteTemplates,
  editTplId,
  setEditTplId,
  editTplName,
  setEditTplName,
  editTplBody,
  setEditTplBody,
  editTplType,
  setEditTplType,
  editTplCat,
  setEditTplCat,
  editTplSubcat,
  setEditTplSubcat,
  placeholderConfigs = {},
  setPlaceholderConfigs,
  handleEditTemplateClick,
  handleResetTemplateForm,
  handleCreateOrUpdateTemplate,
  handleDeleteTemplate,
  groupedAdminCategories,
  expandedAdminCats,
  setExpandedAdminCats,
  adminSubcatFilter,
  setAdminSubcatFilter,
  agents,
  editAgentId,
  setEditAgentId,
  editAgentFullName,
  setEditAgentFullName,
  editAgentName,
  setEditAgentName,
  editAgentInitials,
  setEditAgentInitials,
  editAgentIsAdmin,
  setEditAgentIsAdmin,
  setUserCustomizedInitials,
  handleEditAgentClick,
  handleResetAgentForm,
  handleCreateOrUpdateAgent,
  handleDeleteAgent,
  handleResetAgentPin,
  handleToggleAgentActive,
  handleMoveAgent,
  isReordering = false,
  adminCurrentPin,
  setAdminCurrentPin,
  adminNewPin,
  setAdminNewPin,
  adminConfirmPin,
  setAdminConfirmPin,
  pinSuccessMsg,
  setPinSuccessMsg,
  pinErrorMsg,
  setPinErrorMsg,
  handleChangeAdminPin,
  sirState,
  showToast = () => {},
}) {
  const fileRef = useRef(null);
  const templateFormRef = useRef(null);
  const templateBodyRef = useRef(null);
  const [adminTemplateSearch, setAdminTemplateSearch] = useState("");
  const [selectedTplIds, setSelectedTplIds] = useState([]);

  const scrollToTemplateForm = () => {
    if (templateFormRef.current) {
      templateFormRef.current.scrollIntoView({ behavior: "smooth" });
    }
  };

  const adjustTextareaHeight = (element) => {
    if (element) {
      element.style.height = "auto";
      element.style.height = `${element.scrollHeight}px`;
    }
  };

  const [presetList, setPresetList] = useState(() => getPresetPhrases());
  const [editPresetIndex, setEditPresetIndex] = useState(null);
  const [presetLabel, setPresetLabel] = useState("");
  const [presetEn, setPresetEn] = useState("");
  const [presetSn, setPresetSn] = useState("");
  const [presetNd, setPresetNd] = useState("");

  // SECTION 5: SIR SHIFT & ESCALATION TARGET CONTROL STATES
  const {
    shifts = [],
    escalationTargets = [],
    handleCreateShift = () => { },
    handleUpdateShift = () => { },
    handleDeleteShift = () => { },
    handleCreateTarget = () => { },
    handleDeleteTarget = () => { },
  } = sirState || {};

  const [shiftName, setShiftName] = useState("");
  const [shiftStart, setShiftStart] = useState("07:00");
  const [shiftEnd, setShiftEnd] = useState("15:00");
  const [editShiftId, setEditShiftId] = useState(null);

  const [newTargetName, setNewTargetName] = useState("");
  const [companyWeekStart, setCompanyWeekStart] = useState(() => localStorage.getItem("REA_COMPANY_WEEK_START") || "Monday");
  const [companyLogo, setCompanyLogo] = useState(() => localStorage.getItem("REA_COMPANY_LOGO") || "");

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      alert("Logo image file size must be smaller than 3MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = (evt) => {
      const base64 = evt.target?.result || "";
      setCompanyLogo(base64);
      localStorage.setItem("REA_COMPANY_LOGO", base64);
      alert("Company logo uploaded successfully! It will now appear on your PDF management reports.");
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setCompanyLogo("");
    localStorage.removeItem("REA_COMPANY_LOGO");
  };

  const handleSaveShiftForm = async (e) => {
    e.preventDefault();
    if (!shiftName.trim()) return;

    let saved;
    if (editShiftId) {
      saved = await handleUpdateShift(editShiftId, {
        name: shiftName.trim(),
        start_time: shiftStart,
        end_time: shiftEnd,
      });
    } else {
      saved = await handleCreateShift({
        name: shiftName.trim(),
        start_time: shiftStart,
        end_time: shiftEnd,
        is_active: true,
      });
    }

    // The hook reports failures with a message and returns null: keep what was typed.
    if (!saved) return;

    setEditShiftId(null);
    setShiftName("");
    setShiftStart("07:00");
    setShiftEnd("15:00");
  };

  const handleEditShiftClick = (s) => {
    setEditShiftId(s.id);
    setShiftName(s.name);
    setShiftStart(s.start_time || "07:00");
    setShiftEnd(s.end_time || "15:00");
  };

  const handleAddTargetSubmit = async (e) => {
    e.preventDefault();
    if (!newTargetName.trim()) return;
    const created = await handleCreateTarget(newTargetName.trim());
    if (created) setNewTargetName("");
  };

  const handleSavePreset = (e) => {
    e.preventDefault();
    if (!presetLabel.trim() || !presetEn.trim() || !presetSn.trim()) return;

    const newObj = { label: presetLabel.trim(), en: presetEn.trim(), sn: presetSn.trim(), nd: presetNd.trim() };
    let updatedList;
    if (editPresetIndex !== null) {
      updatedList = presetList.map((item, idx) => (idx === editPresetIndex ? newObj : item));
    } else {
      updatedList = [...presetList, newObj];
    }

    setPresetList(updatedList);
    savePresetPhrases(updatedList);
    setEditPresetIndex(null);
    setPresetLabel("");
    setPresetEn("");
    setPresetSn("");
    setPresetNd("");
  };

  const handleEditPresetClick = (preset, idx) => {
    setEditPresetIndex(idx);
    setPresetLabel(preset.label);
    setPresetEn(preset.en);
    setPresetSn(preset.sn);
    setPresetNd(preset.nd || "");
  };

  const handleDeletePreset = (idx) => {
    const updatedList = presetList.filter((_, i) => i !== idx);
    setPresetList(updatedList);
    savePresetPhrases(updatedList);
    if (editPresetIndex === idx) {
      setEditPresetIndex(null);
      setPresetLabel("");
      setPresetEn("");
      setPresetSn("");
      setPresetNd("");
    }
  };

  const handleResetPresetDefaults = () => {
    setPresetList(DEFAULT_PRESET_PHRASES);
    savePresetPhrases(DEFAULT_PRESET_PHRASES);
    setEditPresetIndex(null);
    setPresetLabel("");
    setPresetEn("");
    setPresetSn("");
    setPresetNd("");
  };

  const [newSilentParam, setNewSilentParam] = useState("");

  const extractedPlaceholders = useMemo(() => {
    if (!editTplBody) return [];
    const set = new Set();
    const re = /\{([^}]+)\}/g;
    let m;
    while ((m = re.exec(editTplBody))) set.add(m[1]);
    return Array.from(set);
  }, [editTplBody]);

  const allConfigurablePlaceholders = useMemo(() => {
    const set = new Set(extractedPlaceholders);
    if (placeholderConfigs && typeof placeholderConfigs === "object") {
      Object.keys(placeholderConfigs).forEach((k) => {
        if (placeholderConfigs[k]) set.add(k);
      });
    }
    return Array.from(set);
  }, [extractedPlaceholders, placeholderConfigs]);

  const handleAddSilentParameter = (e) => {
    if (e) e.preventDefault();
    const cleanKey = newSilentParam.trim().replace(/^\{|\}$/g, "").replace(/\s+/g, "_");
    if (!cleanKey) return;
    updatePlaceholderConfig(cleanKey, {
      control_type: "text",
      is_silent: true,
      is_extractable: true,
      extraction_config: {
        example_input: "21/09/2026 13:51",
        pattern: "[21/09/2026] [13:51]",
        extractions: [],
      },
    });
    setNewSilentParam("");
  };

  const handleRemoveCustomParameter = (phKey) => {
    setPlaceholderConfigs?.((prev) => {
      const next = { ...prev };
      delete next[phKey];
      return next;
    });
  };

  const updatePlaceholderConfig = (phKey, updates) => {
    setPlaceholderConfigs?.((prev) => {
      const current = prev[phKey] || { control_type: "text", auto_fill_type: "none" };
      return {
        ...prev,
        [phKey]: { ...current, ...updates },
      };
    });
  };

  // SECTION 7: REUSABLE INFORMATION (GLOBAL VARIABLES) & MIGRATION STATES
  const companyId = currentAgent?.company_id || 1;
  const [globalVarsList, setGlobalVarsList] = useState([]);
  const [varSearch, setVarSearch] = useState("");
  const [showVarModal, setShowVarModal] = useState(false);
  const [editVarId, setEditVarId] = useState(null);
  const [varName, setVarName] = useState("");
  const [varKey, setVarKey] = useState("");
  const [varValue, setVarValue] = useState("");
  const [varCategory, setVarCategory] = useState("Contact Information");
  const [varDescription, setVarDescription] = useState("");
  const [varValueType, setVarValueType] = useState("text");
  const [varIsActive, setVarIsActive] = useState(true);

  // Usage details modal
  const [showUsageModal, setShowUsageModal] = useState(false);
  const [usageDetails, setUsageDetails] = useState(null);

  // Migration Tool states
  const [migrationSearchText, setMigrationSearchText] = useState("");
  const [migrationSearchResults, setMigrationSearchResults] = useState(null);
  const [isSearchingMigration, setIsSearchingMigration] = useState(false);
  const [selectedTemplateIdsForMigration, setSelectedTemplateIdsForMigration] = useState([]);
  const [migrationTargetKey, setMigrationTargetKey] = useState("live_chat");
  const [migrationReplaceText, setMigrationReplaceText] = useState("{live_chat}");
  const [showMigrationPreviewModal, setShowMigrationPreviewModal] = useState(false);
  const [migrationPreviews, setMigrationPreviews] = useState([]);
  const [isApplyingMigration, setIsApplyingMigration] = useState(false);

  // Variable Picker Modal in Template Editor
  const [showVarPickerModal, setShowVarPickerModal] = useState(false);

  const loadGlobalVariables = useCallback(() => {
    fetchGlobalVariables(companyId)
      .then((data) => setGlobalVarsList(data || []))
      .catch((err) => console.error("Error loading global variables:", err));
  }, [companyId]);

  useEffect(() => {
    if (activeScreen === "admin" && currentAgent?.is_admin) {
      loadGlobalVariables();
    }
  }, [activeScreen, currentAgent, companyId, loadGlobalVariables]);

  const handleOpenAddVariable = () => {
    setEditVarId(null);
    setVarName("");
    setVarKey("");
    setVarValue("");
    setVarCategory("Contact Information");
    setVarDescription("");
    setVarValueType("text");
    setVarIsActive(true);
    setShowVarModal(true);
  };

  const handleEditVariableClick = (v) => {
    setEditVarId(v.id);
    setVarName(v.name);
    setVarKey(v.key);
    setVarValue(v.value);
    setVarCategory(v.category || "Contact Information");
    setVarDescription(v.description || "");
    setVarValueType(v.value_type || "text");
    setVarIsActive(v.is_active !== false);
    setShowVarModal(true);
  };

  const handleVarNameChange = (val) => {
    setVarName(val);
    if (!editVarId) {
      const autoKey = val.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
      setVarKey(autoKey);
    }
  };

  const handleSaveVariable = async (e) => {
    e.preventDefault();
    if (!varName.trim() || !varKey.trim() || varValue === undefined) return;

    const payload = {
      name: varName.trim(),
      key: varKey.trim().toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, ""),
      value: varValue.trim(),
      category: varCategory.trim() || "Contact Information",
      description: varDescription.trim(),
      value_type: varValueType,
      is_active: varIsActive,
      company_id: companyId,
    };

    try {
      if (editVarId) {
        const updated = await updateGlobalVariable(editVarId, payload, companyId);
        setGlobalVarsList((prev) => prev.map((item) => (item.id === editVarId ? updated : item)));
      } else {
        const created = await createGlobalVariable(payload);
        setGlobalVarsList((prev) => [...prev, created]);
      }
      setShowVarModal(false);
    } catch (err) {
      alert(`Error saving global variable: ${err.message}`);
    }
  };

  const handleToggleVariableActive = async (v) => {
    try {
      const updated = await updateGlobalVariable(v.id, { is_active: !v.is_active }, companyId);
      setGlobalVarsList((prev) => prev.map((item) => (item.id === v.id ? updated : item)));
    } catch (err) {
      alert(`Error toggling variable status: ${err.message}`);
    }
  };

  const handleDeleteVariableClick = async (v) => {
    try {
      const usage = await fetchGlobalVariableUsage(v.id, companyId);
      if (usage.usage_count > 0) {
        if (
          !window.confirm(
            `Variable '{${v.key}}' is currently used by ${usage.usage_count} template(s).\n\nDeactivating or deleting it will make those templates display a warning.\n\nAre you sure you want to force delete this variable?`
          )
        ) {
          return;
        }
        await deleteGlobalVariable(v.id, companyId, true);
      } else {
        if (!window.confirm(`Delete variable '{${v.key}}'?`)) return;
        await deleteGlobalVariable(v.id, companyId, false);
      }
      setGlobalVarsList((prev) => prev.filter((item) => item.id !== v.id));
    } catch (err) {
      alert(`Error deleting variable: ${err.message}`);
    }
  };

  const handleViewUsage = async (v) => {
    try {
      const usage = await fetchGlobalVariableUsage(v.id, companyId);
      setUsageDetails(usage);
      setShowUsageModal(true);
    } catch (err) {
      alert(`Error fetching variable usage: ${err.message}`);
    }
  };

  // --- TEMPLATE MIGRATION HANDLERS ---
  const handleSearchMigration = async (e) => {
    if (e) e.preventDefault();
    if (!migrationSearchText.trim()) return;
    setIsSearchingMigration(true);
    setMigrationSearchResults(null);
    setSelectedTemplateIdsForMigration([]);
    try {
      const results = await searchTemplatesForMigration(companyId, migrationSearchText.trim());
      setMigrationSearchResults(results);
      if (results.matches && results.matches.length > 0) {
        setSelectedTemplateIdsForMigration(results.matches.map((m) => m.id));
      }
    } catch (err) {
      alert(`Error searching templates: ${err.message}`);
    } finally {
      setIsSearchingMigration(false);
    }
  };

  // Clears the whole Template Migration Tool: search text, results, selection, replacement and preview.
  const handleResetMigration = () => {
    setMigrationSearchText("");
    setMigrationSearchResults(null);
    setSelectedTemplateIdsForMigration([]);
    setMigrationTargetKey("live_chat");
    setMigrationReplaceText("{live_chat}");
    setMigrationPreviews([]);
    setShowMigrationPreviewModal(false);
  };

  const handlePreviewMigration = async () => {
    if (!migrationSearchText.trim() || !migrationReplaceText.trim() || selectedTemplateIdsForMigration.length === 0) {
      alert("Please select at least one template and enter a replacement string.");
      return;
    }
    try {
      const res = await previewTemplateMigration(
        companyId,
        migrationSearchText.trim(),
        migrationReplaceText.trim(),
        selectedTemplateIdsForMigration
      );
      setMigrationPreviews(res.previews || []);
      setShowMigrationPreviewModal(true);
    } catch (err) {
      alert(`Error generating migration preview: ${err.message}`);
    }
  };

  const handleApplyMigration = async () => {
    if (!migrationSearchText.trim() || !migrationReplaceText.trim() || selectedTemplateIdsForMigration.length === 0) {
      return;
    }
    setIsApplyingMigration(true);
    try {
      const res = await applyTemplateMigration(
        companyId,
        migrationSearchText.trim(),
        migrationReplaceText.trim(),
        selectedTemplateIdsForMigration
      );
      alert(`Migration Successful!\n${res.message}`);
      setShowMigrationPreviewModal(false);
      handleSearchMigration();
    } catch (err) {
      alert(`Error applying migration: ${err.message}`);
    } finally {
      setIsApplyingMigration(false);
    }
  };

  const filteredGlobalVars = useMemo(() => {
    if (!varSearch.trim()) return globalVarsList;
    const q = varSearch.toLowerCase();
    return globalVarsList.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        v.key.toLowerCase().includes(q) ||
        v.value.toLowerCase().includes(q) ||
        (v.category && v.category.toLowerCase().includes(q))
    );
  }, [globalVarsList, varSearch]);

  const insertVariableIntoTemplateBody = (varKeyToInsert) => {
    const placeholder = `{${varKeyToInsert}}`;
    setEditTplBody((prev) => prev + placeholder);
    setShowVarPickerModal(false);
  };



  useEffect(() => {
    if (templateBodyRef.current) {
      adjustTextareaHeight(templateBodyRef.current);
    }
  }, [editTplBody, editTplId]);

  if (activeScreen !== "admin" || !currentAgent?.is_admin) return null;

  return (
    <section className="max-w-7xl mx-auto space-y-8">
      <TimetableImportPanel activeScreen={activeScreen} agents={agents} currentAgent={currentAgent} showToast={showToast} />
      <div className="flex items-center justify-between border-b pb-4" style={{ borderColor: "var(--panel-border)" }}>
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2" style={{ color: "var(--app-text)" }}>
            <img src="/admin.png" alt="System Admin" className="h-7 w-7 shrink-0 object-contain" />
            System Admin Control Panel
          </h2>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            Manage global response templates, categories, agent credentials, and system security PIN.
          </p>
        </div>
        <span className="rounded-full border px-3 py-1 text-xs uppercase font-bold tracking-wider text-[#f1c84b] border-[#f1c84b]/40 bg-[#f1c84b]/10">
          Admin Privilege Mode
        </span>
      </div>

      {/* SECTION 1: TEMPLATE MANAGEMENT */}
      <div
        className="rounded-3xl border p-6 shadow-[var(--panel-shadow)] backdrop-blur space-y-6"
        style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold" style={{ color: "var(--app-text)" }}>
            1. Message Template Management
          </h3>
          <div className="flex gap-2">
            <button
              onClick={exportTemplates}
              className="px-3 py-1.5 rounded-xl border text-xs font-semibold hover:opacity-90"
              style={{ borderColor: "var(--badge-border)", color: "var(--neutral-text)", backgroundColor: "var(--neutral-bg)" }}
            >
              Export JSON
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              className="px-3 py-1.5 rounded-xl border text-xs font-semibold hover:opacity-90"
              style={{ borderColor: "var(--badge-border)", color: "var(--neutral-text)", backgroundColor: "var(--neutral-bg)" }}
            >
              Import JSON
            </button>
            <button
              onClick={handleDeduplicateTemplates}
              className="px-3 py-1.5 rounded-xl border text-xs font-semibold hover:bg-[#4cd34c]/10 hover:border-[#4cd34c]/50 transition"
              style={{ borderColor: "var(--badge-border)", color: "var(--neutral-text)", backgroundColor: "var(--neutral-bg)" }}
              title="Remove duplicate templates"
            >
              Clean Duplicates 🧹
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={importTemplatesFile}
            />
          </div>
        </div>

        {/* Create/Edit Template Form */}
        <div
          ref={templateFormRef}
          className="rounded-2xl border p-4 space-y-3"
          style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--field-bg)" }}
        >
          <h4 className="text-xs uppercase font-semibold" style={{ color: "var(--text-muted)" }}>
            {editTplId ? `Edit Template #${editTplId}` : "Create New Response Template"}
          </h4>
          <form onSubmit={handleCreateOrUpdateTemplate}>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
              <div>
                <label className="text-[11px] block mb-1" style={{ color: "var(--text-muted)" }}>Category Type:</label>
                <select
                  value={editTplType}
                  onChange={(e) => setEditTplType(e.target.value)}
                  className="w-full rounded-xl border p-2.5 text-sm"
                  style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                >
                  <option value="tech_escalation">Tech Escalation (Telegram)</option>
                  <option value="customer_reply">Customer Reply (Signed & Unsigned)</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] block mb-1" style={{ color: "var(--text-muted)" }}>Primary Category:</label>
                <input
                  value={editTplCat}
                  onChange={(e) => setEditTplCat(e.target.value)}
                  placeholder="e.g. Agent Introductions, Transactions"
                  className="w-full rounded-xl border p-2.5 text-sm"
                  style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                />
              </div>
              <div>
                <label className="text-[11px] block mb-1" style={{ color: "var(--text-muted)" }}>Subcategory (Optional):</label>
                <input
                  value={editTplSubcat}
                  onChange={(e) => setEditTplSubcat(e.target.value)}
                  placeholder="e.g. Deposit, Withdrawal"
                  className="w-full rounded-xl border p-2.5 text-sm"
                  style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                />
              </div>
              <div className="md:col-span-3">
                <label className="text-[11px] block mb-1" style={{ color: "var(--text-muted)" }}>Template Title:</label>
                <input
                  value={editTplName}
                  onChange={(e) => setEditTplName(e.target.value)}
                  placeholder="e.g. Deposit Under Review"
                  className="w-full rounded-xl border p-2.5 text-sm"
                  style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                />
              </div>
              <div className="md:col-span-3 space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] block mb-1" style={{ color: "var(--text-muted)" }}>Template Body (use placeholders like {"{customer_name}"}):</label>
                  <button
                    type="button"
                    onClick={() => setShowVarPickerModal(true)}
                    className="px-2.5 py-1 rounded-xl text-xs font-bold text-[#4cd34c] bg-[#4cd34c]/10 border border-[#4cd34c]/30 hover:bg-[#4cd34c]/20 transition flex items-center gap-1.5"
                    title="Insert global reusable information (e.g. {live_chat})"
                  >
                    <span>📌 Insert Reusable Information</span>
                  </button>
                </div>
                <textarea

                  ref={templateBodyRef}
                  value={editTplBody}
                  onChange={(e) => {
                    setEditTplBody(e.target.value);
                    adjustTextareaHeight(e.target);
                  }}
                  placeholder="Write message template..."
                  className="w-full rounded-xl border p-2.5 min-h-[5rem] text-sm overflow-hidden resize-none transition-all"
                  style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                />
              </div>

              {/* Placeholder & Silent Parameter Configuration Section */}
              {allConfigurablePlaceholders.length > 0 && (
                <div className="md:col-span-3 rounded-xl border p-4 space-y-3 mt-1 bg-[#4cd34c]/5 border-[#4cd34c]/30">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: "var(--field-border)" }}>
                    <div>
                      <h5 className="text-xs uppercase font-bold text-[#4cd34c] flex items-center gap-1.5">
                        <span>⚙️ Configure Parameter Controls, Auto-Fill & Silent Parameters</span>
                        <span className="text-[10px] font-medium text-[var(--text-muted)] lowercase font-mono">
                          ({allConfigurablePlaceholders.length} parameters configured)
                        </span>
                      </h5>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        Customize UI capture types, extraction rules, and silent required parameters.
                      </span>
                    </div>

                    {/* Add Custom / Silent Parameter Bar */}
                    <div className="flex items-center gap-2 bg-[var(--app-bg)] p-1.5 rounded-xl border" style={{ borderColor: "var(--field-border)" }}>
                      <span className="text-[11px] font-bold text-amber-400">
                        🤫 Add Silent Required Parameter:
                      </span>
                      <input
                        type="text"
                        value={newSilentParam}
                        onChange={(e) => setNewSilentParam(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddSilentParameter();
                          }
                        }}
                        placeholder="e.g. customer_datetime"
                        className="rounded-lg border p-1 text-xs font-mono w-40"
                        style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                      />
                      <button
                        type="button"
                        onClick={handleAddSilentParameter}
                        className="px-3 py-1 rounded-lg bg-amber-400 text-black font-extrabold text-xs hover:opacity-90 transition cursor-pointer"
                      >
                        + Add
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {allConfigurablePlaceholders.map((ph) => {
                      const cfg = placeholderConfigs[ph] || { control_type: "text", auto_fill_type: "none" };
                      const isCombobox = cfg.control_type === "combobox";
                      const isCustomAuto = cfg.auto_fill_type === "custom";
                      const isBodyPlaceholder = extractedPlaceholders.includes(ph);

                      return (
                        <div
                          key={ph}
                          className="rounded-xl border p-3 space-y-2 backdrop-blur bg-[var(--panel-bg)] border-[var(--field-border)]"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-[#4cd34c]">
                                {`{${ph}}`}
                              </span>
                              {cfg.is_silent && (
                                <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                  🤫 Silent
                                </span>
                              )}
                              {!isBodyPlaceholder && (
                                <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                                  Custom Input
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              {!isBodyPlaceholder && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveCustomParameter(ph)}
                                  className="text-[10px] text-red-400 hover:text-red-300 font-bold underline cursor-pointer"
                                >
                                  Remove
                                </button>
                              )}
                              <span className="text-[10px] uppercase font-semibold text-[var(--text-muted)]">
                                Parameter Control
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <div>
                              <label className="text-[10px] block mb-1 font-medium text-[var(--text-muted)]">Control Type:</label>
                              <select
                                value={cfg.control_type || "text"}
                                onChange={(e) => updatePlaceholderConfig(ph, { control_type: e.target.value })}
                                className="w-full rounded-lg border p-1.5 text-xs font-semibold focus:outline-none focus:border-[#4cd34c]"
                                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                              >
                                <option value="text">Single-Line Text Input</option>
                                <option value="textarea">Multi-Line Text Area</option>
                                <option value="number">Numeric Up/Down (Number)</option>
                                <option value="combobox">Select Combobox (Dropdown)</option>
                                <option value="date">Date Picker (Date Only)</option>
                                <option value="time">Time Picker (Time Only)</option>
                                <option value="datetime">Date / Time Picker (Combined)</option>
                              </select>
                            </div>

                            <div>
                              <label className="text-[10px] block mb-1 font-medium text-[var(--text-muted)]">Auto-Fill Source:</label>
                              <select
                                value={cfg.auto_fill_type || "none"}
                                onChange={(e) => updatePlaceholderConfig(ph, { auto_fill_type: e.target.value })}
                                className="w-full rounded-lg border p-1.5 text-xs font-semibold focus:outline-none focus:border-[#4cd34c]"
                                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                              >
                                <option value="none">None (Manual Entry)</option>
                                <option value="agent_name">Agent Display Name (e.g. Sys_Admin, Chris)</option>
                                <option value="agent_fullname">Agent Full Name (e.g. System Administrator, Chris Whyt)</option>
                                <option value="agent_initials">Agent Initials (e.g. SA, CW)</option>
                                <option value="greeting">Clock Greeting (morning / afternoon / evening)</option>
                                <option value="Greeting">Capitalized Greeting (Morning / Afternoon / Evening)</option>
                                <option value="good_greeting">Full Greeting (Good morning / afternoon / evening)</option>
                                <option value="date_day">System Day (DD)</option>
                                <option value="date_month">System Month (MM)</option>
                                <option value="date_year">System Year (YYYY)</option>
                                <option value="date_time">System Time (HH:mm)</option>
                                {(cfg.control_type === "text" || !cfg.control_type) && (
                                  <option value="formatted_date">📅 Format Extracted Date (Custom Format)</option>
                                )}
                                <option value="custom">Custom Default Value</option>
                              </select>
                            </div>

                            <div>
                              <label className="text-[10px] block mb-1 font-medium text-[var(--text-muted)]">Agent Form Visibility:</label>
                              <select
                                value={cfg.visibility_mode || "show"}
                                onChange={(e) => updatePlaceholderConfig(ph, { visibility_mode: e.target.value })}
                                className="w-full rounded-lg border p-1.5 text-xs font-semibold focus:outline-none focus:border-[#4cd34c]"
                                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                              >
                                <option value="show">👁️ Always Visible (Show input)</option>
                                <option value="hide_if_autofilled">🙈 Hide if Auto-Filled (Clean UI)</option>
                                <option value="always_hidden">🚫 Always Hidden (Silent value)</option>
                              </select>
                            </div>
                          </div>

                          {/* Date/Time Format Configurator — shown for date/time pickers AND for formatted_date auto-fill on text fields */}
                          {(cfg.control_type === "date" || cfg.control_type === "time" || cfg.control_type === "datetime" || cfg.auto_fill_type === "formatted_date") && (() => {
                            const presetFormats = ["default", "DD/MM/YYYY", "DD.MM.YYYY", "DD/MM/YYYY HH:mm", "YYYY/MM/DD", "YYYY-MM-DD", "HHmm"];
                            const isCustomFormat = cfg.date_format_mode === "custom" || cfg.is_custom_date_format || (cfg.date_format && !presetFormats.includes(cfg.date_format));

                            return (
                              <div>
                                <label className="text-[10px] block mb-1 font-bold text-[#4cd34c]">
                                  Output Date/Time Format *
                                </label>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                  <select
                                    value={isCustomFormat ? "custom" : (cfg.date_format || "default")}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val === "custom") {
                                        updatePlaceholderConfig(ph, {
                                          date_format_mode: "custom",
                                          is_custom_date_format: true,
                                          date_format: cfg.custom_date_format || "DD.MM.YYYY",
                                        });
                                      } else {
                                        updatePlaceholderConfig(ph, {
                                          date_format_mode: "preset",
                                          is_custom_date_format: false,
                                          date_format: val,
                                        });
                                      }
                                    }}
                                    className="w-full rounded-lg border p-1.5 text-xs font-semibold focus:outline-none focus:border-[#4cd34c]"
                                    style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                                  >
                                    <option value="default">Default DD/MM/YYYY (18/08/2026)</option>
                                    <option value="DD/MM/YYYY">DD/MM/YYYY (18/08/2026)</option>
                                    <option value="DD.MM.YYYY">DD.MM.YYYY (18.08.2026)</option>
                                    <option value="DD/MM/YYYY HH:mm">DD/MM/YYYY HH:mm (18/08/2026 07:29)</option>
                                    <option value="YYYY/MM/DD">YYYY/MM/DD (2026/08/18)</option>
                                    <option value="YYYY-MM-DD">YYYY-MM-DD (2026-08-18)</option>
                                    <option value="HHmm">HHMM (0729 - No Colon)</option>
                                    <option value="custom">Custom Format Pattern...</option>
                                  </select>

                                  {isCustomFormat && (
                                    <input
                                      type="text"
                                      value={cfg.custom_date_format !== undefined ? cfg.custom_date_format : (cfg.date_format || "")}
                                      onChange={(e) => {
                                        const newCustom = e.target.value;
                                        updatePlaceholderConfig(ph, {
                                          date_format_mode: "custom",
                                          is_custom_date_format: true,
                                          custom_date_format: newCustom,
                                          date_format: newCustom,
                                        });
                                      }}
                                      placeholder="e.g. DD.MM.YYYY"
                                      className="w-full rounded-lg border p-1.5 text-xs font-mono font-semibold focus:outline-none focus:border-[#4cd34c]"
                                      style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                                    />
                                  )}
                                </div>
                              </div>
                            );
                          })()}


                          {/* Target token notice if starting with : */}
                          {ph.startsWith(":") && (
                            <div className="rounded-xl border p-2.5 text-xs bg-[#4cd34c]/10 border-[#4cd34c]/30 text-[#4cd34c] font-semibold space-y-1">
                              <div className="flex items-center gap-1.5 font-bold">
                                <span>⚡ Mapped Target Placeholder: {ph}</span>
                              </div>
                              <p className="text-[11px] opacity-90 font-normal">
                                This placeholder is automatically populated at runtime based on the Company Admin predefined mapping for the trigger placeholder. Support agents will not be required to enter this value manually.
                              </p>
                            </div>
                          )}

                          {/* Combobox & Conditional Mapping Configurator */}
                          {isCombobox && (
                            <div className="space-y-3">
                              <div>
                                <label className="text-[10px] block mb-1 font-bold text-[#4cd34c]">
                                  {ph.endsWith("?") ? "1-to-1 Mapped Target Token Name *" : "Mapped Target Token Name (Optional - Only if mapping to another token)"}
                                </label>
                                <input
                                  type="text"
                                  value={cfg.mapped_target !== undefined ? cfg.mapped_target : (ph.endsWith("?") ? `:${ph.replace(/\?$/, "")}` : "")}
                                  onChange={(e) => updatePlaceholderConfig(ph, { mapped_target: e.target.value })}
                                  placeholder={ph.endsWith("?") ? "e.g. :game" : "Leave blank for standalone dropdown (e.g. :game)"}
                                  className="w-full rounded-lg border p-1.5 text-xs font-mono font-semibold focus:outline-none focus:border-[#4cd34c]"
                                  style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                                />
                              </div>

                                {ph.endsWith("?") || (Boolean(cfg.mapped_target) && cfg.mapped_target.trim() !== "") ? (
                                <div>
                                  <label className="text-[10px] block mb-1 font-bold text-[#4cd34c] flex justify-between">
                                    <span>1-to-M Conditional Value Pairings (Trigger ➔ Mapped Target) *</span>
                                    <span className="text-[9px] opacity-80 text-[var(--text-muted)] font-normal">Format: Trigger {"=>"} Value OR Options List OR '' (Silenced)</span>
                                  </label>
                                  <textarea
                                    rows={5}
                                    value={
                                      cfg.mapping_raw !== undefined
                                        ? cfg.mapping_raw
                                        : (cfg.mapping
                                          ? Object.entries(cfg.mapping).map(([k, v]) => `${k} => ${Array.isArray(v) ? v.join(", ") : (v === "" ? "''" : v)}`).join("\n")
                                          : (Array.isArray(cfg.options) ? cfg.options.join(", ") : ""))
                                    }
                                    onChange={(e) => {
                                      const rawVal = e.target.value;
                                      const lines = rawVal.split("\n").map((l) => l.trim()).filter(Boolean);
                                      const options = [];
                                      const mapping = {};

                                      lines.forEach((line) => {
                                        if (line.includes("=>") || line.includes(":") || line.includes("->")) {
                                          const parts = line.split(/=>|:|-/);
                                          const k = parts[0]?.trim();
                                          let v = parts.slice(1).join("=>").replace(/^>/, "").trim();
                                          if ((v.startsWith("'") && v.endsWith("'")) || (v.startsWith('"') && v.endsWith('"'))) {
                                            v = v.slice(1, -1).trim();
                                          }
                                          if (k) {
                                            options.push(k);
                                            mapping[k] = v;
                                          }
                                        } else if (line.includes(",")) {
                                          line.split(",").forEach((item) => {
                                            const cleaned = item.trim();
                                            if (cleaned) options.push(cleaned);
                                          });
                                        } else {
                                          options.push(line);
                                        }
                                      });

                                      updatePlaceholderConfig(ph, {
                                        mapping_raw: rawVal,
                                        options_raw: options.join(", "),
                                        options,
                                        mapping,
                                      });
                                    }}
                                    placeholder={"e.g. 1-to-M & Silenced Mappings:\nProcessing => ''\nPending => Ecocash, Innbucks, Omari\nElephant => Big Game Slot"}
                                    className="w-full rounded-lg border p-2 text-xs font-mono leading-relaxed focus:outline-none focus:border-[#4cd34c]"
                                    style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                                  />
                                  {cfg.mapping && Object.keys(cfg.mapping).length > 0 ? (
                                    <div className="text-[10px] text-[#4cd34c] font-semibold mt-1">
                                      <EmojiText text="✓" /> {Object.keys(cfg.mapping).length} conditional pair(s) configured ({Object.entries(cfg.mapping).map(([k,v])=>`${k}➔"${v}"`).slice(0, 3).join(", ")}{Object.keys(cfg.mapping).length > 3 ? "..." : ""})
                                    </div>
                                  ) : null}
                                </div>
                              ) : (
                                <div>
                                  <label className="text-[10px] block mb-1 font-bold text-[#4cd34c]">
                                    Predefined Options (Comma Separated) *
                                  </label>
                                  <input
                                    type="text"
                                    value={cfg.options_raw !== undefined ? cfg.options_raw : (Array.isArray(cfg.options) ? cfg.options.join(", ") : "")}
                                    onChange={(e) => {
                                      const rawVal = e.target.value;
                                      const parsedArr = rawVal
                                        .split(",")
                                        .map((s) => s.trim())
                                        .filter(Boolean);
                                      updatePlaceholderConfig(ph, {
                                        options_raw: rawVal,
                                        options: parsedArr,
                                      });
                                    }}
                                    placeholder="e.g. EcoCash, Zipit, InnBucks, Bank Transfer"
                                    className="w-full rounded-lg border p-1.5 text-xs focus:outline-none focus:border-[#4cd34c]"
                                    style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                                  />
                                </div>
                              )}
                            </div>
                          )}

                          {/* Custom Default Input */}
                          {isCustomAuto && (
                            <div>
                              <label className="text-[10px] block mb-1 font-bold text-[#4cd34c]">
                                Custom Default Value
                              </label>
                              <input
                                type="text"
                                value={cfg.custom_default || ""}
                                onChange={(e) => updatePlaceholderConfig(ph, { custom_default: e.target.value })}
                                placeholder="Enter default fallback value..."
                                className="w-full rounded-lg border p-1.5 text-xs focus:outline-none focus:border-[#4cd34c]"
                                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                              />
                            </div>
                          )}

                          {/* Extractable Field & Auto-Fill Configurator */}
                          <ExtractableFieldEditor
                            ph={ph}
                            cfg={cfg}
                            extractedPlaceholders={extractedPlaceholders}
                            updatePlaceholderConfig={updatePlaceholderConfig}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-2 justify-end">
              {(editTplId || editTplName || editTplBody || editTplCat || editTplSubcat) ? (
                <button
                  type="button"
                  onClick={handleResetTemplateForm}
                  className="px-4 py-2 rounded-xl border text-sm font-medium transition hover:bg-[#b83838]/10 hover:border-[#b83838]/40 hover:text-[#ff6b6b] flex items-center gap-1.5"
                  style={{ borderColor: "var(--badge-border)", color: "var(--neutral-text)", backgroundColor: "var(--neutral-bg)" }}
                >
                  <img src="/refresh.png" alt="Reset" className="h-3.5 w-3.5 object-contain shrink-0" />
                  Reset Form
                </button>
              ) : null}
              <button
                type="submit"
                disabled={!editTplName || !editTplBody || saving}
                className="px-4 py-2 rounded-xl bg-[linear-gradient(135deg,#4cd34c_0%,#0f9b00_100%)] text-[#071007] text-sm font-semibold shadow-md disabled:opacity-50"
              >
                {saving ? "Saving..." : editTplId ? "Save Changes" : "Add Template"}
              </button>
            </div>
          </form>
        </div>

        {/* Live Template Search Option in Templates Management Center */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border shadow-sm backdrop-blur" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--field-bg)" }}>
          <div className="relative flex-1">
            <input
              type="text"
              value={adminTemplateSearch}
              onChange={(e) => setAdminTemplateSearch(e.target.value)}
              placeholder="🔍 Search all templates by name, category, subcategory, or text..."
              className="w-full rounded-xl border p-2.5 pr-10 text-xs font-medium outline-none transition focus:ring-2 focus:ring-[#4cd34c]"
              style={{ borderColor: "var(--field-border)", backgroundColor: "var(--panel-bg)", color: "var(--app-text)" }}
            />
            {adminTemplateSearch && (
              <button
                type="button"
                onClick={() => setAdminTemplateSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold hover:text-[#4cd34c] transition"
                style={{ color: "var(--text-muted)" }}
                title="Clear template search"
              >
                ✕
              </button>
            )}
          </div>
          {adminTemplateSearch.trim() && (
            <span className="text-xs font-semibold text-[#4cd34c] shrink-0 bg-[#4cd34c]/10 px-3 py-1.5 rounded-xl border border-[#4cd34c]/30">
              Filtering Templates
            </span>
          )}
        </div>

        {/* Batch Actions Bar for Template Selection */}
        {selectedTplIds.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border bg-[#b83838]/10 border-[#b83838]/30 shadow-md">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold" style={{ color: "var(--app-text)" }}>
                <EmojiText text="✓" /> {selectedTplIds.length} template{selectedTplIds.length === 1 ? "" : "s"} selected
              </span>
              <button
                type="button"
                onClick={() => {
                  const allIds = (templates || []).map((t) => t.id);
                  if (selectedTplIds.length === allIds.length) {
                    setSelectedTplIds([]);
                  } else {
                    setSelectedTplIds(allIds);
                  }
                }}
                className="px-2.5 py-1 rounded-xl border text-xs font-semibold transition hover:bg-[var(--neutral-bg)]"
                style={{ borderColor: "var(--badge-border)", color: "var(--neutral-text)" }}
              >
                {selectedTplIds.length === (templates || []).length ? "Deselect All" : "Select All"}
              </button>
            </div>

            <button
              type="button"
              onClick={async () => {
                if (window.confirm(`Are you sure you want to delete ${selectedTplIds.length} selected template(s)?`)) {
                  await handleBatchDeleteTemplates(selectedTplIds);
                  setSelectedTplIds([]);
                }
              }}
              className="px-4 py-1.5 rounded-xl bg-[#b83838] hover:bg-[#a12f2f] text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow"
            >
              Delete Selected ({selectedTplIds.length}) <EmojiText text="🗑️" />
            </button>
          </div>
        )}

        {/* Category Cards with Accordion Expansion & Horizontal Subcategory Navigation */}
        <div className="space-y-4">
          {(() => {
            const query = adminTemplateSearch.trim().toLowerCase();
            const isSearching = Boolean(query);

            const matchingCategoryGroups = (groupedAdminCategories || []).map((catGroup) => {
              const selectedSub = adminSubcatFilter[catGroup.categoryName] ?? "All";

              const filteredTemplates = catGroup.templates.filter((t) => {
                const matchesSub = selectedSub === "All" || (t.subcategory ?? "").trim() === selectedSub;
                if (!matchesSub) return false;
                if (!isSearching) return true;
                return (
                  (t.name || "").toLowerCase().includes(query) ||
                  (t.category || "").toLowerCase().includes(query) ||
                  (t.subcategory || "").toLowerCase().includes(query) ||
                  (t.body || "").toLowerCase().includes(query)
                );
              });

              const sortedFilteredTemplates = isSearching
                ? sortTemplatesBySearchRelevance(filteredTemplates, query)
                : filteredTemplates;

              return {
                ...catGroup,
                filteredTemplates: sortedFilteredTemplates,
                hasMatches: sortedFilteredTemplates.length > 0,
              };
            }).filter((catGroup) => !isSearching || catGroup.hasMatches);

            if (isSearching && matchingCategoryGroups.length === 0) {
              return (
                <div className="p-8 text-center rounded-2xl border" style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--text-muted)" }}>
                  <p className="text-sm font-semibold">No templates found matching "{adminTemplateSearch}"</p>
                  <p className="text-xs mt-1 opacity-70">Try searching with a different template title, category name, or key phrase.</p>
                </div>
              );
            }

            return matchingCategoryGroups.map((catGroup) => {
              const isExpanded = isSearching || Boolean(expandedAdminCats[catGroup.categoryName]);
              const selectedSub = adminSubcatFilter[catGroup.categoryName] ?? "All";
              const filteredTemplates = catGroup.filteredTemplates;

              return (
                <div
                  key={catGroup.categoryName}
                  className="rounded-2xl border shadow-md backdrop-blur transition-all overflow-hidden"
                  style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--field-bg)" }}
                >
                {/* Accordion Card Header */}
                <div
                  onClick={() =>
                    setExpandedAdminCats((prev) => ({
                      ...prev,
                      [catGroup.categoryName]: !isExpanded,
                    }))
                  }
                  className="p-4 flex items-center justify-between cursor-pointer hover:bg-[var(--neutral-bg)] transition select-none"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center">
                      {catGroup.categoryType === "tech_escalation" ? (
                        <img src="/Lightning.png" alt="Tech Escalation" className="h-5 w-5 object-contain" />
                      ) : (
                        <img src="/chat.png" alt="Customer Reply" className="h-5 w-5 object-contain" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-base" style={{ color: "var(--app-text)" }}>
                          {catGroup.categoryName}
                        </h4>
                        <span className="text-[10px] rounded-full border px-2 py-0.5 font-semibold" style={{ borderColor: "var(--badge-border)", color: "var(--badge-text)" }}>
                          {catGroup.categoryType === "tech_escalation" ? "Tech Escalation" : "Customer Reply"}
                        </span>
                      </div>
                      <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                        {catGroup.totalCount} template{catGroup.totalCount === 1 ? "" : "s"} • {catGroup.subcategories.length - 1} subcategor{catGroup.subcategories.length - 1 === 1 ? "y" : "ies"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const catTemplateIds = catGroup.templates.map((t) => t.id);
                        const allSelected = catTemplateIds.every((id) => selectedTplIds.includes(id));
                        if (allSelected) {
                          setSelectedTplIds((prev) => prev.filter((id) => !catTemplateIds.includes(id)));
                        } else {
                          setSelectedTplIds((prev) => Array.from(new Set([...prev, ...catTemplateIds])));
                        }
                      }}
                      className="text-[11px] px-2.5 py-1 rounded-xl border font-semibold hover:bg-[var(--neutral-bg)] transition select-none"
                      style={{ borderColor: "var(--badge-border)", color: "var(--neutral-text)" }}
                    >
                      {catGroup.templates.length > 0 && catGroup.templates.every((t) => selectedTplIds.includes(t.id)) ? "Deselect Cat." : "Select Cat."}
                    </button>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full border" style={{ borderColor: "var(--badge-border)", color: "var(--badge-text)" }}>
                      {catGroup.totalCount}
                    </span>
                    <span className={`transform transition-transform duration-200 text-sm ${isExpanded ? "rotate-180" : ""}`}>
                      ▼
                    </span>
                  </div>
                </div>

                {/* Vertically Expandable Body */}
                {isExpanded ? (
                  <div className="p-4 border-t space-y-4" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}>
                    {/* Horizontal Subcategory Navigation Pills */}
                    {catGroup.subcategories.length > 1 ? (
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: "var(--text-muted)" }}>
                          Subcategory Filter:
                        </div>
                        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
                          {catGroup.subcategories.map((sub) => {
                            const isSubActive = selectedSub === sub;
                            return (
                              <button
                                key={sub}
                                type="button"
                                onClick={() =>
                                  setAdminSubcatFilter((prev) => ({
                                    ...prev,
                                    [catGroup.categoryName]: sub,
                                  }))
                                }
                                className={`rounded-xl border px-3 py-1 text-xs font-medium shrink-0 transition ${isSubActive
                                  ? "bg-[#4cd34c] text-[#071007] font-bold border-[#4cd34c] shadow-sm"
                                  : "hover:bg-[var(--neutral-bg)] text-[var(--neutral-text)]"
                                  }`}
                                style={{ borderColor: isSubActive ? "#4cd34c" : "var(--badge-border)" }}
                              >
                                {sub}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    {/* Inner Templates List */}
                    <div className="space-y-3">
                      {filteredTemplates.length === 0 ? (
                        <p className="text-xs italic p-3 rounded-xl border text-center" style={{ borderColor: "var(--field-border)", color: "var(--text-muted)" }}>
                          No templates found under subcategory "{selectedSub}".
                        </p>
                      ) : (
                        filteredTemplates.map((t) => (
                          <div
                            key={t.id}
                            className={`rounded-2xl border p-4 flex items-center justify-between transition ${
                              selectedTplIds.includes(t.id)
                                ? "border-[#4cd34c] bg-[#4cd34c]/5 shadow-sm"
                                : "hover:border-[#4cd34c]/50"
                            }`}
                            style={{ borderColor: selectedTplIds.includes(t.id) ? "#4cd34c" : "var(--panel-border)", backgroundColor: "var(--field-bg)" }}
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={selectedTplIds.includes(t.id)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedTplIds((prev) => [...prev, t.id]);
                                  } else {
                                    setSelectedTplIds((prev) => prev.filter((id) => id !== t.id));
                                  }
                                }}
                                className="mt-1 h-4 w-4 rounded border-gray-400 accent-[#4cd34c] cursor-pointer shrink-0"
                              />
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-base">{t.name}</span>
                                  {t.subcategory ? (
                                    <span className="text-[10px] rounded-full border px-2 py-0.5 font-semibold" style={{ borderColor: "var(--badge-border)", color: "var(--badge-text)" }}>
                                      {t.subcategory}
                                    </span>
                                  ) : null}
                                </div>
                                <div className="text-xs mt-1 leading-relaxed whitespace-pre-wrap" style={{ color: "var(--text-muted)" }}>
                                  {t.body}
                                </div>
                              </div>
                            </div>

                            <div className="flex gap-2 shrink-0 ml-4">
                              <button
                                onClick={() => {
                                  handleEditTemplateClick(t);
                                  scrollToTemplateForm();
                                  setTimeout(() => {
                                    if (templateBodyRef.current) {
                                      templateBodyRef.current.focus();
                                      adjustTextareaHeight(templateBodyRef.current);
                                    }
                                  }, 50);
                                }}
                                className="px-3 py-1.5 rounded-xl border text-xs font-semibold transition hover:bg-[var(--neutral-bg)]"
                                style={{ borderColor: "var(--badge-border)" }}
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => handleDeleteTemplate(t.id)}
                                className="px-3 py-1.5 rounded-xl border text-xs font-semibold transition hover:bg-[#b83838]/20"
                                style={{ borderColor: "var(--error-border)", color: "var(--error-text)" }}
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          });
        })()}
        </div>
      </div>

      {/* SECTION 2: AGENT PROFILE CONTROL MANAGEMENT */}
      <div className="rounded-3xl border p-6 shadow-[var(--panel-shadow)] backdrop-blur space-y-6" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}>
        <h3 className="text-lg font-bold" style={{ color: "var(--app-text)" }}>
          2. Agent Profile Control
        </h3>

        {/* Create/Edit Agent Form */}
        <form onSubmit={handleCreateOrUpdateAgent} className="rounded-2xl border p-4 space-y-3" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--field-bg)" }}>
          <h4 className="text-xs uppercase font-semibold" style={{ color: "var(--text-muted)" }}>
            {editAgentId ? `Edit Agent Profile #${editAgentId}` : "Add New Agent Profile"}
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] block mb-1" style={{ color: "var(--text-muted)" }}>Agent Full Name (Agent):</label>
              <input
                value={editAgentFullName}
                onChange={(e) => setEditAgentFullName(e.target.value)}
                placeholder="e.g. Vuyolwenkosi Ndlovu"
                className="w-full rounded-xl border p-2.5 text-sm"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
              />
            </div>
            <div>
              <label className="text-[11px] block mb-1" style={{ color: "var(--text-muted)" }}>Display Name (Agent Name):</label>
              <input
                value={editAgentName}
                onChange={(e) => setEditAgentName(e.target.value)}
                placeholder="e.g. Vuyo"
                className="w-full rounded-xl border p-2.5 text-sm"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
              />
            </div>
            <div>
              <label className="text-[11px] block mb-1 flex justify-between" style={{ color: "var(--text-muted)" }}>
                <span>Agent Initials:</span>
                <span className="text-[10px] text-[#4cd34c]">Auto-generated</span>
              </label>
              <input
                value={editAgentInitials}
                onChange={(e) => {
                  setEditAgentInitials(e.target.value);
                  setUserCustomizedInitials(true);
                }}
                placeholder="e.g. VN"
                className="w-full rounded-xl border p-2.5 text-sm uppercase font-semibold"
                maxLength={4}
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
              />
            </div>
            <div className="md:col-span-3">
              <label className="flex items-center gap-2 text-sm cursor-pointer p-1">
                <input
                  type="checkbox"
                  checked={editAgentIsAdmin}
                  onChange={(e) => setEditAgentIsAdmin(e.target.checked)}
                  className="rounded accent-[#4cd34c] h-4 w-4"
                />
                <span>Grant System Admin Privileges</span>
              </label>
            </div>
          </div>

          <div className="flex gap-2 justify-end">
            {(editAgentId || editAgentFullName || editAgentName || editAgentInitials) ? (
              <button
                type="button"
                onClick={handleResetAgentForm}
                className="px-4 py-2 rounded-xl border text-sm font-medium transition hover:bg-[#b83838]/10 hover:border-[#b83838]/40 hover:text-[#ff6b6b] flex items-center gap-1.5"
                style={{ borderColor: "var(--badge-border)", color: "var(--neutral-text)", backgroundColor: "var(--neutral-bg)" }}
              >
                <img src="/refresh.png" alt="Reset" className="h-3.5 w-3.5 object-contain shrink-0" />
                Reset Form
              </button>
            ) : null}
            <button
              type="submit"
              disabled={!editAgentName || !editAgentInitials || saving}
              className="px-4 py-2 rounded-xl bg-[linear-gradient(135deg,#4cd34c_0%,#0f9b00_100%)] text-[#071007] text-sm font-semibold shadow-md disabled:opacity-50"
            >
              {saving ? "Saving..." : editAgentId ? "Save Agent Changes" : "Create Agent Profile"}
            </button>
          </div>
        </form>

        {/* Agent List */}
        <p className="text-xs text-[var(--text-muted)]">
          The order below is the order profiles appear on the Welcome screen. Use the arrows to move a profile up or down.
        </p>
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,21rem),1fr))]">
          {(agents || []).map((agent, index) => (
            <div key={agent.id} className="min-w-0 rounded-2xl border p-4 flex flex-col gap-3" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--field-bg)" }}>
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[linear-gradient(135deg,#32324a_0%,#11111e_100%)] text-sm font-bold text-[#4cd34c] border" style={{ borderColor: "var(--badge-border)" }}>
                  {agent.agent_initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm flex flex-wrap items-center gap-1.5">
                    <span>{agent.agent_name}</span>
                    {agent.is_active === false ? (
                      <span className="text-[10px] font-extrabold text-[#ff6b6b] bg-[#ff6b6b]/10 border border-[#ff6b6b]/30 px-2 py-0.5 rounded-full">
                        Deactivated
                      </span>
                    ) : (
                      <span className="text-[10px] font-extrabold text-[#4cd34c] bg-[#4cd34c]/10 border border-[#4cd34c]/30 px-2 py-0.5 rounded-full">
                        Active
                      </span>
                    )}
                  </div>
                  {agent.agent && agent.agent !== agent.agent_name ? (
                    <div className="text-xs text-[var(--text-muted)]">{agent.agent}</div>
                  ) : null}
                  <div className="text-[11px] text-[#4cd34c] mt-0.5">{agent.is_admin ? "System Admin" : "Support Agent"}</div>
                </div>
                {handleMoveAgent ? (
                  <div className="flex shrink-0 flex-col gap-1" aria-label={`Order of ${agent.agent_name}`}>
                    <button
                      type="button"
                      onClick={() => handleMoveAgent(agent.id, "up")}
                      disabled={index === 0 || isReordering}
                      className="h-6 w-7 rounded-lg border text-xs font-bold leading-none transition hover:bg-[#4cd34c]/10 disabled:cursor-not-allowed disabled:opacity-30"
                      style={{ borderColor: "var(--badge-border)" }}
                      title="Move up (appears earlier on the Welcome screen)"
                      aria-label={`Move ${agent.agent_name} up`}
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveAgent(agent.id, "down")}
                      disabled={index === (agents || []).length - 1 || isReordering}
                      className="h-6 w-7 rounded-lg border text-xs font-bold leading-none transition hover:bg-[#4cd34c]/10 disabled:cursor-not-allowed disabled:opacity-30"
                      style={{ borderColor: "var(--badge-border)" }}
                      title="Move down (appears later on the Welcome screen)"
                      aria-label={`Move ${agent.agent_name} down`}
                    >
                      ▼
                    </button>
                  </div>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 [&>button]:whitespace-nowrap">
                <button
                  onClick={() => handleEditAgentClick(agent)}
                  className="px-2.5 py-1.5 rounded-xl border text-xs font-semibold"
                  style={{ borderColor: "var(--badge-border)" }}
                >
                  Edit
                </button>
                {!agent.is_admin ? (
                  <button
                    onClick={() => handleResetAgentPin && handleResetAgentPin(agent.id)}
                    className="px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition hover:bg-[#f1c84b]/10"
                    style={{ borderColor: "#f1c84b66", color: "#f1c84b" }}
                    title="Reset PIN and require a new one at next sign-in"
                  >
                    Reset PIN
                  </button>
                ) : null}
                {agent.agent_initials === "SA" || agent.agent_name === "Sys_Admin" ? (
                  <button
                    disabled
                    className="px-2.5 py-1.5 rounded-xl border text-xs font-semibold opacity-50 cursor-not-allowed text-[#4cd34c] border-[#4cd34c]/30 bg-[#4cd34c]/10"
                    title="System Admin profile cannot be deactivated or deleted"
                  >
                    Protected 🛡️
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => handleToggleAgentActive && handleToggleAgentActive(agent.id)}
                      className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition ${
                        agent.is_active === false
                          ? "border-[#4cd34c]/40 text-[#4cd34c] hover:bg-[#4cd34c]/10"
                          : "border-[#f1c84b]/40 text-[#f1c84b] hover:bg-[#f1c84b]/10"
                      }`}
                      title={agent.is_active === false ? "Click to reactivate agent profile" : "Deactivate agent (removes from Welcome screen)"}
                    >
                      {agent.is_active === false ? (
                        "Activate"
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Icon src="/pause.png" fallback="⏸" className="h-3.5 w-3.5" /> Deactivate
                        </span>
                      )}
                    </button>
                    <button
                      onClick={() => handleDeleteAgent(agent.id)}
                      className="px-2.5 py-1.5 rounded-xl border text-xs font-semibold"
                      style={{ borderColor: "var(--error-border)", color: "var(--error-text)" }}
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 3: SYSTEM ADMIN SECURITY & PIN MANAGEMENT */}
      <div className="rounded-3xl border p-6 shadow-[var(--panel-shadow)] backdrop-blur space-y-4" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}>
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold" style={{ color: "var(--app-text)" }}>
              3. Profile Security & PIN Control
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              Update the 4-digit PIN required to sign in as your agent profile.
            </p>
          </div>
          <span className="text-xs uppercase font-bold text-[#f1c84b] bg-[#f1c84b]/10 border border-[#f1c84b]/30 px-3 py-1 rounded-full flex items-center gap-1.5">
            <img src="/lock.png" alt="Lock" className="h-3.5 w-3.5 shrink-0 object-contain" />
            PIN Protection Active
          </span>
        </div>

        <form onSubmit={handleChangeAdminPin} className="rounded-2xl border p-4 space-y-4" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--field-bg)" }}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-[11px] font-semibold block mb-1" style={{ color: "var(--text-muted)" }}>Current 4-Digit PIN:</label>
              <input
                type="password"
                maxLength={4}
                value={adminCurrentPin}
                onChange={(e) => setAdminCurrentPin(e.target.value)}
                placeholder="••••"
                className="w-full rounded-xl border p-2.5 text-sm font-mono tracking-widest text-center"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold block mb-1" style={{ color: "var(--text-muted)" }}>New 4-Digit PIN:</label>
              <input
                type="password"
                maxLength={4}
                value={adminNewPin}
                onChange={(e) => setAdminNewPin(e.target.value)}
                placeholder="Enter 4 digits"
                className="w-full rounded-xl border p-2.5 text-sm font-mono tracking-widest text-center"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold block mb-1" style={{ color: "var(--text-muted)" }}>Confirm New PIN:</label>
              <input
                type="password"
                maxLength={4}
                value={adminConfirmPin}
                onChange={(e) => setAdminConfirmPin(e.target.value)}
                placeholder="Repeat 4 digits"
                className="w-full rounded-xl border p-2.5 text-sm font-mono tracking-widest text-center"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
              />
            </div>
          </div>

          {pinSuccessMsg ? (
            <div className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold text-[#4cd34c] border-[#4cd34c]/40 bg-[#4cd34c]/10">
              <span><EmojiText text={pinSuccessMsg} /></span>
              <button
                type="button"
                onClick={() => setPinSuccessMsg?.("")}
                className="ml-2 font-bold opacity-70 hover:opacity-100 transition"
                title="Dismiss message"
              >
                ✕
              </button>
            </div>
          ) : null}

          {pinErrorMsg ? (
            <div
              className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold"
              style={{ borderColor: "var(--error-border)", backgroundColor: "var(--error-bg)", color: "var(--error-text)" }}
            >
              <span>{pinErrorMsg}</span>
              <button
                type="button"
                onClick={() => setPinErrorMsg?.("")}
                className="ml-2 font-bold opacity-70 hover:opacity-100 transition"
                title="Dismiss error"
              >
                ✕
              </button>
            </div>
          ) : null}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!adminCurrentPin || !adminNewPin || !adminConfirmPin || saving}
              className="px-5 py-2.5 rounded-xl bg-[linear-gradient(135deg,#4cd34c_0%,#0f9b00_100%)] text-[#071007] text-sm font-semibold shadow-md disabled:opacity-50 transition hover:opacity-90"
            >
              {saving ? "Updating..." : "Update Profile PIN"}
            </button>
          </div>
        </form>
      </div>

      {/* SECTION 4: PRESET CUSTOMER SUPPORT PHRASES MANAGEMENT */}
      <div className="rounded-3xl border p-6 shadow-[var(--panel-shadow)] backdrop-blur space-y-6" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}>
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2" style={{ color: "var(--app-text)" }}>
              <img src="/globe.png" alt="Globe" className="h-5 w-5 shrink-0 object-contain" />
              4. Preset Customer Support Phrases Control
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              Configure quick preset phrases displayed on the English ⇄ Shona / Ndebele Translation Center.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetPresetDefaults}
            className="px-3 py-1.5 rounded-xl border text-xs font-semibold hover:opacity-90 flex items-center gap-1.5 transition"
            style={{ borderColor: "var(--badge-border)", color: "var(--neutral-text)", backgroundColor: "var(--neutral-bg)" }}
          >
            <img src="/refresh.png" alt="Refresh" className="h-3.5 w-3.5 object-contain shrink-0" />
            Reset Default Presets
          </button>
        </div>

        {/* Add/Edit Preset Form */}
        <form onSubmit={handleSavePreset} className="rounded-2xl border p-4 space-y-4" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--field-bg)" }}>
          <h4 className="text-xs uppercase font-semibold text-[#4cd34c]">
            {editPresetIndex !== null ? `Edit Preset Phrase #${editPresetIndex + 1}` : "Add New Preset Phrase"}
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="text-[11px] block mb-1" style={{ color: "var(--text-muted)" }}>Badge / Label *:</label>
              <input
                value={presetLabel}
                onChange={(e) => setPresetLabel(e.target.value)}
                placeholder="e.g. Request Account no."
                className="w-full rounded-xl border p-2.5 text-sm font-medium"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                required
              />
            </div>
            <div>
              <label className="text-[11px] block mb-1" style={{ color: "var(--text-muted)" }}>English Phrase *:</label>
              <textarea
                value={presetEn}
                onChange={(e) => setPresetEn(e.target.value)}
                placeholder="e.g. Please provide your registered account number."
                rows={3}
                className="w-full resize-y rounded-xl border p-2.5 text-sm font-medium outline-none transition focus:ring-2 focus:ring-[#4cd34c]"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                required
              />
            </div>
            <div>
              <label className="text-[11px] block mb-1" style={{ color: "var(--text-muted)" }}>Shona Translation *:</label>
              <textarea
                value={presetSn}
                onChange={(e) => setPresetSn(e.target.value)}
                placeholder="e.g. Ndapota ipai nhamba yenhoroondo yemubhadharo."
                rows={3}
                className="w-full resize-y rounded-xl border p-2.5 text-sm font-medium outline-none transition focus:ring-2 focus:ring-[#4cd34c]"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                required
              />
            </div>
            <div>
              <label className="text-[11px] block mb-1" style={{ color: "var(--text-muted)" }}>IsiNdebele Translation:</label>
              <textarea
                value={presetNd}
                onChange={(e) => setPresetNd(e.target.value)}
                placeholder="e.g. Cela unikeze inombolo yakho..."
                rows={3}
                className="w-full resize-y rounded-xl border p-2.5 text-sm font-medium outline-none transition focus:ring-2 focus:ring-[#4cd34c]"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
              />
            </div>
          </div>

          <div className="flex gap-2 justify-end">
            {(editPresetIndex !== null || presetLabel || presetEn || presetSn || presetNd) && (
              <button
                type="button"
                onClick={() => {
                  setEditPresetIndex(null);
                  setPresetLabel("");
                  setPresetEn("");
                  setPresetSn("");
                  setPresetNd("");
                }}
                className="px-4 py-2 rounded-xl border text-sm font-medium transition"
                style={{ borderColor: "var(--badge-border)", color: "var(--neutral-text)", backgroundColor: "var(--neutral-bg)" }}
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={!presetLabel.trim() || !presetEn.trim() || !presetSn.trim()}
              className="px-5 py-2 rounded-xl bg-[linear-gradient(135deg,#4cd34c_0%,#0f9b00_100%)] text-[#071007] text-sm font-semibold shadow-md disabled:opacity-50"
            >
              {editPresetIndex !== null ? "Update Preset Phrase" : "Add Preset Phrase"}
            </button>
          </div>
        </form>

        {/* Existing Preset Phrases Cards */}
        <div className="space-y-3">
          <label className="text-xs font-semibold uppercase tracking-wider block" style={{ color: "var(--text-muted)" }}>
            Active Preset Phrases ({presetList.length}):
          </label>
          <div className="grid grid-cols-1 gap-3">
            {presetList.map((preset, idx) => (
              <div
                key={idx}
                className="rounded-2xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 transition"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)" }}
              >
                <div className="space-y-1">
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full border border-[#4cd34c]/40 bg-[#4cd34c]/10 text-[#4cd34c] uppercase">
                    {preset.label}
                  </span>
                  <p className="text-xs font-semibold" style={{ color: "var(--app-text)" }}>
                    🇬🇧 <span className="opacity-90">{preset.en}</span>
                  </p>
                  <p className="text-xs font-semibold text-[#4cd34c]">
                    🇿🇼 (SN) <span>{preset.sn}</span>
                  </p>
                  {preset.nd && (
                    <p className="text-xs font-semibold text-[#4cd34c]">
                      🇿🇼 (ND) <span>{preset.nd}</span>
                    </p>
                  )}
                </div>

                <div className="flex gap-2 self-end md:self-center shrink-0">
                  <button
                    type="button"
                    onClick={() => handleEditPresetClick(preset, idx)}
                    className="px-3 py-1.5 rounded-xl border text-xs font-semibold transition hover:bg-[var(--neutral-bg)]"
                    style={{ borderColor: "var(--badge-border)" }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePreset(idx)}
                    className="px-3 py-1.5 rounded-xl border text-xs font-semibold transition hover:bg-[#b83838]/20"
                    style={{ borderColor: "var(--error-border)", color: "var(--error-text)" }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* SECTION 5: SHIFT ISSUE REGISTER (SIR) CONTROL */}
      <div
        className="rounded-3xl border p-6 shadow-[var(--panel-shadow)] backdrop-blur space-y-8"
        style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}
      >
        <div className="border-b pb-4" style={{ borderColor: "var(--panel-border)" }}>
          <h3 className="text-lg font-bold flex items-center gap-2.5" style={{ color: "var(--app-text)" }}>
            <img src="/clipboard.png" alt="Register" className="h-6 w-6 shrink-0 object-contain" />
            5. Shift Issue Register (SIR) Company Control
          </h3>
          <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
            Define custom shift hours (including overnight shifts) and predefine escalation target options for support agents.
          </p>
        </div>

        {!sirState?.configReady && (
          <p role="status" className="text-sm text-amber-500">
            {sirState?.offline ? "Offline. Shift and target editing will resume when the server reconnects." : sirState?.loading ? "Loading company settings…" : (
              <>Shifts and targets could not be verified. Editing is disabled until you reconnect.{" "}
                <button type="button" className="underline" onClick={sirState?.loadSirData}>Retry</button>
              </>
            )}
          </p>
        )}
        <fieldset disabled={!sirState?.configReady} className="min-w-0 space-y-4 disabled:opacity-60">
        {/* SUBSECTION A: SHIFT DEFINITIONS */}
        <div className="space-y-4">
          <h4 className="text-sm font-bold uppercase tracking-wider text-[#4cd34c]">
            A. Shift Hours & Naming Control ({shifts.length})
          </h4>

          <form onSubmit={handleSaveShiftForm} className="rounded-2xl border p-4 space-y-4" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--field-bg)" }}>
            <span className="text-xs uppercase font-semibold text-sky-400 block">
              {editShiftId ? `Edit Shift Definition #${editShiftId}` : "Create New Shift Definition"}
            </span>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="text-[11px] block mb-1 font-bold" style={{ color: "var(--text-muted)" }}>
                  Shift Name *
                </label>
                <input
                  type="text"
                  required
                  value={shiftName}
                  onChange={(e) => setShiftName(e.target.value)}
                  placeholder="e.g. Graveyard Night Shift"
                  className="w-full rounded-xl border p-2.5 text-sm font-medium"
                  style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                />
              </div>

              <div>
                <label className="text-[11px] block mb-1 font-bold" style={{ color: "var(--text-muted)" }}>
                  Start Time *
                </label>
                <input
                  type="time"
                  required
                  value={shiftStart}
                  onChange={(e) => setShiftStart(e.target.value)}
                  className="w-full rounded-xl border p-2.5 text-sm font-medium"
                  style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                />
              </div>

              <div>
                <label className="text-[11px] block mb-1 font-bold" style={{ color: "var(--text-muted)" }}>
                  End Time (Supports Overnight) *
                </label>
                <input
                  type="time"
                  required
                  value={shiftEnd}
                  onChange={(e) => setShiftEnd(e.target.value)}
                  className="w-full rounded-xl border p-2.5 text-sm font-medium"
                  style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              {editShiftId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditShiftId(null);
                    setShiftName("");
                    setShiftStart("07:00");
                    setShiftEnd("15:00");
                  }}
                  className="px-4 py-2 rounded-xl border text-xs font-semibold hover:opacity-80"
                  style={{ borderColor: "var(--badge-border)" }}
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={!shiftName.trim()}
                className="px-5 py-2 rounded-xl bg-[linear-gradient(135deg,#4cd34c_0%,#0f9b00_100%)] text-[#071007] text-xs font-bold shadow-md disabled:opacity-50"
              >
                {editShiftId ? "Update Shift" : "Add Shift Definition"}
              </button>
            </div>
          </form>

          {/* Active Shift List */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {shifts.map((s) => (
              <div
                key={s.id}
                className="rounded-2xl border p-4 flex flex-col justify-between gap-3 shadow-sm"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)" }}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <strong className="text-sm" style={{ color: "var(--app-text)" }}>
                      {s.name}
                    </strong>
                    <span className="text-[10px] uppercase font-bold text-[#4cd34c] bg-[#4cd34c]/10 border border-[#4cd34c]/30 px-2 py-0.5 rounded-full">
                      Active
                    </span>
                  </div>
                  <p className="text-xs mt-1 font-mono font-medium" style={{ color: "var(--text-muted)" }}>
                    ⏰ {s.start_time} ➔ {s.end_time}
                  </p>
                </div>

                <div className="flex gap-2 justify-end pt-2 border-t" style={{ borderColor: "var(--panel-border)" }}>
                  <button
                    type="button"
                    onClick={() => handleEditShiftClick(s)}
                    className="px-3 py-1 rounded-xl border text-xs font-semibold hover:opacity-80"
                    style={{ borderColor: "var(--badge-border)" }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteShift(s.id)}
                    className="px-3 py-1 rounded-xl border text-xs font-semibold hover:bg-[#ff6b6b]/20"
                    style={{ borderColor: "var(--error-border)", color: "var(--error-text)" }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* SUBSECTION B: ESCALATION TARGETS */}
        <div className="space-y-4 pt-4 border-t" style={{ borderColor: "var(--panel-border)" }}>
          <h4 className="text-sm font-bold uppercase tracking-wider text-[#4cd34c]">
            B. Predefined Escalation Targets Control ({escalationTargets.length})
          </h4>

          <form onSubmit={handleAddTargetSubmit} className="flex gap-3 items-center">
            <input
              type="text"
              required
              value={newTargetName}
              onChange={(e) => setNewTargetName(e.target.value)}
              placeholder="e.g. Technical Team / Risk Team"
              className="flex-1 rounded-xl border p-2.5 text-sm font-medium"
              style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
            />
            <button
              type="submit"
              disabled={!newTargetName.trim()}
              className="px-5 py-2.5 rounded-xl bg-[linear-gradient(135deg,#4cd34c_0%,#0f9b00_100%)] text-[#071007] text-xs font-bold shadow-md disabled:opacity-50 whitespace-nowrap"
            >
              + Add Escalation Target
            </button>
          </form>

          <div className="flex flex-wrap gap-2.5">
            {escalationTargets.map((t) => (
              <div
                key={t.id}
                className="flex items-center gap-2 rounded-2xl border px-3.5 py-1.5 text-xs font-semibold shadow-sm"
                style={{ borderColor: "var(--badge-border)", backgroundColor: "var(--field-bg)" }}
              >
                <span style={{ color: "var(--app-text)" }}>{t.name}</span>
                <button
                  type="button"
                  onClick={() => handleDeleteTarget(t.id)}
                  className="ml-1 text-xs font-bold text-[#ff6b6b] hover:opacity-100 opacity-70"
                  title="Remove target"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>

        </fieldset>

        {/* SUBSECTION C: ORGANIZATION REPORTING SETTINGS (REPORTING WEEK START) */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-sm font-bold uppercase tracking-wider text-[#4cd34c]">
              C. Organization Reporting Settings
            </h4>
            <span className="text-xs font-bold text-[#4cd34c] bg-[#4cd34c]/10 border border-[#4cd34c]/30 px-2.5 py-1 rounded-full">
              Organization Setting
            </span>
          </div>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Configure Company SIR Reporting Period & Week Cycle
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              localStorage.setItem("REA_COMPANY_WEEK_START", companyWeekStart);
              alert(`Saved Reporting Week Start day: ${companyWeekStart}`);
            }}
            className="space-y-5"
          >
            {/* COMPANY LOGO BRANDING UPLOAD */}
            <div className="p-4 rounded-2xl border space-y-3" style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)" }}>
              <label className="text-xs font-bold block text-[#4cd34c]">
                Company Branding Logo (PNG / JPEG)
              </label>

              {companyLogo ? (
                <div className="flex items-center gap-4">
                  <div className="p-2 rounded-xl border bg-white/5 shrink-0" style={{ borderColor: "var(--field-border)" }}>
                    <img src={companyLogo} alt="Company Logo" className="h-12 w-auto max-w-[140px] object-contain" />
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-[#4cd34c] block"><EmojiText text="✓" /> Logo active on PDF exports</span>
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="px-3 py-1 rounded-lg border text-[11px] font-bold text-red-400 hover:bg-red-500/10 transition"
                      style={{ borderColor: "var(--field-border)" }}
                    >
                      Remove Logo
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="block w-full text-xs text-[var(--text-muted)] file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#4cd34c]/20 file:text-[#4cd34c] hover:file:bg-[#4cd34c]/30 cursor-pointer"
                  />
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Upload your official organization logo to automatically brand generated SIR Management PDF Reports.
                  </p>
                </div>
              )}
            </div>

            <div>
              <label className="text-xs font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                Reporting Week Starts On *
              </label>
              <select
                value={companyWeekStart}
                onChange={(e) => setCompanyWeekStart(e.target.value)}
                className="w-full md:w-64 rounded-xl border p-2.5 text-xs font-bold focus:outline-none focus:border-[#4cd34c]"
                style={{ borderColor: "var(--field-border)", backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
              >
                <option value="Monday">Monday (Mon ➔ Sun)</option>
                <option value="Sunday">Sunday (Sun ➔ Sat)</option>
                <option value="Saturday">Saturday (Sat ➔ Fri)</option>
                <option value="Friday">Friday (Fri ➔ Thu)</option>
                <option value="Thursday">Thursday (Thu ➔ Wed)</option>
                <option value="Wednesday">Wednesday (Wed ➔ Tue)</option>
                <option value="Tuesday">Tuesday (Tue ➔ Mon)</option>
              </select>
              <p className="text-[11px] mt-1.5 font-medium" style={{ color: "var(--text-muted)" }}>
                Defines your organization's standard operational weekly reporting cycle for SIR exports & executive dashboards.
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-[linear-gradient(135deg,#4cd34c_0%,#0f9b00_100%)] text-[#071007] text-xs font-bold shadow-md transition hover:scale-105"
              >
                Save Reporting Settings
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* SECTION 7: REUSABLE INFORMATION & TEMPLATE MIGRATION TOOL */}
      <div className="rounded-3xl border p-6 shadow-[var(--panel-shadow)] backdrop-blur space-y-6" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4" style={{ borderColor: "var(--panel-border)" }}>
          <div>
            <h3 className="text-lg font-bold" style={{ color: "var(--app-text)" }}>
              7. Reusable Information & Global Template Variables
            </h3>
            <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
              Centrally manage shared information & migrate existing hard-coded template contact data.
            </p>
          </div>
          <button
            onClick={handleOpenAddVariable}
            className="px-4 py-2 rounded-xl bg-[linear-gradient(135deg,#4cd34c_0%,#0f9b00_100%)] text-[#071007] text-xs font-bold shadow-md transition hover:scale-105 flex items-center gap-1.5 w-fit"
          >
            + Add Reusable Information
          </button>
        </div>

        {/* SUBSECTION A: REUSABLE INFORMATION CENTRAL */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="text"
              value={varSearch}
              onChange={(e) => setVarSearch(e.target.value)}
              placeholder="Search reusable variables by name, key, value, or category..."
              className="w-full max-w-sm rounded-xl border p-2.5 text-xs font-medium outline-none focus:border-[#4cd34c]"
              style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
            />
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              Total Variables: {filteredGlobalVars.length}
            </span>
          </div>

          {filteredGlobalVars.length === 0 ? (
            <div className="p-8 text-center rounded-2xl border text-xs font-medium text-[var(--text-muted)] bg-[var(--field-bg)] border-[var(--field-border)]">
              No reusable information variables found. Click "+ Add Reusable Information" to create one.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredGlobalVars.map((v) => (
                <div
                  key={v.id}
                  className="rounded-2xl border p-4 flex flex-col justify-between space-y-3 transition bg-[var(--field-bg)] shadow-sm hover:border-[#4cd34c]/50"
                  style={{ borderColor: "var(--field-border)" }}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold" style={{ color: "var(--app-text)" }}>
                        {v.name}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-[var(--neutral-bg)] text-[#4cd34c] border border-[#4cd34c]/30 font-semibold">
                          {"{" + v.key + "}"}
                        </span>
                        {v.is_active !== false ? (
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-green-500/10 text-green-400 border border-green-500/30">
                            Active <EmojiText text="✓" />
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30">
                            Inactive <EmojiText text="⏸" />
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl border bg-[var(--panel-bg)] space-y-1" style={{ borderColor: "var(--field-border)" }}>
                      <span className="text-[10px] uppercase font-bold text-[var(--text-muted)] block">Value</span>
                      <p className="text-xs font-mono font-semibold break-all" style={{ color: "var(--app-text)" }}>
                        "{v.value}"
                      </p>
                    </div>

                    {v.description && (
                      <p className="text-[11px] text-[var(--text-muted)] italic">
                        {v.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: "var(--panel-border)" }}>
                    <button
                      type="button"
                      onClick={() => handleViewUsage(v)}
                      className="text-xs font-semibold text-[#4cd34c] hover:underline flex items-center gap-1"
                    >
                      <span>🔗</span>
                      <span>View Template Usage</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleVariableActive(v)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                          v.is_active !== false
                            ? "bg-amber-500/10 border-amber-500/30 text-amber-400"
                            : "bg-green-500/10 border-green-500/30 text-green-400"
                        }`}
                      >
                        {v.is_active !== false ? "Deactivate" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditVariableClick(v)}
                        className="px-2.5 py-1 rounded-lg border text-xs font-semibold hover:bg-[var(--neutral-bg)] transition"
                        style={{ borderColor: "var(--badge-border)", color: "var(--app-text)" }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteVariableClick(v)}
                        className="px-2.5 py-1 rounded-lg border text-xs font-semibold hover:bg-red-500/10 transition"
                        style={{ borderColor: "var(--error-border)", color: "var(--error-text)" }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* SUBSECTION B: CONVERT EXISTING INFORMATION (TEMPLATE MIGRATION TOOL) */}
        <div className="pt-6 border-t space-y-4" style={{ borderColor: "var(--field-border)" }}>
          <div>
            <h4 className="text-sm font-bold text-[#4cd34c] flex items-center gap-2">
              <img src="/refresh.png" alt="" className="h-4 w-4 shrink-0 object-contain" />
              <span>Convert Existing Information (Template Migration Tool)</span>
            </h4>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Find repeated hard-coded text across customer templates (e.g. old WhatsApp contact numbers) and convert them to reusable variables with preview before applying.
            </p>
          </div>

          <form onSubmit={handleSearchMigration} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              required
              value={migrationSearchText}
              onChange={(e) => setMigrationSearchText(e.target.value)}
              placeholder='Search exact string across templates e.g. "+263 77 123 4567" or "WhatsApp"'
              className="flex-1 rounded-xl border p-2.5 text-xs font-mono outline-none focus:border-[#4cd34c]"
              style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
            />
            <button
              type="submit"
              disabled={isSearchingMigration || !migrationSearchText.trim()}
              className="px-5 py-2.5 rounded-xl bg-[linear-gradient(135deg,#4cd34c_0%,#0f9b00_100%)] text-[#071007] text-xs font-bold shadow-md transition disabled:opacity-50 whitespace-nowrap"
            >
              <EmojiText text={isSearchingMigration ? "Searching..." : "🔍 Search Templates"} />
            </button>
            {(migrationSearchText || migrationSearchResults) ? (
              <button
                type="button"
                onClick={handleResetMigration}
                className="px-4 py-2.5 rounded-xl border text-xs font-semibold transition hover:bg-[#b83838]/10 hover:border-[#b83838]/40 flex items-center justify-center gap-1.5 whitespace-nowrap"
                style={{ borderColor: "var(--badge-border)", color: "var(--neutral-text)", backgroundColor: "var(--neutral-bg)" }}
                title="Clear the search, results and replacement"
              >
                <img src="/refresh.png" alt="" className="h-3.5 w-3.5 object-contain shrink-0" />
                Reset
              </button>
            ) : null}
          </form>

          {/* Migration Search Results */}
          {migrationSearchResults && (
            <div className="p-4 rounded-2xl border space-y-4 bg-[var(--field-bg)] border-[var(--field-border)]">
              <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: "var(--panel-border)" }}>
                <span className="text-xs font-bold text-[#4cd34c]">
                  Search Results for "{migrationSearchResults.query}": {migrationSearchResults.total_templates} matching template(s)
                </span>
                {migrationSearchResults.matches?.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedTemplateIdsForMigration.length === migrationSearchResults.matches.length) {
                        setSelectedTemplateIdsForMigration([]);
                      } else {
                        setSelectedTemplateIdsForMigration(migrationSearchResults.matches.map((m) => m.id));
                      }
                    }}
                    className="text-xs font-semibold text-[var(--text-muted)] hover:text-[#4cd34c]"
                  >
                    {selectedTemplateIdsForMigration.length === migrationSearchResults.matches.length ? "Deselect All" : "Select All"}
                  </button>
                )}
              </div>

              {migrationSearchResults.matches?.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] italic text-center py-4">
                  No templates found containing "{migrationSearchResults.query}".
                </p>
              ) : (
                <div className="space-y-4">
                  {/* Matching Templates Checkbox List */}
                  <div className="max-h-60 overflow-y-auto space-y-2 border rounded-xl p-3 bg-[var(--panel-bg)]" style={{ borderColor: "var(--field-border)" }}>
                    {migrationSearchResults.matches.map((m) => {
                      const isChecked = selectedTemplateIdsForMigration.includes(m.id);
                      return (
                        <label
                          key={m.id}
                          className="flex items-start gap-3 p-2 rounded-lg hover:bg-[var(--neutral-bg)] cursor-pointer text-xs transition"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {
                              if (isChecked) {
                                setSelectedTemplateIdsForMigration((prev) => prev.filter((id) => id !== m.id));
                              } else {
                                setSelectedTemplateIdsForMigration((prev) => [...prev, m.id]);
                              }
                            }}
                            className="mt-0.5 h-4 w-4 rounded accent-[#4cd34c]"
                          />
                          <div className="flex-1 space-y-0.5">
                            <span className="font-bold block" style={{ color: "var(--app-text)" }}>
                              {m.name} <span className="text-[10px] text-[var(--text-muted)] font-normal">({m.category || m.category_type})</span>
                            </span>
                            <p className="font-mono text-[11px] text-[var(--text-muted)] line-clamp-2">
                              {m.body}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  {/* Replacement Target Config */}
                  <div className="flex flex-col sm:flex-row items-end gap-3 pt-2">
                    <div className="flex-1 space-y-1 w-full">
                      <label className="text-[11px] font-bold block text-[var(--text-muted)]">
                        Select Target Variable or Enter Replacement Phrase:
                      </label>
                      <div className="flex gap-2">
                        <select
                          value={migrationTargetKey}
                          onChange={(e) => {
                            const key = e.target.value;
                            setMigrationTargetKey(key);
                            if (key) setMigrationReplaceText(`{${key}}`);
                          }}
                          className="rounded-xl border p-2 text-xs font-semibold outline-none"
                          style={{ borderColor: "var(--field-border)", backgroundColor: "var(--panel-bg)", color: "var(--app-text)" }}
                        >
                          <option value="">Custom Replacement</option>
                          {globalVarsList.map((v) => (
                            <option key={v.id} value={v.key}>
                              {"{" + v.key + "}"} ({v.name})
                            </option>
                          ))}
                        </select>

                        <input
                          type="text"
                          required
                          value={migrationReplaceText}
                          onChange={(e) => setMigrationReplaceText(e.target.value)}
                          placeholder="e.g. {live_chat} or Contact us via {live_chat}"
                          className="flex-1 rounded-xl border p-2 text-xs font-mono outline-none"
                          style={{ borderColor: "var(--field-border)", backgroundColor: "var(--panel-bg)", color: "var(--app-text)" }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handlePreviewMigration}
                      disabled={selectedTemplateIdsForMigration.length === 0 || !migrationReplaceText.trim()}
                      className="px-5 py-2.5 rounded-xl bg-[#4cd34c]/20 hover:bg-[#4cd34c]/30 text-[#4cd34c] border border-[#4cd34c]/40 font-bold text-xs transition disabled:opacity-50 whitespace-nowrap"
                    >
                      👁️ Preview Changes ({selectedTemplateIdsForMigration.length})
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* SECTION 8: SMART EXTRACTOR RULES */}
      <div
        className="rounded-3xl border p-6 shadow-[var(--panel-shadow)] backdrop-blur transition-all"
        style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}
      >
        <SmartExtractorRuleManager companyId={companyId} showToast={showToast} />
      </div>

      {/* MODAL 1: ADD / EDIT GLOBAL VARIABLE */}
      {showVarModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-fadeIn">
          <div
            className="w-full max-w-lg rounded-3xl border p-6 shadow-2xl space-y-5"
            style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)", color: "var(--app-text)" }}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "var(--field-border)" }}>
              <h3 className="text-base font-bold text-[#4cd34c]">
                {editVarId ? "Edit Reusable Information" : "Create Reusable Information"}
              </h3>
              <button onClick={() => setShowVarModal(false)} className="text-xs text-[var(--text-muted)] hover:text-white">
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveVariable} className="space-y-4">
              <div>
                <label className="text-xs font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                  Variable Name *
                </label>
                <input
                  type="text"
                  required
                  value={varName}
                  onChange={(e) => handleVarNameChange(e.target.value)}
                  placeholder="e.g. Live Chat"
                  className="w-full rounded-xl border p-2.5 text-xs font-semibold outline-none focus:border-[#4cd34c]"
                  style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                />
              </div>

              <div>
                <label className="text-xs font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                  Variable Key (Placeholder string) *
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-mono font-bold text-[#4cd34c]">{"{"}</span>
                  <input
                    type="text"
                    required
                    value={varKey}
                    onChange={(e) => setVarKey(e.target.value.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, ""))}
                    placeholder="live_chat"
                    className="flex-1 rounded-xl border p-2.5 text-xs font-mono font-semibold outline-none focus:border-[#4cd34c]"
                    style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                  />
                  <span className="text-sm font-mono font-bold text-[#4cd34c]">{"}"}</span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mt-1">
                  Placeholder key used in templates. Must be lowercase letters, numbers, or underscores.
                </p>
              </div>

              <div>
                <label className="text-xs font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                  Centralized Value *
                </label>
                <textarea
                  rows={2}
                  required
                  value={varValue}
                  onChange={(e) => setVarValue(e.target.value)}
                  placeholder="e.g. Live Chat"
                  className="w-full rounded-xl border p-2.5 text-xs font-mono outline-none focus:border-[#4cd34c]"
                  style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                />
                <p className="text-[11px] text-[var(--text-muted)] mt-1">
                  Value that will automatically resolve wherever {"{" + (varKey || "key") + "}"} is referenced.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                    Category
                  </label>
                  <input
                    type="text"
                    value={varCategory}
                    onChange={(e) => setVarCategory(e.target.value)}
                    placeholder="e.g. Contact Information"
                    className="w-full rounded-xl border p-2.5 text-xs font-semibold outline-none"
                    style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                  />
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                    Value Type
                  </label>
                  <select
                    value={varValueType}
                    onChange={(e) => setVarValueType(e.target.value)}
                    className="w-full rounded-xl border p-2.5 text-xs font-bold outline-none"
                    style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                  >
                    <option value="text">Plain Text</option>
                    <option value="phone">Phone Number</option>
                    <option value="email">Email Address</option>
                    <option value="url">Website URL</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={varDescription}
                  onChange={(e) => setVarDescription(e.target.value)}
                  placeholder="Internal note explaining what this variable is used for"
                  className="w-full rounded-xl border p-2.5 text-xs outline-none"
                  style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="varActive"
                  checked={varIsActive}
                  onChange={(e) => setVarIsActive(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#4cd34c]"
                />
                <label htmlFor="varActive" className="text-xs font-bold cursor-pointer">
                  Active Status
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t" style={{ borderColor: "var(--field-border)" }}>
                <button
                  type="button"
                  onClick={() => setShowVarModal(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--neutral-bg)] text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[linear-gradient(135deg,#4cd34c_0%,#0f9b00_100%)] text-[#071007] text-xs font-bold shadow-md"
                >
                  Save Variable
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: USAGE DETAILS MODAL */}
      {showUsageModal && usageDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-fadeIn">
          <div
            className="w-full max-w-lg rounded-3xl border p-6 shadow-2xl space-y-4"
            style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)", color: "var(--app-text)" }}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "var(--field-border)" }}>
              <div>
                <h3 className="text-base font-bold text-[#4cd34c]">
                  Variable Usage Details
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Templates referencing {"{" + usageDetails.key + "}"} ({usageDetails.usage_count} templates)
                </p>
              </div>
              <button onClick={() => setShowUsageModal(false)} className="text-xs text-[var(--text-muted)] hover:text-white">
                ✕
              </button>
            </div>

            {usageDetails.templates.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] italic text-center py-6">
                This variable is not currently referenced in any template.
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2">
                {usageDetails.templates.map((t) => (
                  <div
                    key={t.id}
                    className="p-3 rounded-2xl border space-y-1 bg-[var(--field-bg)] border-[var(--field-border)]"
                  >
                    <span className="text-xs font-bold block" style={{ color: "var(--app-text)" }}>
                      {t.name} <span className="text-[10px] text-[var(--text-muted)] font-normal">({t.category || t.category_type})</span>
                    </span>
                    <p className="text-[11px] font-mono text-[var(--text-muted)] line-clamp-2">
                      {t.body_snippet}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-3 border-t" style={{ borderColor: "var(--field-border)" }}>
              <button
                onClick={() => setShowUsageModal(false)}
                className="px-4 py-2 rounded-xl bg-[var(--neutral-bg)] text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: MIGRATION INTERACTIVE PREVIEW MODAL (BEFORE vs AFTER) */}
      {showMigrationPreviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-fadeIn">
          <div
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-3xl border shadow-2xl overflow-hidden"
            style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)", color: "var(--app-text)" }}
          >
            <div className="flex items-center justify-between p-5 border-b shrink-0" style={{ borderColor: "var(--field-border)" }}>
              <div>
                <h3 className="text-base font-bold text-[#4cd34c]">
                  👁️ Preview Migration Transformations ({migrationPreviews.length})
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Review BEFORE vs AFTER text for each selected template before applying.
                </p>
              </div>
              <button onClick={() => setShowMigrationPreviewModal(false)} className="text-xs text-[var(--text-muted)] hover:text-[#4cd34c]">
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {migrationPreviews.map((p, idx) => (
                <div key={idx} className="p-4 rounded-2xl border space-y-3 bg-[var(--field-bg)] border-[var(--field-border)]">
                  <span className="text-xs font-bold text-[#4cd34c] uppercase tracking-wider block">
                    Template: {p.name}
                  </span>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
                    <div className="p-3 rounded-xl border bg-red-500/10 border-red-500/40 space-y-1">
                      <span className="text-[10px] font-bold text-red-500 uppercase block">BEFORE (Original)</span>
                      <p className="whitespace-pre-wrap" style={{ color: "var(--app-text)" }}>{p.original_body}</p>
                    </div>

                    <div className="p-3 rounded-xl border bg-green-500/10 border-green-500/40 space-y-1">
                      <span className="text-[10px] font-bold text-green-600 uppercase block">AFTER (Proposed)</span>
                      <p className="whitespace-pre-wrap" style={{ color: "var(--app-text)" }}>{p.proposed_body}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 border-t flex justify-end gap-3 shrink-0" style={{ borderColor: "var(--field-border)" }}>
              <button
                type="button"
                onClick={() => setShowMigrationPreviewModal(false)}
                className="px-4 py-2.5 rounded-xl bg-[var(--neutral-bg)] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyMigration}
                disabled={isApplyingMigration}
                className="px-6 py-2.5 rounded-xl bg-[linear-gradient(135deg,#4cd34c_0%,#0f9b00_100%)] text-[#071007] text-xs font-bold shadow-md transition disabled:opacity-50"
              >
                {isApplyingMigration ? "Applying..." : `Apply Changes to ${migrationPreviews.length} Template(s)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: VARIABLE PICKER FOR TEMPLATE EDITOR */}
      {showVarPickerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-fadeIn">
          <div
            className="w-full max-w-md rounded-3xl border p-6 shadow-2xl space-y-4"
            style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)", color: "var(--app-text)" }}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "var(--field-border)" }}>
              <h3 className="text-base font-bold text-[#4cd34c]">
                Insert Reusable Information
              </h3>
              <button onClick={() => setShowVarPickerModal(false)} className="text-xs text-[var(--text-muted)] hover:text-white">
                ✕
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2">
              {globalVarsList.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] italic text-center py-4">
                  No global variables available yet.
                </p>
              ) : (
                globalVarsList.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => insertVariableIntoTemplateBody(v.key)}
                    className="w-full text-left p-3 rounded-2xl border transition hover:border-[#4cd34c] hover:bg-[#4cd34c]/10 flex items-center justify-between gap-2"
                    style={{ borderColor: "var(--field-border)", backgroundColor: "var(--field-bg)" }}
                  >
                    <div>
                      <span className="text-xs font-bold block" style={{ color: "var(--app-text)" }}>
                        {v.name} <span className="text-[10px] text-[var(--text-muted)] font-normal">({v.category})</span>
                      </span>
                      <span className="text-[11px] font-mono text-[#4cd34c]">
                        Value: "{v.value}"
                      </span>
                    </div>
                    <span className="text-xs font-mono font-bold px-2 py-1 rounded-lg bg-[var(--neutral-bg)] text-[#4cd34c] border border-[#4cd34c]/30">
                      {"{" + v.key + "}"}
                    </span>
                  </button>
                ))
              )}
            </div>

            <div className="flex justify-end pt-3 border-t" style={{ borderColor: "var(--field-border)" }}>
              <button
                type="button"
                onClick={() => setShowVarPickerModal(false)}
                className="px-4 py-2 rounded-xl bg-[var(--neutral-bg)] text-xs font-bold"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

    </section>
  );
}

