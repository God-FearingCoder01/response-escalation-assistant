import { useMessageDraft } from "./hooks/useMessageDraft";
import { clearAgentDrafts, pruneExpiredDrafts } from "./hooks/useDraft";
import DraftNotice from "./components/DraftNotice";
import { lazy, useEffect, useState, useCallback } from "react";
import { AGENT_KEY, AGENT_TOKEN_KEY, fetchHealthApi } from "./services/api";
import { useTheme } from "./hooks/useTheme";
import { useAgents } from "./hooks/useAgents";
import { useCompany } from "./hooks/useCompany";
import { useUserInteractions } from "./hooks/useUserInteractions";
import { useTemplates } from "./hooks/useTemplates";
import { useSuggestions } from "./hooks/useSuggestions";
import { useTranslator } from "./hooks/useTranslator";
import { useAskRea } from "./hooks/useAskRea";
import { useShiftRegister } from "./hooks/useShiftRegister";
import { usePrivateNotes } from "./hooks/usePrivateNotes";
import { useGlobalVariables } from "./hooks/useGlobalVariables";


import Sidebar from "./components/Sidebar";
import PinModal from "./components/PinModal";
import PinSetupModal from "./components/PinSetupModal";
import ChangePinModal from "./components/ChangePinModal";
import SuperAdminPinModal from "./components/SuperAdminPinModal";
import Toast from "./components/Toast";
import HeaderStatusBar from "./components/HeaderStatusBar";
import SmartExtractorWidget from "./components/SmartExtractorWidget";
import { processExtractableFields } from "./services/extractableFieldService";


import WelcomeScreen from "./screens/WelcomeScreen";
import TechEscalation from "./screens/TechEscalation";
import CustomerReply from "./screens/CustomerReply";
const AdminDashboard = lazy(() => import("./screens/AdminDashboard"));
import SuggestionsHub from "./screens/SuggestionsHub";
const QuickAccess = lazy(() => import("./screens/QuickAccess"));
const TranslatorScreen = lazy(() => import("./screens/TranslatorScreen"));
const AskREAScreen = lazy(() => import("./screens/AskREAScreen"));
const ShiftRegisterScreen = lazy(() => import("./screens/ShiftRegisterScreen"));
const TimetableScreen = lazy(() => import("./screens/TimetableScreen"));
const MonitorScreen = lazy(() => import("./screens/MonitorScreen"));
import DeveloperSupportLanding from "./screens/DeveloperSupportLanding";

// Keep edits in memory when navigating between screens during the same sign-in.
// These screens already return null when inactive.
function DeferredScreen({ active, children }) {
  const [visited, setVisited] = useState(active);
  useEffect(() => {
    if (active) setVisited(true);
  }, [active]);
  return active || visited ? children : null;
}

export default function App() {
  const { themeMode, setThemeMode, themeConfig } = useTheme();
  const {
    companies,
    activeCompanyId,
    activeCompany,
    reloadCompanies,
    companyStatus,
    handleCreateCompany,
    handleUpdateCompany,
  } = useCompany();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [apiStatus, setApiStatus] = useState("checking");
  const [statusMessage, setStatusMessage] = useState("");

  const [showSmartExtractor, setShowSmartExtractor] = useState(false);
  const [showChangePinModal, setShowChangePinModal] = useState(false);

  // Super Admin Authentication State
  const [isSuperAdminAuth, setIsSuperAdminAuth] = useState(false);
  const [superAdminEmail, setSuperAdminEmail] = useState("gfc.dev@proton.me");
  const [currentPath, setCurrentPath] = useState(typeof window !== "undefined" ? window.location.pathname : "/");
  const [openSupportModalOnRoot, setOpenSupportModalOnRoot] = useState(false);

  // 1. Agents hook
  const agentState = useAgents({
    apiStatus,
    showToast: (...args) => userInteractions?.showToast?.(...args),
  });

  const {
    agents = [],
    currentAgent = null,
    setCurrentAgent,
    activeScreen = "welcome",
    setActiveScreen,
    handleSelectAgent,
    showPinModal = false,
    setShowPinModal,
    setPendingAdminAgent,
    showPinSetupModal = false,
    pinSetupError = "",
    setPinSetupError,
    completePinSetup,
    changeCurrentAgentPin,
    pinDigits = ["", "", "", ""],
    setPinDigits,
    pinError = "",
    setPinError,
    verifyPin,
    adminCurrentPin = "",
    setAdminCurrentPin,
    adminNewPin = "",
    setAdminNewPin,
    adminConfirmPin = "",
    setAdminConfirmPin,
    pinSuccessMsg = "",
    setPinSuccessMsg,
    pinErrorMsg = "",
    setPinErrorMsg,
    handleChangeAdminPin,
    editAgentId = null,
    setEditAgentId,
    editAgentFullName = "",
    setEditAgentFullName,
    editAgentName = "",
    setEditAgentName,
    editAgentInitials = "",
    setEditAgentInitials,
    editAgentIsAdmin = false,
    setEditAgentIsAdmin,
    setUserCustomizedInitials,
    handleEditAgentClick,
    handleResetAgentForm,
    handleCreateOrUpdateAgent,
    handleDeleteAgent,
    handleResetAgentPin,
    handleToggleAgentActive,
    handleMoveAgent,
    isReordering,
  } = agentState || {};

  // URL route sync effect
  const syncRouteWithState = useCallback(() => {
    if (typeof window === "undefined") return;
    const path = window.location.pathname;
    setCurrentPath(path);

    if (path === "/monitor" || path.startsWith("/monitor")) {
      setActiveScreen("monitor");
    } else {
      setIsSuperAdminAuth(false);
      if (path !== "/" && activeCompany) {
        const parts = path.split("/").filter(Boolean);
        if (parts.length >= 2) {
          const subRoute = parts[1];
          if (["tech-escalation", "customer-reply", "suggestions", "quick-access", "admin", "translator", "ask-rea", "shift-register", "timetable"].includes(subRoute)) {
            const mapRoute = subRoute.replace("-", "_");
            setActiveScreen(mapRoute);
          }
        }
      } else {
        // If no specific route is set, check if we're in the browser extension side panel
        const isExtension = typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id;
        if (isExtension) {
          setActiveScreen("tech_escalation");
        }
      }
    }
  }, [activeCompany, setActiveScreen]);

  useEffect(() => {
    syncRouteWithState();
    window.addEventListener("popstate", syncRouteWithState);
    return () => window.removeEventListener("popstate", syncRouteWithState);
  }, [syncRouteWithState]);

  // Auto-clear global top error notification bar after 6 seconds
  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(""), 6000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  // Navigate helper that syncs URL history
  const handleNavigate = (screen) => {
    setError("");
    if (screen !== "monitor") {
      setIsSuperAdminAuth(false);
    }
    setActiveScreen(screen);
    if (typeof window !== "undefined") {
      let newPath = "/";
      if (screen === "monitor") {
        newPath = "/monitor";
      } else if (screen === "root" || screen === "landing") {
        newPath = "/";
      } else {
        const slug = activeCompany?.slug || "default";
        newPath = screen === "timetable" ? `/${slug}/timetable` : `/${slug}`;
      }
      if (window.location.pathname !== newPath) {
        window.history.pushState({}, "", newPath);
        setCurrentPath(newPath);
      }
    }
  };

  // 2. User Interactions hook
  const userInteractions = useUserInteractions({ currentAgent, apiStatus });
  const {
    showToast = () => {},
    toast = { show: false, message: "" },
    setToast,
    favoriteIds = [],
    usageCounts = {},
    recentlyUsed = [],
    toggleFavorite = () => {},
    moveFavorite = () => {},
    copyText: writeMessage = () => {},
  } = userInteractions || {};

  // 3. Private Notes hook
  const privateNotesHook = usePrivateNotes({
    currentAgent,
    showToast,
    refreshSuggestions: () => suggestionState?.refreshSuggestions?.(),
  });

  // 3.5 Global Variables hook
  const globalVarState = useGlobalVariables(currentAgent?.company_id || activeCompanyId || 1, currentAgent);

  // 4. Templates hook
  const templateState = useTemplates({
    apiStatus,
    activeScreen,
    currentAgent,
    favoriteIds,
    usageCounts,
    recentlyUsed,
    showToast,
    privateNotes: privateNotesHook.privateNotes,
    globalVariables: globalVarState.globalVariables,
  });

  const {
    templates = [],
    refreshTemplates = () => {},
    selectedTechId = null,
    setSelectedTechId,
    selectedCustId = null,
    setSelectedCustId,
    selectedCategory = "All",
    setSelectedCategory,
    selectedSubcategory = "All",
    setSelectedSubcategory,
    replyChannel = "signed",
    setReplyChannel,
    searchQuery = "",
    setSearchQuery,
    selectedQuickId = null,
    setSelectedQuickId,
    quickTab = "favorites",
    setQuickTab,
    expandedAdminCats = {},
    setExpandedAdminCats,
    adminSubcatFilter = {},
    setAdminSubcatFilter,
    editTplId = null,
    setEditTplId,
    editTplName = "",
    setEditTplName,
    editTplBody = "",
    setEditTplBody,
    editTplType = "tech_escalation",
    setEditTplType,
    editTplCat = "",
    setEditTplCat,
    editTplSubcat = "",
    setEditTplSubcat,
    placeholderConfigs = {},
    setPlaceholderConfigs,
    handleEditTemplateClick,
    handleResetTemplateForm,
    handleCreateOrUpdateTemplate,
    handleDeleteTemplate,
    handleExportTemplates,
    handleImportTemplatesFile,
    handleDeduplicateTemplates,
    handleBatchDeleteTemplates,
    techTemplates = [],
    customerCategories = [],
    customerSubcategories = [],
    filteredCustomerTemplates = [],
    favoriteTemplates = [],
    mostUsedTemplates = [],
    recentlyUsedTemplates = [],
    groupedAdminCategories = [],
    activeTemplate = null,
    placeholders = [],
    generateMessage = () => "",
  } = templateState || {};

  const { values, setValues, draft: messageDraft } = useMessageDraft(currentAgent, activeScreen, activeTemplate);
  async function copyText(text, message, templateId) {
    const copied = await writeMessage(text, message, templateId);
    if (copied && templateId != null && templateId === activeTemplate?.id) messageDraft.discard();
    return copied;
  }

  // 4. Suggestions hook
  const suggestionState = useSuggestions({
    activeScreen,
    apiStatus,
    currentAgent,
    refreshTemplates,
    showToast,
    setError,
  });

  const {
    suggestions = [],
    sugName = "",
    setSugName,
    sugBody = "",
    setSugBody,
    sugType = "customer_reply",
    setSugType,
    sugCat = "",
    setSugCat,
    sugSubcat = "",
    setSugSubcat,
    sugSubmitting = false,
    sugFilterStatus = "all",
    setSugFilterStatus,
    handleSubmitSuggestion,
    handleApproveSuggestion,
    handleRejectSuggestion,
    handleDeleteSuggestion,
  } = suggestionState || {};

  // 5. Translator hook
  const translatorState = useTranslator({ currentAgent, showToast });

  // 5b. Ask REA (AI assistant) hook
  const askReaState = useAskRea({ currentAgent });

  // 6. Shift Issue Register (SIR) hook
  const sirState = useShiftRegister({
    activeScreen, migrationRequired,
    currentAgent,
    activeCompanyId,
    apiStatus,
    showToast,
  });

  // Check health status with fast timeout & auto-retry polling
  const checkHealth = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchHealthApi(4000);
      if (data && data.status === "ok") {
        setMigrationRequired(data.sir_ready === false);
        setApiStatus("online");
        setStatusMessage(data.message || "Backend connected");
      } else {
        setApiStatus("offline");
        setStatusMessage("Backend server offline. Running in local fallback mode.");
      }
    } catch {
      setApiStatus("offline");
      setStatusMessage("Backend server offline. Running in local fallback mode.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
    const interval = setInterval(() => {
      fetchHealthApi(3000)
        .then((data) => {
          if (data && data.status === "ok") {
            setMigrationRequired(data.sir_ready === false);
            setApiStatus("online");
            setStatusMessage(data.message || "Backend connected");
          } else {
            setApiStatus("offline");
          }
        })
        .catch(() => {
          setApiStatus("offline");
        });
    }, 10000);
    return () => clearInterval(interval);
  }, [checkHealth]);

  useEffect(() => {
    pruneExpiredDrafts();
    const timer = setInterval(pruneExpiredDrafts, 60000);
    return () => clearInterval(timer);
  }, []);

  const handleLogout = () => {
    clearAgentDrafts(currentAgent);
    setCurrentAgent(null);
    try {
      window.localStorage.removeItem(AGENT_KEY);
      window.sessionStorage.removeItem(AGENT_KEY);
      window.sessionStorage.removeItem(AGENT_TOKEN_KEY);
      window.sessionStorage.removeItem("rea_agent_setup_session_v1");
    } catch (e) {}
    handleNavigate("welcome");
  };

  const generatedMsg = generateMessage(values);

  // Route matching analysis
  const pathParts = currentPath.split("/").filter(Boolean);
  const isExtension = typeof chrome !== "undefined" && !!(chrome.runtime && chrome.runtime.id);
  const isRoot = !isExtension && (currentPath === "/" || pathParts.length === 0);
  const isMonitorRoute = currentPath === "/monitor" || pathParts[0] === "monitor";

  // Check if current URL slug matches a known company
  const slugFromUrl = pathParts.length > 0 && !isMonitorRoute ? pathParts[0].toLowerCase() : null;
  const matchedCompany = slugFromUrl ? companies.find((c) => c.slug.toLowerCase() === slugFromUrl) : null;
  const isCompanyRoute = !!matchedCompany || (isExtension && !!activeCompany);
  
  const displayCompany = matchedCompany || activeCompany;
  const isCompanyInactive = displayCompany ? displayCompany.is_active === false : false;

  const needsCompany = (isMonitorRoute && isSuperAdminAuth) || (!isRoot && !isMonitorRoute) || isExtension;
  if (needsCompany && (companyStatus === "error" || (companyStatus === "loading" && !companies.length))) {
    return (
      <main className="p-8 text-center" role="status">
        {companyStatus === "loading" ? "Loading organization details…" : (
          <>
            <p>Organization details could not be loaded. Check your connection or sign in again.</p>
            <button className="mt-4 font-bold underline" onClick={reloadCompanies}>Retry</button>
          </>
        )}
      </main>
    );
  }

  // Render Root or Unregistered URL Landing page
  if (isRoot || (!isMonitorRoute && !isCompanyRoute)) {
    return (
      <DeveloperSupportLanding
        themeMode={themeMode}
        setThemeMode={setThemeMode}
        themeConfig={themeConfig}
        autoOpenSupportModal={openSupportModalOnRoot}
      />
    );
  }

  if (isCompanyRoute && isCompanyInactive && displayCompany) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-black/80 backdrop-blur animate-fade-in text-center">
        <div className="max-w-xl w-full rounded-3xl border border-red-500/30 p-8 shadow-2xl space-y-6 bg-[#12121a]">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/10 text-3xl text-red-400 border border-red-500/30">
            🚫
          </div>
          <h2 className="text-2xl font-black text-white">
            Organization Space Inactive
          </h2>
          <p className="text-sm text-gray-300 leading-relaxed">
            The organization space for <strong className="text-red-400">/{displayCompany.name}</strong> (<code className="text-white font-mono">/{displayCompany.slug}</code>) is currently set to <strong>Inactive</strong> by the system super administrator.
          </p>
          <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-4 text-xs text-red-300">
            Please contact <strong>System Support / Developer</strong> to reactivate this organization space or update your company URL.
          </div>
          <div className="flex justify-center gap-3 pt-2">
            <button
              onClick={() => {
                setOpenSupportModalOnRoot(false);
                if (typeof window !== "undefined") {
                  window.history.pushState({}, "", "/");
                  setCurrentPath("/");
                }
              }}
              className="rounded-xl border border-gray-700 px-4 py-2.5 text-xs font-semibold text-gray-300 hover:bg-gray-800 cursor-pointer flex items-center gap-1.5"
            >
              <span>🏠 Return to Root Page (/)</span>
            </button>
            <button
              onClick={() => {
                setOpenSupportModalOnRoot(true);
                if (typeof window !== "undefined") {
                  window.history.pushState({}, "", "/");
                  setCurrentPath("/");
                }
              }}
              className="rounded-xl bg-[linear-gradient(135deg,#4cd34c_0%,#0f9b00_100%)] px-5 py-2.5 text-xs font-bold text-[#071007] hover:opacity-90 shadow-md cursor-pointer flex items-center gap-1.5"
            >
              <img src="/email.png" alt="Support" className="h-3.5 w-3.5 object-contain" />
              <span>Contact Developer</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleApplySmartExtractorToTemplate = (targetTemplate, extractedMap = {}) => {
    if (!targetTemplate) return;

    if (targetTemplate.category_type === "tech_escalation") {
      setSelectedTechId(targetTemplate.id);
      setActiveScreen("tech_escalation");
    } else {
      setSelectedCustId(targetTemplate.id);
      setActiveScreen("customer_reply");
    }

    if (extractedMap && Object.keys(extractedMap).length > 0) {
      let parsedCfgMap = {};
      if (targetTemplate?.placeholder_config) {
        try {
          parsedCfgMap = typeof targetTemplate.placeholder_config === "string"
            ? JSON.parse(targetTemplate.placeholder_config)
            : targetTemplate.placeholder_config;
        } catch (e) {}
      }

      let extraUpdates = {};
      Object.entries(extractedMap).forEach(([fieldKey, val]) => {
        const updates = processExtractableFields(fieldKey, val, parsedCfgMap);
        extraUpdates = { ...extraUpdates, ...updates };
      });

      setValues((prev) => ({
        ...prev,
        ...extractedMap,
        ...extraUpdates,
      }), targetTemplate, targetTemplate.category_type === "tech_escalation" ? "tech_escalation" : "customer_reply");
    }

    setShowSmartExtractor(false);
    showToast(`Applied extracted values to "${targetTemplate.name}"! 🎯`);
  };

  return (
    <div
      className="min-h-screen transition-colors duration-300 font-sans relative flex"
      style={{
        backgroundImage: themeConfig?.overlay || "",
        backgroundColor: "var(--app-bg)",
        color: "var(--app-text)",
      }}
    >
      <Sidebar
        currentAgent={currentAgent}
        activeScreen={activeScreen}
        setActiveScreen={handleNavigate}
        themeMode={themeMode}
        setThemeMode={setThemeMode}
        handleLogout={handleLogout}
        onChangePin={() => setShowChangePinModal(true)}
        onOpenSmartExtractor={() => setShowSmartExtractor(true)}
        isSmartExtractorOpen={showSmartExtractor}
      />

      <ChangePinModal
        isOpen={showChangePinModal}
        onClose={() => setShowChangePinModal(false)}
        onSubmit={changeCurrentAgentPin}
      />

      <PinModal
        showPinModal={showPinModal}
        setShowPinModal={setShowPinModal}
        setPendingAdminAgent={setPendingAdminAgent}
        pinDigits={pinDigits}
        setPinDigits={setPinDigits}
        pinError={pinError}
        setPinError={setPinError}
        verifyPin={verifyPin}
      />

      <PinSetupModal
        isOpen={showPinSetupModal}
        agent={agentState?.pendingAdminAgent}
        error={pinSetupError}
        setError={setPinSetupError}
        onSubmit={completePinSetup}
      />

      {/* Super Admin 4-digit PIN lock for /monitor */}
      {activeScreen === "monitor" && !isSuperAdminAuth && (
        <SuperAdminPinModal
          isOpen={true}
          onAuthenticated={(token, email) => {
            setIsSuperAdminAuth(true);
            if (email) setSuperAdminEmail(email);
            reloadCompanies?.();
          }}
          onCancel={() => handleNavigate("root")}
          showToast={showToast}
        />
      )}

      <div className={`flex-1 p-3 sm:p-6 min-w-0 transition-all duration-300 ${currentAgent && activeScreen !== "welcome" && activeScreen !== "monitor" ? "ml-14 sm:ml-16" : ""}`}>
        <HeaderStatusBar
          activeScreen={activeScreen}
          apiStatus={apiStatus}
          loading={loading}
          currentAgent={currentAgent}
          statusMessage={statusMessage}
          error={error}
          setError={setError}
          companies={companies}
          activeCompanyId={activeCompanyId}
          handleNavigate={handleNavigate}
          checkHealth={checkHealth}
        />

        {activeScreen === "monitor" && isSuperAdminAuth && (
          <MonitorScreen
            activeScreen={activeScreen}
            currentAgent={currentAgent}
            companies={companies}
            activeCompanyId={activeCompanyId}
            handleCreateCompany={handleCreateCompany}
            handleUpdateCompany={handleUpdateCompany}
            handleNavigate={handleNavigate}
            superAdminEmail={superAdminEmail}
            themeMode={themeMode}
            setThemeMode={setThemeMode}
            showToast={showToast}
          />
        )}

        <WelcomeScreen
          activeScreen={activeScreen}
          currentAgent={currentAgent}
          agents={agents}
          handleSelectAgent={handleSelectAgent}
        />

        {messageDraft.status === "pending" ? (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-[99999] grid place-items-center bg-black/60">
            <div className="rounded-xl bg-[var(--panel-bg)] p-5">
              <strong>{activeTemplate?.name}</strong>
              <DraftNotice draft={messageDraft} />
            </div>
          </div>
        ) : <DraftNotice draft={messageDraft} />}
        <TechEscalation
          activeScreen={activeScreen}
          currentAgent={currentAgent}
          techTemplates={techTemplates}
          selectedTechId={selectedTechId}
          setSelectedTechId={setSelectedTechId}
          favoriteIds={favoriteIds}
          toggleFavorite={toggleFavorite}
          activeTemplate={activeTemplate}
          placeholders={placeholders}
          values={values}
          setValues={setValues}
          generatedMsg={generatedMsg}
          copyText={copyText}
          privateNotesHook={privateNotesHook}
        />

        <CustomerReply
          activeScreen={activeScreen}
          currentAgent={currentAgent}
          replyChannel={replyChannel}
          setReplyChannel={setReplyChannel}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          customerCategories={customerCategories}
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
          customerSubcategories={customerSubcategories}
          selectedSubcategory={selectedSubcategory}
          setSelectedSubcategory={setSelectedSubcategory}
          filteredCustomerTemplates={filteredCustomerTemplates}
          setSelectedCustId={setSelectedCustId}
          activeTemplate={activeTemplate}
          favoriteIds={favoriteIds}
          toggleFavorite={toggleFavorite}
          placeholders={placeholders}
          values={values}
          setValues={setValues}
          generatedMsg={generatedMsg}
          generateMessage={generateMessage}
          copyText={copyText}
          privateNotesHook={privateNotesHook}
        />

        <DeferredScreen key={`admin-${currentAgent?.company_id}-${currentAgent?.id}`} active={activeScreen === "admin"}>
          <AdminDashboard
            companyId={activeCompanyId || 1}
            showToast={showToast}
            activeScreen={activeScreen}
            currentAgent={currentAgent}
            saving={templateState.saving}
            templates={templates}
            refreshTemplates={refreshTemplates}
            exportTemplates={handleExportTemplates}
            importTemplatesFile={handleImportTemplatesFile}
            handleDeduplicateTemplates={handleDeduplicateTemplates}
            handleBatchDeleteTemplates={handleBatchDeleteTemplates}
            onGlobalVariablesChanged={globalVarState.reloadGlobalVariables}
            editTplId={editTplId}
            setEditTplId={setEditTplId}
            editTplName={editTplName}
            setEditTplName={setEditTplName}
            editTplBody={editTplBody}
            setEditTplBody={setEditTplBody}
            editTplType={editTplType}
            setEditTplType={setEditTplType}
            editTplCat={editTplCat}
            setEditTplCat={setEditTplCat}
            editTplSubcat={editTplSubcat}
            setEditTplSubcat={setEditTplSubcat}
            placeholderConfigs={placeholderConfigs}
            setPlaceholderConfigs={setPlaceholderConfigs}
            handleEditTemplateClick={handleEditTemplateClick}
            handleResetTemplateForm={handleResetTemplateForm}
            handleCreateOrUpdateTemplate={handleCreateOrUpdateTemplate}
            handleDeleteTemplate={handleDeleteTemplate}
            groupedAdminCategories={groupedAdminCategories}
            expandedAdminCats={expandedAdminCats}
            setExpandedAdminCats={setExpandedAdminCats}
            adminSubcatFilter={adminSubcatFilter}
            setAdminSubcatFilter={setAdminSubcatFilter}
            agents={agents}
            editAgentId={editAgentId}
            setEditAgentId={setEditAgentId}
            editAgentFullName={editAgentFullName}
            setEditAgentFullName={setEditAgentFullName}
            editAgentName={editAgentName}
            setEditAgentName={setEditAgentName}
            editAgentInitials={editAgentInitials}
            setEditAgentInitials={setEditAgentInitials}
            editAgentIsAdmin={editAgentIsAdmin}
            setEditAgentIsAdmin={setEditAgentIsAdmin}
            setUserCustomizedInitials={setUserCustomizedInitials}
            handleEditAgentClick={handleEditAgentClick}
            handleResetAgentForm={handleResetAgentForm}
            handleCreateOrUpdateAgent={handleCreateOrUpdateAgent}
            handleDeleteAgent={handleDeleteAgent}
            handleResetAgentPin={handleResetAgentPin}
            handleToggleAgentActive={handleToggleAgentActive}
            handleMoveAgent={handleMoveAgent}
            isReordering={isReordering}
            adminCurrentPin={adminCurrentPin}
            setAdminCurrentPin={setAdminCurrentPin}
            adminNewPin={adminNewPin}
            setAdminNewPin={setAdminNewPin}
            adminConfirmPin={adminConfirmPin}
            setAdminConfirmPin={setAdminConfirmPin}
            pinSuccessMsg={pinSuccessMsg}
            setPinSuccessMsg={setPinSuccessMsg}
            pinErrorMsg={pinErrorMsg}
            setPinErrorMsg={setPinErrorMsg}
            handleChangeAdminPin={handleChangeAdminPin}
            sirState={sirState}
          />
        </DeferredScreen>

        <SuggestionsHub
          activeScreen={activeScreen}
          currentAgent={currentAgent}
          suggestions={suggestions}
          sugName={sugName}
          setSugName={setSugName}
          sugBody={sugBody}
          setSugBody={setSugBody}
          sugType={sugType}
          setSugType={setSugType}
          sugCat={sugCat}
          setSugCat={setSugCat}
          sugSubcat={sugSubcat}
          setSugSubcat={setSugSubcat}
          sugSubmitting={sugSubmitting}
          sugFilterStatus={sugFilterStatus}
          setSugFilterStatus={setSugFilterStatus}
          handleSubmitSuggestion={handleSubmitSuggestion}
          handleApproveSuggestion={handleApproveSuggestion}
          handleRejectSuggestion={handleRejectSuggestion}
          handleDeleteSuggestion={handleDeleteSuggestion}
          privateNotesHook={privateNotesHook}
        />

        <DeferredScreen key={`quick_access-${currentAgent?.company_id}-${currentAgent?.id}`} active={activeScreen === "quick_access"}>
          <QuickAccess
            activeScreen={activeScreen}
            currentAgent={currentAgent}
            quickTab={quickTab}
            setQuickTab={setQuickTab}
            favoriteTemplates={favoriteTemplates}
            mostUsedTemplates={mostUsedTemplates}
            recentlyUsedTemplates={recentlyUsedTemplates}
            templates={templates}
            setSelectedQuickId={setSelectedQuickId}
            activeTemplate={activeTemplate}
            toggleFavorite={toggleFavorite}
            moveFavorite={moveFavorite}
            favoriteIds={favoriteIds}
            usageCounts={usageCounts}
            placeholders={placeholders}
            values={values}
            setValues={setValues}
            generatedMsg={generatedMsg}
            generateMessage={generateMessage}
            copyText={copyText}
            privateNotesHook={privateNotesHook}
            replyChannel={replyChannel}
            setReplyChannel={setReplyChannel}
            translatorState={translatorState}
            showToast={showToast}
          />
        </DeferredScreen>

        {activeScreen === "translator" && (
          <TranslatorScreen
            translatorState={translatorState}
            copyText={copyText}
            showToast={showToast}
          />
        )}

        {activeScreen === "ask_rea" && (
          <AskREAScreen
            askReaState={askReaState}
            copyText={copyText}
            showToast={showToast}
            isAdmin={Boolean(currentAgent?.is_admin)}
          />
        )}

        <DeferredScreen key={`shift_register-${currentAgent?.company_id}-${currentAgent?.id}`} active={activeScreen === "shift_register"}>
          <ShiftRegisterScreen
            activeScreen={activeScreen}
            currentAgent={currentAgent}
            sirState={sirState}
          />
        </DeferredScreen>

        <DeferredScreen key={`timetable-${currentAgent?.company_id}-${currentAgent?.id}`} active={activeScreen === "timetable"}>
          <TimetableScreen activeScreen={activeScreen} currentAgent={currentAgent} />
        </DeferredScreen>
      </div>

      <Toast toast={toast} onClose={() => setToast?.({ show: false, message: "" })} />

      {/* Smart Extractor Modal Widget */}
      <SmartExtractorWidget
        isOpen={showSmartExtractor}
        onClose={() => setShowSmartExtractor(false)}
        companyId={activeCompanyId || 1}
        availableFields={placeholders || []}
        templates={templates || []}
        activeTemplate={activeTemplate}
        showToast={showToast}
        onInsertIntoTemplate={(fieldKey, val) => {
          if (!fieldKey) return;
          let parsedCfgMap = {};
          if (activeTemplate?.placeholder_config) {
            try {
              parsedCfgMap = typeof activeTemplate.placeholder_config === "string"
                ? JSON.parse(activeTemplate.placeholder_config)
                : activeTemplate.placeholder_config;
            } catch (e) {}
          }
          const updates = processExtractableFields(fieldKey, val, parsedCfgMap);
          setValues((prev) => ({ ...prev, [fieldKey]: val, ...updates }));
        }}
        onApplyToTemplate={handleApplySmartExtractorToTemplate}
      />
    </div>
  );
}
