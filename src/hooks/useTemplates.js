import { validParameter } from "../utils/clipboard";
import { useState, useEffect, useMemo, useRef } from "react";
import {
  fetchTemplatesApi,
  createTemplateApi,
  updateTemplateApi,
  deleteTemplateApi,
  importTemplatesApi,
  deduplicateTemplatesApi,
  batchDeleteTemplatesApi,
  getDateAutoValues,
  formatDateTimeString,
  resolveConditionalMappings,
  sanitizeAccountNumber,
} from "../services/api";
import { resolveGlobalVariablesInText } from "../services/globalVariableService";
import { sortTemplatesBySearchRelevance, sortTemplatesByLastUsed } from "../utils/searchUtils";


export function useTemplates({ apiStatus, activeScreen, currentAgent, favoriteIds, usageCounts, recentlyUsed, showToast, privateNotes = [], globalVariables = [] }) {
  const [templates, setTemplates] = useState([]);

  // Combined list of system templates and agent private notes
  const combinedTemplates = useMemo(() => {
    return [...templates, ...(privateNotes || [])];
  }, [templates, privateNotes]);

  // Tech Escalation screen state
  const [selectedTechId, setSelectedTechId] = useState(null);

  // Customer Reply screen states
  const [selectedCustId, setSelectedCustId] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedSubcategory, setSelectedSubcategory] = useState("All");
  const [replyChannel, setReplyChannel] = useState("unsigned"); // "signed" | "unsigned"
  const [searchQuery, setSearchQuery] = useState("");

  // Quick Access screen states
  const [selectedQuickId, setSelectedQuickId] = useState(null);
  const [quickTab, setQuickTab] = useState("favorites"); // "favorites" | "most_used" | "recently_used"

  // System Admin Template Accordion Expansion State (CategoryName -> boolean)
  const [expandedAdminCats, setExpandedAdminCats] = useState({});
  const [adminSubcatFilter, setAdminSubcatFilter] = useState({});

  // Edit template form states (Admin Dashboard)
  const [editTplId, setEditTplId] = useState(null);
  const [editTplName, setEditTplName] = useState("");
  const [editTplBody, setEditTplBody] = useState("");
  const [editTplType, setEditTplType] = useState("tech_escalation");
  const [editTplCat, setEditTplCat] = useState("");
  const [editTplSubcat, setEditTplSubcat] = useState("");
  const [placeholderConfigs, setPlaceholderConfigs] = useState({});

  const requestId = useRef(0);
  const [saving, setSaving] = useState(false);
  const session = currentAgent && JSON.stringify([currentAgent.company_id, currentAgent.id, currentAgent.agent_initials]);
  const [replyStatus, setReplyStatus] = useState("loading");
  const refreshTemplates = async () => {
    if (!session || apiStatus !== "online") return false;
    const request = ++requestId.current;
    setReplyStatus("loading");
    const rows = await fetchTemplatesApi().catch(() => null);
    if (request !== requestId.current) return false;
    setReplyStatus(Array.isArray(rows) ? "ready" : "failed");
    if (!Array.isArray(rows)) {
      showToast("Template refresh failed. Please retry.");
      return false;
    }
    setTemplates(rows);
    return true;
  };

  useEffect(() => {
    setReplyStatus("loading");
    setTemplates([]);
    handleResetTemplateForm();
  }, [session]);

  useEffect(() => {
    refreshTemplates();
    return () => { requestId.current += 1; };
  }, [session, apiStatus]);

  // Discard responses from a previous company or a superseded read.
  const changeTemplates = async (operation, apply, message) => {
    if (!session || apiStatus !== "online") {
      showToast("Offline. Reconnect and retry. No changes saved.");
      return false;
    }
    if (saving) return false;
    setSaving(true);
    const request = ++requestId.current;
    try {
      const result = await operation();
      if (request !== requestId.current) return false;
      if (apply) apply(result);
      else if (!(await refreshTemplates())) return false;
      showToast(typeof message === "function" ? message(result) : message);
      return true;
    } catch (err) {
      showToast("Change not confirmed. " + (err.message || "Refresh and retry."));
      return false;
    } finally {
      setSaving(false);
    }
  };

  // Reset template selections and search filters when active agent changes
  useEffect(() => {
    setSelectedTechId(null);
    setSelectedCustId(null);
    setSelectedQuickId(null);
    setReplyChannel("unsigned");
    setQuickTab("favorites");
    setSearchQuery("");
    setSelectedCategory("All");
    setSelectedSubcategory("All");
  }, [currentAgent?.company_id, currentAgent?.id, currentAgent?.agent_initials]);

  // Categorized template lists
  const techTemplates = useMemo(
    () =>
      templates
        .filter((t) => t.category_type === "tech_escalation")
        .sort((a, b) => a.name.localeCompare(b.name)),
    [templates]
  );

  const customerTemplates = useMemo(
    () => templates.filter((t) => t.category_type === "customer_reply"),
    [templates]
  );

  // Grouped category structure for System Admin template management accordion
  const groupedAdminCategories = useMemo(() => {
    const map = new Map();
    templates.forEach((t) => {
      const catName = (t.category ?? "General").trim() || "General";
      if (!map.has(catName)) {
        map.set(catName, {
          categoryName: catName,
          categoryType: t.category_type ?? "customer_reply",
          subcategories: new Set(["All"]),
          templates: [],
        });
      }
      const entry = map.get(catName);
      if (t.subcategory && t.subcategory.trim()) {
        entry.subcategories.add(t.subcategory.trim());
      }
      entry.templates.push(t);
    });

    return Array.from(map.values()).map((entry) => ({
      ...entry,
      subcategories: Array.from(entry.subcategories),
      totalCount: entry.templates.length,
    }));
  }, [templates]);

  // Available categories & subcategories for Customer Reply screen (sorted alphabetically)
  const customerCategories = useMemo(() => {
    const cats = new Set();
    customerTemplates.forEach((t) => {
      if (t.category) cats.add(t.category);
    });
    const sorted = Array.from(cats).sort((a, b) => a.localeCompare(b));
    return ["All", ...sorted];
  }, [customerTemplates]);

  const customerSubcategories = useMemo(() => {
    const subcats = new Set();
    customerTemplates.forEach((t) => {
      if (selectedCategory === "All" || t.category === selectedCategory) {
        if (t.subcategory) subcats.add(t.subcategory);
      }
    });
    const sorted = Array.from(subcats).sort((a, b) => a.localeCompare(b));
    return ["All", ...sorted];
  }, [customerTemplates, selectedCategory]);

  // Filtered customer templates
  const filteredCustomerTemplates = useMemo(() => {
    const matched = customerTemplates.filter((t) => {
      const matchCat = selectedCategory === "All" || t.category === selectedCategory;
      const matchSub = selectedSubcategory === "All" || t.subcategory === selectedSubcategory;
      const matchSearch =
        !searchQuery ||
        t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.body.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchSub && matchSearch;
    });
    // Most recently used first; while searching, match relevance leads and last-used breaks ties
    const recentIds = (recentlyUsed || []).map((item) => item?.templateId);
    return sortTemplatesBySearchRelevance(sortTemplatesByLastUsed(matched, recentIds), searchQuery);
  }, [customerTemplates, selectedCategory, selectedSubcategory, searchQuery, recentlyUsed]);

  // Favorites templates list (system templates + starred private notes)
  const favoriteTemplates = useMemo(() => {
    const favList = favoriteIds || [];
    const templatesById = new Map(combinedTemplates.map((template) => [String(template.id), template]));
    return favList.map((id) => templatesById.get(String(id))).filter(Boolean);
  }, [combinedTemplates, favoriteIds]);

  // Most used templates list
  const mostUsedTemplates = useMemo(() => {
    const counts = usageCounts || {};
    return [...combinedTemplates]
      .filter((t) => (counts[t.id] || 0) > 0 || (t.use_count || 0) > 0)
      .sort((a, b) => {
        const countA = (counts[a.id] || 0) + (a.use_count || 0);
        const countB = (counts[b.id] || 0) + (b.use_count || 0);
        return countB - countA;
      });
  }, [combinedTemplates, usageCounts]);

  // Recently used templates list
  const recentlyUsedTemplates = useMemo(() => {
    const map = new Map(combinedTemplates.map((t) => [t.id, t]));
    const list = [];
    const recents = recentlyUsed || [];
    recents.forEach((item) => {
      const t = map.get(item?.templateId);
      if (t && !list.some((existing) => existing.id === t.id)) {
        list.push(t);
      }
    });
    return list;
  }, [combinedTemplates, recentlyUsed]);

  // Active template for Quick Access screen
  const quickAccessActiveTemplate = useMemo(() => {
    const activeList =
      quickTab === "favorites"
        ? (favoriteTemplates.length > 0 ? favoriteTemplates : combinedTemplates)
        : quickTab === "most_used"
          ? (mostUsedTemplates.length > 0 ? mostUsedTemplates : combinedTemplates)
          : quickTab === "private_notes"
            ? (privateNotes.length > 0 ? privateNotes : combinedTemplates)
            : (recentlyUsedTemplates.length > 0 ? recentlyUsedTemplates : combinedTemplates);
    return combinedTemplates.find((t) => String(t.id) === String(selectedQuickId)) ?? activeList.find((t) => String(t.id) === String(selectedQuickId)) ?? activeList[0] ?? combinedTemplates[0] ?? null;
  }, [quickTab, favoriteTemplates, mostUsedTemplates, privateNotes, recentlyUsedTemplates, selectedQuickId, combinedTemplates]);

  // Selected template object for current activeScreen
  const activeTemplate = useMemo(() => {
    if (activeScreen === "tech_escalation") {
      return techTemplates.find((t) => String(t.id) === String(selectedTechId)) ?? techTemplates[0];
    }
    if (activeScreen === "customer_reply") {
      return (
        templates.find((t) => String(t.id) === String(selectedCustId)) ??
        filteredCustomerTemplates.find((t) => String(t.id) === String(selectedCustId)) ??
        filteredCustomerTemplates[0] ??
        customerTemplates[0]
      );
    }
    if (activeScreen === "quick_access") {
      return quickAccessActiveTemplate;
    }
    return null;
  }, [activeScreen, selectedTechId, selectedCustId, techTemplates, templates, filteredCustomerTemplates, customerTemplates, quickAccessActiveTemplate]);

  const globalKeysSet = useMemo(() => {
    return new Set((globalVariables || []).map((v) => v.key?.toLowerCase()).filter(Boolean));
  }, [globalVariables]);

  // Placeholders calculation
  const placeholders = useMemo(() => {
    if (!activeTemplate) return [];
    const set = new Set();
    const re = /\{([^}]+)\}/g;
    let m;
    while ((m = re.exec(activeTemplate.body))) {
      const varName = m[1];
      if (!globalKeysSet.has(varName.toLowerCase())) {
        set.add(varName);
      }
    }
    return Array.from(set);
  }, [activeTemplate, globalKeysSet]);


  // Message generation logic
  function generateMessage(values = {}, targetTemplate = null) {
    const tpl = targetTemplate || activeTemplate;
    if (!tpl) return "";
    let out = tpl.body;

    const dateAuto = getDateAutoValues();
    const autoMap = {
      agent_name: currentAgent?.agent_name ?? "",
      agent: currentAgent?.agent ?? currentAgent?.agent_name ?? "",
      agent_initials: currentAgent?.agent_initials ?? "",
      time_units: "hour(s)",
      time_unit: "hour(s)",
      time_units_list: "hour(s)",
      ...dateAuto,
      date: `${dateAuto.year}-${dateAuto.month_number}-${dateAuto.day}`,
    };

    // Parse custom placeholder_config if present
    let parsedConfig = {};
    if (tpl?.placeholder_config) {
      try {
        parsedConfig = typeof tpl.placeholder_config === "string"
          ? JSON.parse(tpl.placeholder_config)
          : tpl.placeholder_config;
      } catch (e) {
        parsedConfig = {};
      }
    }

    // Apply custom configured auto-fill defaults if value is not manually overridden
    const customConfigAutoMap = {};
    if (parsedConfig && typeof parsedConfig === "object") {
      Object.keys(parsedConfig).forEach((key) => {
        const cfg = parsedConfig[key];
        if (!cfg) return;

        if (cfg.auto_fill_type === "date_day") customConfigAutoMap[key] = dateAuto.day;
        else if (cfg.auto_fill_type === "date_month") customConfigAutoMap[key] = dateAuto.month_number;
        else if (cfg.auto_fill_type === "date_year") customConfigAutoMap[key] = dateAuto.year;
        else if (cfg.auto_fill_type === "date_time") customConfigAutoMap[key] = dateAuto.time;
        else if (cfg.auto_fill_type === "greeting" || cfg.auto_fill_type === "time_of_day") customConfigAutoMap[key] = dateAuto.greeting;
        else if (cfg.auto_fill_type === "Greeting" || cfg.auto_fill_type === "greeting_cap") customConfigAutoMap[key] = dateAuto.Greeting;
        else if (cfg.auto_fill_type === "good_greeting") customConfigAutoMap[key] = dateAuto.good_greeting;
        else if (cfg.auto_fill_type === "agent_name") customConfigAutoMap[key] = currentAgent?.agent_name ?? "";
        else if (cfg.auto_fill_type === "agent_fullname" || cfg.auto_fill_type === "agent") customConfigAutoMap[key] = (currentAgent?.agent || currentAgent?.agent_name) ?? "";
        else if (cfg.auto_fill_type === "agent_initials") customConfigAutoMap[key] = currentAgent?.agent_initials ?? "";
        else if (cfg.auto_fill_type === "custom" && cfg.custom_default !== undefined) customConfigAutoMap[key] = cfg.custom_default;
        else if (cfg.control_type === "combobox" && Array.isArray(cfg.options) && cfg.options.length > 0) {
          customConfigAutoMap[key] = cfg.options[0];
        }
      });
    }

    // Resolve conditional mappings (e.g. {animal?} -> {:game})
    const templateKeys = Array.from(tpl.body.matchAll(/\{([^}]+)\}/g), match => match[1]);
    const { resolvedValues, silencedTargetKeys } = resolveConditionalMappings(templateKeys, parsedConfig, values);

    let hadBlankSpaceDefault = false;
    const allKeys = new Set([...Object.keys(autoMap), ...Object.keys(customConfigAutoMap), ...Object.keys(resolvedValues)]);
    for (const key of allKeys) {
      let rawVal = resolvedValues[key] ?? customConfigAutoMap[key] ?? autoMap[key] ?? "";
      const cfg = parsedConfig[key];
      const ctrlType = cfg?.control_type || (key === "date" ? "date" : key === "time" ? "time" : key === "datetime" ? "datetime" : "text");

      const keyLower = key.toLowerCase();
      const is2DigitDateComp =
        cfg?.auto_fill_type === "month_number" ||
        cfg?.auto_fill_type === "day_number" ||
        ["month_number", "month_num", "month", "mm", "day_number", "day_num", "day", "dd"].includes(keyLower);

      if (is2DigitDateComp && rawVal !== "" && !isNaN(Number(rawVal))) {
        rawVal = String(parseInt(rawVal, 10)).padStart(2, "0");
      }

      let formattedVal = formatDateTimeString(rawVal, ctrlType, cfg?.date_format);
      if (key === "account_number" || keyLower.includes("account_number")) {
        formattedVal = sanitizeAccountNumber(formattedVal);
      }

      const isSilencedKey = cfg?.is_silent || (silencedTargetKeys && (silencedTargetKeys.has(key) || silencedTargetKeys.has(`:${key}`)));

      // A Custom Default Value that is just a single space means "may be left empty": when the agent
      // supplied nothing, the space is dropped from the message instead of being inserted.
      const isBlankSpaceDefault =
        tpl?.category_type !== "tech_escalation" &&
        cfg?.auto_fill_type === "custom" &&
        cfg?.custom_default === " " &&
        String(rawVal ?? "").trim() === "";

      if (isSilencedKey || isBlankSpaceDefault) {
        if (isBlankSpaceDefault) hadBlankSpaceDefault = true;
        out = out.split(`{${key}}`).join("");
      } else if (String(formattedVal ?? "").trim() && validParameter(rawVal, ctrlType)) {
        out = out.split(`{${key}}`).join(formattedVal);
      }
    }

    // Collapse any double spaces created by empty string / silenced placeholder replacements
    out = out.replace(/ {2,}/g, " ");
    if (hadBlankSpaceDefault) {
      // Also tidy the gap an omitted optional parameter leaves before punctuation or at the ends
      out = out.replace(/ +([,.;:!?])/g, "$1").replace(/[ \t]+\n/g, "\n").trim();
    }

    // Tech Escalation rule: Always ends with #{agent_name}
    if (activeScreen === "tech_escalation") {
      const sig = ` #${currentAgent?.agent_name ?? ""}`;
      if (currentAgent?.agent_name && !out.endsWith(sig) && !out.includes(`#${currentAgent.agent_name}`)) {
        out = out.trim() + sig;
      }
    }

    // Customer Reply & Quick Access rule: WhatsApp/Signed appends ^{agent_initials} only if template body does NOT already include an agent signature placeholder
    if ((activeScreen === "customer_reply" || activeScreen === "quick_access") && replyChannel === "signed") {
      const hasAgentPlaceholder = tpl?.body && /\{agent(_name|_initials)?\}/.test(tpl.body);
      if (!hasAgentPlaceholder && currentAgent?.agent_initials) {
        const initialsSig = ` ^${currentAgent.agent_initials}`;
        if (!out.endsWith(initialsSig)) {
          out = out.trim() + initialsSig;
        }
      }
    }

    // Resolve central global template variables ({live_chat}, {support_email}, etc.)
    const resolvedGlobal = resolveGlobalVariablesInText(out, globalVariables);
    out = resolvedGlobal.text;

    return out;
  }

  // Admin Template CRUD Handlers
  const handleEditTemplateClick = (template) => {
    setEditTplId(template.id);
    setEditTplName(template.name || "");
    setEditTplBody(template.body || "");
    setEditTplType(template.category_type || "customer_reply");
    setEditTplCat(template.category || "");
    setEditTplSubcat(template.subcategory || "");
    let parsedConfig = {};
    if (template.placeholder_config) {
      try {
        parsedConfig = typeof template.placeholder_config === "string"
          ? JSON.parse(template.placeholder_config)
          : template.placeholder_config;
      } catch (e) {
        parsedConfig = {};
      }
    }
    setPlaceholderConfigs(parsedConfig);
  };

  const handleResetTemplateForm = () => {
    setEditTplId(null);
    setEditTplName("");
    setEditTplBody("");
    setEditTplType("customer_reply");
    setEditTplCat("");
    setEditTplSubcat("");
    setPlaceholderConfigs({});
  };

  const handleCreateOrUpdateTemplate = async (e) => {
    if (e) e.preventDefault();
    if (!editTplName.trim() || !editTplBody.trim()) {
      alert("Please enter a template name and body text");
      return;
    }

    const payload = {
      name: editTplName.trim(),
      body: editTplBody.trim(),
      category_type: editTplType,
      category: editTplCat.trim() || null,
      subcategory: editTplSubcat.trim() || null,
      placeholder_config: Object.keys(placeholderConfigs).length > 0 ? JSON.stringify(placeholderConfigs) : null,
    };

    const saved = await changeTemplates(
      () => editTplId ? updateTemplateApi(editTplId, payload) : createTemplateApi(payload),
      row => setTemplates(curr => editTplId ? curr.map(t => t.id === editTplId ? row : t) : [row, ...curr]),
      editTplId ? "Template updated" : "Template created"
    );
    if (saved) handleResetTemplateForm();
    return saved;
  };

  const handleDeleteTemplate = async (templateId) => {
    if (!window.confirm("Are you sure you want to delete this template?")) return false;
    return changeTemplates(() => deleteTemplateApi(templateId),
      () => setTemplates(curr => curr.filter(t => t.id !== templateId)), "Template deleted");
  };

  const handleExportTemplates = () => {
    const jsonStr = JSON.stringify(templates, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rea_templates_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Template library exported to JSON! 📤");
  };

  const handleImportTemplatesFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const importedData = JSON.parse(text);
      if (!Array.isArray(importedData)) {
        alert("Invalid JSON format. Expected array of template objects.");
        return;
      }
      return await changeTemplates(() => importTemplatesApi(importedData), null, result => result.message);
    } catch {
      alert("Failed to parse JSON file");
    } finally {
      e.target.value = "";
    }
  };

  const handleDeduplicateTemplates = () => changeTemplates(
    deduplicateTemplatesApi, null, result => `Removed ${result.removed_count} duplicates`
  );

  const handleBatchDeleteTemplates = async (ids) => {
    if (!ids?.length) return false;
    return changeTemplates(() => batchDeleteTemplatesApi(ids), null, result => result.message);
  };

  return {
    saving,
    templates,
    setTemplates,
    replyStatus: apiStatus === "offline" ? "offline" : replyStatus,
    refreshTemplates,
    selectedTechId,
    setSelectedTechId,
    selectedCustId,
    setSelectedCustId,
    selectedCategory,
    setSelectedCategory,
    selectedSubcategory,
    setSelectedSubcategory,
    replyChannel,
    setReplyChannel,
    searchQuery,
    setSearchQuery,
    selectedQuickId,
    setSelectedQuickId,
    quickTab,
    setQuickTab,
    expandedAdminCats,
    setExpandedAdminCats,
    adminSubcatFilter,
    setAdminSubcatFilter,
    // Admin Edit Template
    editTplId,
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
    placeholderConfigs,
    setPlaceholderConfigs,
    handleEditTemplateClick,
    handleResetTemplateForm,
    handleCreateOrUpdateTemplate,
    handleDeleteTemplate,
    handleExportTemplates,
    handleImportTemplatesFile,
    handleDeduplicateTemplates,
    handleBatchDeleteTemplates,
    // Computed template lists
    techTemplates,
    customerTemplates,
    groupedAdminCategories,
    customerCategories,
    customerSubcategories,
    filteredCustomerTemplates,
    favoriteTemplates,
    mostUsedTemplates,
    recentlyUsedTemplates,
    activeTemplate,
    placeholders,
    generateMessage,
  };
}
