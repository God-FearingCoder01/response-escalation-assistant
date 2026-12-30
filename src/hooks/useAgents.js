import { landingScreen } from "../utils/escalation";
import { useState, useEffect, useRef } from "react";
import {
  AGENT_KEY,
  AGENT_TOKEN_KEY,
  ADMIN_TOKEN_KEY,
  ADMIN_INITIALS_KEY,
  fetchAgentsApi,
  fetchAllAgentsApi,
  createAgentApi,
  updateAgentApi,
  deleteAgentApi,
  reorderAgentsApi,
  resetAgentPinApi,
  verifyAgentPinApi,
  changeAgentPinApi,
  fetchAgentSessionApi,
  generateInitials,
} from "../services/api";

import {WEB_SHIFT, webWorkspace, SHIFT_KEY, cacheShift, clearPanel, deadline, endShift, readShift, saveShift, shiftStore} from "../utils/shiftSession";

export function useAgents({ apiStatus, showToast, resetPanel }) {
  const [agents, setAgents] = useState([]);
  const [currentAgent, setCurrentAgent] = useState(null);

  const [activeScreen, setActiveScreen] = useState(() =>
    currentAgent ? "quick_access" : "welcome"
  );

  // Redirection safety check: redirect non-admin agents away from admin dashboard
  useEffect(() => {
    if (activeScreen === "admin" && currentAgent && !currentAgent.is_admin) {
      setActiveScreen("quick_access");
    }
  }, [activeScreen, currentAgent]);

  // Edit agent form states (Admin Dashboard)
  const [editAgentId, setEditAgentId] = useState(null);
  const [editAgentFullName, setEditAgentFullName] = useState("");
  const [editAgentName, setEditAgentName] = useState("");
  const [editAgentInitials, setEditAgentInitials] = useState("");
  const [editAgentIsAdmin, setEditAgentIsAdmin] = useState(false);
  const [userCustomizedInitials, setUserCustomizedInitials] = useState(false);

  // PIN Security Modal States
  const [showPinModal, setShowPinModal] = useState(false);
  const [pendingAdminAgent, setPendingAdminAgent] = useState(null);
  const [showPinSetupModal, setShowPinSetupModal] = useState(false);
  const [pinSetupError, setPinSetupError] = useState("");
  const [pinDigits, setPinDigits] = useState(["", "", "", ""]);
  const [pinError, setPinError] = useState("");

  // Admin Dashboard PIN Change States
  const [adminCurrentPin, setAdminCurrentPin] = useState("");
  const [adminNewPin, setAdminNewPin] = useState("");
  const [adminConfirmPin, setAdminConfirmPin] = useState("");
  const [pinSuccessMsg, setPinSuccessMsg] = useState("");
  const [pinErrorMsg, setPinErrorMsg] = useState("");

  // Auto-clear PIN change notifications after 4-5 seconds
  useEffect(() => {
    if (pinSuccessMsg) {
      const timer = setTimeout(() => setPinSuccessMsg(""), 4000);
      return () => clearTimeout(timer);
    }
  }, [pinSuccessMsg]);

  useEffect(() => {
    if (pinErrorMsg) {
      const timer = setTimeout(() => setPinErrorMsg(""), 5000);
      return () => clearTimeout(timer);
    }
  }, [pinErrorMsg]);

  // Auto-generate initials from agent full name unless manually customized
  useEffect(() => {
    if (!userCustomizedInitials && editAgentFullName) {
      setEditAgentInitials(generateInitials(editAgentFullName));
    }
  }, [editAgentFullName, userCustomizedInitials]);

  // A signed-in admin also needs deactivated profiles: without them a deactivated agent vanishes
  // from Agent Profile Control on the next load and can no longer be found or reactivated. The
  // Welcome screen (and other pickers) already filter out profiles with is_active === false.
  const adminSessionKey = currentAgent?.is_admin ? currentAgent.agent_initials : "";
  const agentsRequestRef = useRef(0);

  const loadAgents = async () => {
    const requestId = ++agentsRequestRef.current;
    let data = null;
    try {
      if (adminSessionKey) data = await fetchAllAgentsApi();
      if (!Array.isArray(data)) data = await fetchAgentsApi();
    } catch (e) {}
    if (requestId !== agentsRequestRef.current) return; // a newer load superseded this one
    if (Array.isArray(data)) setAgents(data);
    else showToast("Agent list unavailable. Check your connection and retry.");
  };

  useEffect(() => {
    loadAgents();
  }, [apiStatus, adminSessionKey]);

  const [restoring,setRestoring]=useState(true);
  useEffect(() => {
    let active=true;
    localStorage.removeItem(AGENT_KEY);
    async function restore(){
      const shift=await readShift();
      if (!active) return;
      const {agent,token}=shift || {};
      if (!agent || deadline(token)<=Date.now()) {
        clearPanel();
        if (token && shiftStore()) {
          const latest=await readShift();
          if (active && latest?.token===token) await shiftStore().remove(SHIFT_KEY);
        }
        return;
      }
      cacheShift(agent,token);
      const session=await fetchAgentSessionApi();
      if (!active) return;
      if (!session?.valid || session.agent_initials!==agent.agent_initials.toUpperCase() ||
          String(session.company_id)!==String(agent.company_id)) {
        await endShift();
        return;
      }
      const screen=await landingScreen();
      const latest=await readShift();
      if (!active) return;
      if (latest?.token!==token || deadline(token)<=Date.now()) return clearPanel();
      setCurrentAgent({...agent,agent_name:session.agent_name,is_admin:session.is_admin});
      setActiveScreen(screen);
    }
    restore().catch(()=>{if(active) clearPanel();}).finally(()=>{if(active) setRestoring(false);});
    return ()=>{active=false;};
  },[]);

  useEffect(()=>{
    if (!currentAgent) return;
    const token=sessionStorage.getItem(AGENT_TOKEN_KEY);
    const expires=deadline(token);
    const lock=()=>{
      if (sessionStorage.getItem(AGENT_TOKEN_KEY)!==token) return;
      setCurrentAgent(null);
      setActiveScreen("welcome");
      endShift().then(resetPanel);
    };
    const check=()=>{
      if(Date.now()>=expires || (webWorkspace() && localStorage.getItem(WEB_SHIFT)!==sessionStorage.getItem(WEB_SHIFT))) lock();
    };
    window.addEventListener("storage",check);
    const changed=(changes,area)=>{
      if(area==="session" && changes[SHIFT_KEY]?.oldValue?.token===token &&
         changes[SHIFT_KEY]?.newValue?.token!==token) lock();
    };
    const timer=setTimeout(lock,Math.max(0,expires-Date.now()));
    const events=globalThis.chrome?.storage?.onChanged;
    events?.addListener(changed);
    window.addEventListener("focus",check);
    document.addEventListener("visibilitychange",check);
    return ()=>{
      clearTimeout(timer);
      events?.removeListener(changed);
      window.removeEventListener("storage",check);
      window.removeEventListener("focus",check);
      document.removeEventListener("visibilitychange",check);
    };
  },[currentAgent, resetPanel]);

  // Agent profiles all require server-side PIN verification before protected data can load.
  const handleSelectAgent = (agent) => {
    setPendingAdminAgent(agent);
    setPinDigits(["", "", "", ""]);
    setPinError("");
    setShowPinModal(true);
  };

  // Verify every agent PIN and establish a company-scoped API session.
  const verifyPin = async (enteredPin) => {
    if (!pendingAdminAgent) return;
    const pin = enteredPin || pinDigits.join("");
    if (!/^\d{4}$/.test(pin)) {
      setPinError("Please enter a complete 4-digit PIN.");
      return;
    }
    setPinError("");
    try {
      if (apiStatus === "offline") throw new Error("The server is unavailable. Connect to the network and try again.");
      const res = await verifyAgentPinApi(pendingAdminAgent.agent_initials, pin);
      if (!res.valid) throw new Error(res.detail || "Incorrect 4-digit PIN.");
      if (res.pin_change_required) {
        window.sessionStorage.setItem(AGENT_TOKEN_KEY, res.setup_token);
        window.sessionStorage.setItem(AGENT_KEY, JSON.stringify(res.agent || pendingAdminAgent));
        setShowPinModal(false);
        setPinSetupError("");
        setShowPinSetupModal(true);
        return;
      }
      await finishAgentLogin(res.agent || pendingAdminAgent, res.token);
    } catch (err) {
      setPinError(err instanceof Error ? err.message : "PIN verification failed.");
      setPinDigits(["", "", "", ""]);
    }
  };

  const finishAgentLogin = async (agent, token) => {
    if (!token) throw new Error("The server did not establish an authenticated session.");
    const screen = await landingScreen();
    await saveShift(agent,token);
    setCurrentAgent(agent);
    window.sessionStorage.removeItem("rea_agent_setup_session_v1");
    window.localStorage.removeItem(AGENT_KEY);
    window.localStorage.removeItem(ADMIN_TOKEN_KEY);
    window.localStorage.removeItem(ADMIN_INITIALS_KEY);
    window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    window.sessionStorage.removeItem(ADMIN_INITIALS_KEY);
    setShowPinModal(false);
    setShowPinSetupModal(false);
    setPendingAdminAgent(null);
    setPinDigits(["", "", "", ""]);
    setActiveScreen(screen);
    showToast(`Welcome, ${agent.agent_name}!`, "success", "/unlocked.png");
  };

  const completePinSetup = async (newPin) => {
    setPinSetupError("");
    try {
      const agent = pendingAdminAgent;
      const setupToken = window.sessionStorage.getItem(AGENT_TOKEN_KEY);
      const result = await changeAgentPinApi(agent.agent_initials, "", newPin, setupToken);
      await finishAgentLogin(result.agent || agent, result.token);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save your PIN.";
      if (/expired|no longer valid|already been used/i.test(message)) {
        window.sessionStorage.removeItem(AGENT_TOKEN_KEY);
        window.sessionStorage.removeItem(AGENT_KEY);
        setShowPinSetupModal(false);
        setPinDigits(["", "", "", ""]);
        setPinError("Setup session expired. Sign in again to continue.");
        setShowPinModal(true);
      } else {
        setPinSetupError(message);
      }
    }
  };

  const changeCurrentAgentPin = async (currentPin, newPin) => {
    if (!currentAgent?.agent_initials) throw new Error("Sign in before changing your PIN.");
    if (apiStatus === "offline") throw new Error("The server is unavailable. Connect to the network and try again.");
    const result = await changeAgentPinApi(currentAgent.agent_initials, currentPin, newPin);
    if (!result.token || !result.agent) throw new Error("The server could not update your PIN.");
    await saveShift(result.agent,result.token);
    setCurrentAgent(result.agent);
    setAgents((curr) => curr.map((agent) => agent.agent_initials === result.agent.agent_initials ? result.agent : agent));
    return result.agent;
  };

  // Change the current profile PIN.
  const handleChangeAdminPin = async (e) => {
    if (e) e.preventDefault();
    setPinSuccessMsg("");
    setPinErrorMsg("");

    if (adminNewPin.length !== 4 || !/^\d{4}$/.test(adminNewPin)) {
      setPinErrorMsg("New PIN must be exactly 4 numeric digits");
      return;
    }
    if (adminNewPin !== adminConfirmPin) {
      setPinErrorMsg("New PIN and Confirm PIN do not match");
      return;
    }

    try {
      await changeCurrentAgentPin(adminCurrentPin, adminNewPin);
    } catch (err) {
      setPinErrorMsg(err instanceof Error ? err.message : "Failed to update PIN");
      return;
    }

    setAdminCurrentPin("");
    setAdminNewPin("");
    setAdminConfirmPin("");
    setPinSuccessMsg("Security PIN updated successfully! 🔒");
    showToast("Security PIN updated successfully! 🔒");
  };

  // Admin Agent CRUD Handlers
  const handleEditAgentClick = (agent) => {
    setEditAgentId(agent.id);
    setEditAgentFullName(agent.agent || "");
    setEditAgentName(agent.agent_name || "");
    setEditAgentInitials(agent.agent_initials || "");
    setEditAgentIsAdmin(agent.is_admin || false);
    setUserCustomizedInitials(true);
  };

  const handleResetAgentForm = () => {
    setEditAgentId(null);
    setEditAgentFullName("");
    setEditAgentName("");
    setEditAgentInitials("");
    setEditAgentIsAdmin(false);
    setUserCustomizedInitials(false);
  };

  const handleCreateOrUpdateAgent = async (e) => {
    if (e) e.preventDefault();
    if (!editAgentFullName.trim() || !editAgentName.trim() || !editAgentInitials.trim()) {
      alert("Please fill in full name, display name, and initials");
      return;
    }

    const payload = {
      agent: editAgentFullName.trim(),
      agent_name: editAgentName.trim(),
      agent_initials: editAgentInitials.trim().toUpperCase(),
      is_admin: editAgentIsAdmin,
    };

    try {
      const saved = editAgentId ? await updateAgentApi(editAgentId, payload) : await createAgentApi(payload);
      setAgents(curr => editAgentId ? curr.map(a => a.id === editAgentId ? saved : a) : [...curr, saved]);
      if (!editAgentId && saved.setup_pin) {
        window.alert(`One-time setup PIN for ${saved.agent_name}: ${saved.setup_pin}\n\nShare it privately. The agent must choose a new PIN at first sign-in.`);
      } else {
        showToast(editAgentId ? "Agent profile updated" : "New agent added");
      }
      handleResetAgentForm();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Agent update failed");
    }
  };

  const handleDeleteAgent = async (agentId) => {
    const targetAgent = agents.find((a) => a.id === agentId);
    if (targetAgent && (targetAgent.agent_initials === "SA" || targetAgent.agent_name === "Sys_Admin")) {
      showToast("Security Protection: The System Admin profile (Sys_Admin / SA) cannot be deleted. 🛡️");
      return;
    }
    const adminCount = agents.filter((a) => a.is_admin).length;
    if (targetAgent?.is_admin && adminCount <= 1) {
      showToast("Security Protection: Cannot delete the last remaining System Admin profile. 🛡️");
      return;
    }

    const agentLabel = targetAgent
      ? `${targetAgent.agent_name} (${targetAgent.agent_initials})`
      : "this agent";
    const confirmed = window.confirm(
      `Permanently delete ${agentLabel}?\n\n` +
      `This removes their profile and all of their personal data: private notes, ` +
      `note categories, favorites, usage history and saved settings.\n\n` +
      `This cannot be undone.`
    );
    if (!confirmed) return;
    try {
      await deleteAgentApi(agentId);
      setAgents((curr) => curr.filter((a) => a.id !== agentId));
      showToast("Agent profile deleted 🗑️");
    } catch (err) {
      alert("Failed to delete agent");
    }
  };

  const handleResetAgentPin = async (agentId) => {
    const targetAgent = agents.find((agent) => agent.id === agentId);
    if (!targetAgent || targetAgent.is_admin) return;
    const confirmed = window.confirm(`Reset ${targetAgent.agent_name}'s PIN? They will need to choose a new PIN at next sign-in.`);
    if (!confirmed) return;
    try {
      const result = await resetAgentPinApi(agentId);
      if (result?.agent) {
        setAgents((curr) => curr.map((agent) => agent.id === agentId ? result.agent : agent));
      }
      if (result?.setup_pin) {
        window.alert(`One-time setup PIN for ${targetAgent.agent_name}: ${result.setup_pin}\n\nShare it with the agent privately. They must choose a new PIN at next sign-in.`);
      } else {
        showToast(`PIN reset for ${targetAgent.agent_name}. They must set a new PIN at next sign-in.`);
      }
    } catch (err) {
      showToast(`Error: ${err instanceof Error ? err.message : "Failed to reset agent PIN"} ⚠️`);
    }
  };

  // Moves one profile up or down the list that the Welcome screen shows (admin only).
  const [isReordering, setIsReordering] = useState(false);
  const handleMoveAgent = async (agentId, direction) => {
    if (isReordering) return;
    const from = agents.findIndex((a) => a.id === agentId);
    const to = from + (direction === "up" ? -1 : 1);
    if (from < 0 || to < 0 || to >= agents.length) return;

    const previous = agents;
    const reordered = [...agents];
    [reordered[from], reordered[to]] = [reordered[to], reordered[from]];
    setAgents(reordered); // show the move straight away
    setIsReordering(true);
    try {
      if (apiStatus === "offline") throw new Error("You are offline. Reconnect to change the order.");
      const saved = await reorderAgentsApi(reordered.map((a) => a.id));
      if (Array.isArray(saved) && saved.length > 0) setAgents(saved);
    } catch (err) {
      setAgents(previous);
      showToast(`Error: ${err instanceof Error ? err.message : "Could not save the agent order"} ⚠️`);
    } finally {
      setIsReordering(false);
    }
  };

  const handleToggleAgentActive = async (agentId) => {
    const targetAgent = (agents || []).find((a) => a.id === agentId);
    if (!targetAgent) return;

    if (targetAgent.agent_initials === "SA" || targetAgent.agent_name === "Sys_Admin") {
      showToast("Security Protection: System Admin profile (Sys_Admin / SA) cannot be deactivated. 🛡️");
      return;
    }

    const newActiveState = targetAgent.is_active === false ? true : false;
    const payload = { is_active: newActiveState };

    try {
      const updated = await updateAgentApi(agentId, payload);
      setAgents((curr) => curr.map((a) => (a.id === agentId ? updated : a)));
      showToast(newActiveState ? "Agent profile activated 🟢" : "Agent profile deactivated (hidden from Welcome) ⏸");
    } catch (err) {
      alert("Failed to toggle agent active status");
    }
  };

  return {
    agents,
    setAgents,
    currentAgent,
    restoring,
    setCurrentAgent,
    activeScreen,
    setActiveScreen,
    handleSelectAgent,
    handleToggleAgentActive,
    handleMoveAgent,
    isReordering,
    // PIN Modal
    showPinModal,
    setShowPinModal,
    pendingAdminAgent,
    setPendingAdminAgent,
    showPinSetupModal,
    pinSetupError,
    setPinSetupError,
    completePinSetup,
    changeCurrentAgentPin,
    pinDigits,
    setPinDigits,
    pinError,
    setPinError,
    verifyPin,
    // Admin PIN control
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
    // Agent CRUD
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
    userCustomizedInitials,
    setUserCustomizedInitials,
    handleEditAgentClick,
    handleResetAgentForm,
    handleCreateOrUpdateAgent,
    handleDeleteAgent,
    handleResetAgentPin,
  };
}
