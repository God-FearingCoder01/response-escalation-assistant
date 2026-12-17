import { useState, useEffect, useCallback, useRef } from "react";
import {
  fetchSirShiftsApi,
  fetchReportingApi,
  saveReportingApi,
  createSirShiftApi,
  updateSirShiftApi,
  deleteSirShiftApi,
  fetchSirTargetsApi,
  createSirTargetApi,
  deleteSirTargetApi,
  fetchSirIssuesApi,
  createSirIssueApi,
  updateSirIssueApi,
  deleteSirIssueApi,
} from "../services/api";

export function useShiftRegister({ currentAgent, activeCompanyId, apiStatus, showToast, activeScreen, migrationRequired = false }) {
  const [issues, setIssues] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [escalationTargets, setEscalationTargets] = useState([]);
  // Which company's data is currently in state. Nothing is cached to localStorage until
  // the load for that company has finished, so the empty/placeholder state can never
  // overwrite a good cached copy.
  const [hydratedPrefix, setHydratedPrefix] = useState("");
  const requestId = useRef(0);
  const [confirmedSession, setConfirmedSession] = useState(null);
  const [issuesReady, setIssuesReady] = useState(false);
  const [lastSync, setLastSync] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const refreshId = useRef(0);
  const writeEpoch = useRef(0);
  const savingReport = useRef(false);
  const [loading, setLoading] = useState(false);
  const [activeShiftName, setActiveShiftName] = useState("");

  const companyId = currentAgent?.company_id ?? activeCompanyId;
  const companyPrefix = `COMP_${companyId}`;
  const agentInitials = currentAgent?.agent_initials || "DEFAULT";

  const [reporting, setReporting] = useState(null);
  const [reportingError, setReportingError] = useState(false);
  const reportingRequest = useRef(0);
  const loadReporting = useCallback(async () => {
    const request = ++reportingRequest.current;
    setReportingError(false);
    if (!currentAgent || apiStatus !== "online") return;
    const data = await fetchReportingApi();
    if (request !== reportingRequest.current) return;
    setReportingError(!data);
    if (data) setReporting(data);
  }, [companyId, currentAgent, apiStatus]);

  useEffect(() => {
    setReporting(null);
    loadReporting();
    return () => { reportingRequest.current += 1; };
  }, [loadReporting]);

  const saveReporting = async settings => {
    const request = ++reportingRequest.current;
    savingReport.current = true;
    try {
      const saved = await saveReportingApi(settings);
      if (request !== reportingRequest.current) return false;
      setReportingError(false);
      setReporting(saved);
      showToast?.("Company reporting settings saved");
      return true;
    } catch (err) {
      showToast?.("Reporting settings not confirmed. " + err.message);
      return false;
    } finally {
      savingReport.current = false;
    }
  };

  // Helper to determine current active shift based on local time
  const getCurrentActiveShift = useCallback(() => {
    if (!shifts || shifts.length === 0) return "General Shift";
    const now = new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes();

    for (const s of shifts) {
      if (!s.is_active) continue;
      const [startH, startM] = (s.start_time || "00:00").split(":").map(Number);
      const [endH, endM] = (s.end_time || "23:59").split(":").map(Number);

      const startTotal = startH * 60 + (startM || 0);
      const endTotal = endH * 60 + (endM || 0);

      if (startTotal <= endTotal) {
        if (currentMins >= startTotal && currentMins < endTotal) {
          return s.name;
        }
      } else {
        if (currentMins >= startTotal || currentMins < endTotal) {
          return s.name;
        }
      }
    }
    return shifts[0]?.name || "General Shift";
  }, [shifts]);

  const sessionKey = currentAgent && companyId
    ? `${companyPrefix}_${currentAgent.id ?? agentInitials}` : null;
  const configReady = !!sessionKey && confirmedSession === sessionKey && apiStatus === "online" && !loading;
  const shiftKey = `REA_SIR_ACTIVE_SHIFT_${sessionKey}`;
  useEffect(() => {
    if (!sessionKey || hydratedPrefix !== companyPrefix) return;
    const saved = localStorage.getItem(shiftKey);
    setActiveShiftName(shifts.some(s => s.is_active && s.name === saved) ? saved : getCurrentActiveShift());
  }, [shiftKey, shifts, getCurrentActiveShift, hydratedPrefix, companyPrefix, sessionKey]);

  const handleSelectActiveShift = (shiftName) => {
    setActiveShiftName(shiftName);
    try {
      localStorage.setItem(shiftKey, shiftName);
      showToast?.(`Selected active shift: '${shiftName}'`);
    } catch (e) {
      // Ignore
    }
  };

  // Load shifts, targets, and issues
  const loadSirData = useCallback(async (background = false) => {
    if (!background) {
      requestId.current += 1;
      setConfirmedSession(null);
      setIssuesReady(false);
      setHydratedPrefix("");
      setLastSync(null);
      setLoading(true);
      setSyncing(false);
    }
    const request = ++refreshId.current;
    const epoch = writeEpoch.current;
    if (!sessionKey || apiStatus === "checking") {
      setShifts([]);
      setEscalationTargets([]);
      setIssues([]);
      setLoading(false);
      return;
    }
    if (background) setSyncing(true);
    const [shiftRows, targetRows, issueRows] = apiStatus === "online"
      ? await Promise.all([fetchSirShiftsApi(), fetchSirTargetsApi(), migrationRequired ? null : fetchSirIssuesApi()])
      : [];
    if (request !== refreshId.current) return;
    setSyncing(false);
    setLoading(false);
    if (epoch !== writeEpoch.current) return;

    const cached = (key) => {
      try {
        const rows = JSON.parse(localStorage.getItem(`REA_SIR_${key}_${companyPrefix}`));
        if (Array.isArray(rows)) return rows;
      } catch {
        // Ignore malformed or unavailable browser storage.
      }
      return [];
    };
    if (Array.isArray(shiftRows)) setShifts(shiftRows);
    else if (!background) setShifts(cached("SHIFTS"));
    if (Array.isArray(targetRows)) setEscalationTargets(targetRows);
    else if (!background) setEscalationTargets(cached("TARGETS"));
    setIssuesReady(Array.isArray(issueRows));
    if (Array.isArray(issueRows)) {
      setIssues(issueRows);
      setLastSync(Date.now());
    } else if (!background) setIssues(cached("ISSUES"));
    setConfirmedSession(Array.isArray(shiftRows) && Array.isArray(targetRows) ? sessionKey : null);
    setHydratedPrefix(companyPrefix);
  }, [apiStatus, companyPrefix, sessionKey, migrationRequired]);

  useEffect(() => {
    loadSirData();
    return () => { requestId.current += 1; refreshId.current += 1; };
  }, [loadSirData]);

  const refresh = useCallback(() => {
    if (!savingReport.current) loadReporting();
    return loadSirData(true);
  }, [loadReporting, loadSirData]);

  const previousScreen = useRef(activeScreen);
  useEffect(() => {
    const entered = previousScreen.current !== activeScreen;
    previousScreen.current = activeScreen;
    if (!sessionKey || apiStatus !== "online" || !["shift_register", "admin"].includes(activeScreen)) return;
    const onVisible = () => { if (!document.hidden) refresh(); };
    if (entered && hydratedPrefix === companyPrefix) onVisible();
    const timer = setInterval(onVisible, 25000);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [activeScreen, apiStatus, sessionKey, refresh, companyPrefix, hydratedPrefix]);

  // Save to local storage sync (only once this company's data has been loaded)
  useEffect(() => {
    if (hydratedPrefix !== companyPrefix) return;
    try {
      if (issuesReady) localStorage.setItem(`REA_SIR_ISSUES_${companyPrefix}`, JSON.stringify(issues));
      if (!configReady) return;
      localStorage.setItem(`REA_SIR_SHIFTS_${companyPrefix}`, JSON.stringify(shifts));
      localStorage.setItem(`REA_SIR_TARGETS_${companyPrefix}`, JSON.stringify(escalationTargets));
    } catch (e) {
      console.error("Local storage error for SIR", e);
    }
  }, [issues, shifts, escalationTargets, companyPrefix, hydratedPrefix, configReady, issuesReady]);

  // Handle Issue CRUD
  const handleCreateIssue = async (payload) => {
    const currentShift = getCurrentActiveShift();
    const fullPayload = {
      ...payload,
      shift_name: payload.shift_name || currentShift,
      logged_by_name: currentAgent?.agent_name || "Support Agent",
      logged_by_initials: currentAgent?.agent_initials || "SA",
    };

    return saveIssue(() => createSirIssueApi(fullPayload), created => {
      setIssues(prev => [created, ...prev]);
      showToast?.(`Recorded issue '${created.reference_no}'`);
    });
  };

  const saveIssue = async (operation, apply) => {
    if (!sessionKey || !issuesReady || apiStatus !== "online" || loading) {
      showToast?.("Issue not saved. Wait for the connection and retry.");
      return false;
    }
    const request = requestId.current;
    try {
      const result = await operation();
      if (request !== requestId.current) return false;
      writeEpoch.current += 1;
      apply(result);
      return result;
    } catch (error) {
      if (error.status === 409 || error.status === 428) refresh();
      showToast?.(`Change not confirmed. ${error.message || "Refresh and retry."}`);
      return false;
    }
  };

  const handleUpdateIssue = (id, payload) => saveIssue(() => updateSirIssueApi(id, payload), updated => {
    setIssues(prev => prev.map(item => item.id === id ? updated : item));
    showToast?.(`Updated issue '${updated.reference_no}'`);
  });

  const handleDeleteIssue = id => saveIssue(() => deleteSirIssueApi(id), () => {
    setIssues(prev => prev.filter(item => item.id !== id));
    showToast?.("Deleted shift issue record");
  });

  // Handle Shift Config CRUD (Admin Control)
  const handleCreateShift = async (payload) => {
    if (!configReady) return null;
    const request = requestId.current;
    try {
      const created = await createSirShiftApi(payload);
      if (request !== requestId.current) return null;
      writeEpoch.current += 1;
      setShifts((prev) => [...prev, created]);
      showToast?.(`Shift '${created.name}' created`);
      return created;
    } catch (err) {
      showToast?.(err.message || "Failed to create shift");
      if (request === requestId.current) loadSirData();
      return null;
    }
  };

  const handleUpdateShift = async (id, payload) => {
    if (!configReady) return null;
    const request = requestId.current;
    try {
      const updated = await updateSirShiftApi(id, payload);
      if (request !== requestId.current) return null;
      writeEpoch.current += 1;
      setShifts((prev) => prev.map((s) => (s.id === id ? updated : s)));
      showToast?.(`Shift '${updated.name}' updated`);
      return updated;
    } catch (err) {
      showToast?.(err.message || "Failed to update shift");
      if (request === requestId.current) loadSirData();
      return null;
    }
  };

  const handleDeleteShift = async (id) => {
    if (!configReady) return false;
    const request = requestId.current;
    try {
      await deleteSirShiftApi(id);
      if (request !== requestId.current) return false;
      writeEpoch.current += 1;
      setShifts((prev) => prev.filter((s) => s.id !== id));
      showToast?.("Shift configuration deleted");
      return true;
    } catch (err) {
      showToast?.(err.message || "Failed to delete shift");
      if (request === requestId.current) loadSirData();
      return false;
    }
  };

  // Handle Escalation Target CRUD (Admin Control)
  const handleCreateTarget = async (name) => {
    if (!configReady) return null;
    const request = requestId.current;
    try {
      const created = await createSirTargetApi({ name });
      if (request !== requestId.current) return null;
      writeEpoch.current += 1;
      setEscalationTargets((prev) => [...prev, created]);
      showToast?.(`Escalation target '${name}' added`);
      return created;
    } catch (err) {
      showToast?.(err.message || "Failed to add escalation target");
      if (request === requestId.current) loadSirData();
      return null;
    }
  };

  const handleDeleteTarget = async (id) => {
    if (!configReady) return false;
    const request = requestId.current;
    try {
      await deleteSirTargetApi(id);
      if (request !== requestId.current) return false;
      writeEpoch.current += 1;
      setEscalationTargets((prev) => prev.filter((t) => t.id !== id));
      showToast?.("Escalation target deleted");
      return true;
    } catch (err) {
      showToast?.(err.message || "Failed to delete escalation target");
      if (request === requestId.current) loadSirData();
      return false;
    }
  };

  return {
    issues,
    shifts,
    escalationTargets,
    loading,
    configReady, issuesReady,
    reporting, reportingError, loadReporting, saveReporting,
    offline: apiStatus === "offline",
    activeShiftName,
    setActiveShiftName,
    handleSelectActiveShift,
    getCurrentActiveShift,
    handleCreateIssue,
    handleUpdateIssue,
    handleDeleteIssue,
    handleCreateShift,
    handleUpdateShift,
    handleDeleteShift,
    handleCreateTarget,
    handleDeleteTarget,
    loadSirData: refresh, refresh, syncing, lastSync, migrationRequired,
  };
}
