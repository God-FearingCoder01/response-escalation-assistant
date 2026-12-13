import { useState, useEffect, useRef } from "react";
import {
  fetchSuggestionsApi,
  createSuggestionApi,
  approveSuggestionApi,
  rejectSuggestionApi,
  deleteSuggestionApi,
} from "../services/api";

export function useSuggestions({ activeScreen, apiStatus, currentAgent, refreshTemplates, showToast, setError }) {
  const [suggestions, setSuggestions] = useState([]);
  const latest = useRef(0);
  useEffect(() => {
    setSuggestions([]);
    return () => { latest.current += 1; };
  }, [currentAgent?.company_id, currentAgent?.id]);

  const [sugName, setSugName] = useState("");
  const [sugBody, setSugBody] = useState("");
  const [sugType, setSugType] = useState("customer_reply");
  const [sugCat, setSugCat] = useState("");
  const [sugSubcat, setSugSubcat] = useState("");
  const [sugSubmitting, setSugSubmitting] = useState(false);
  const [sugFilterStatus, setSugFilterStatus] = useState("all"); // "all" | "pending" | "approved" | "rejected"

  async function refreshSuggestions() {
    const request = ++latest.current;
    const rows = await fetchSuggestionsApi();
    if (request === latest.current && Array.isArray(rows)) setSuggestions(rows);
  }

  // Auto-refresh suggestions with 5-second polling interval whenever on suggestions screen
  useEffect(() => {
    if (activeScreen === "suggestions") {
      refreshSuggestions();
      const timer = setInterval(() => {
        refreshSuggestions();
      }, 5000);
      return () => clearInterval(timer);
    }
  }, [activeScreen, apiStatus, currentAgent?.company_id, currentAgent?.id]);

  async function handleSubmitSuggestion(e) {
    if (e) e.preventDefault();
    if (!sugName.trim() || !sugBody.trim()) {
      setError("Please enter a template name and body text");
      return;
    }
    setSugSubmitting(true);
    setError("");
    try {
      const payload = {
        name: sugName.trim(),
        body: sugBody.trim(),
        category_type: sugType,
        category: sugCat.trim() || null,
        subcategory: sugSubcat.trim() || null,
        suggested_by_name: currentAgent?.agent_name || "Support Agent",
        suggested_by_initials: currentAgent?.agent_initials || "SA",
        status: "pending",
      };

      await createSuggestionApi(payload);
      await refreshSuggestions();
      showToast("Template suggestion submitted for review");
      setSugName("");
      setSugBody("");
      setSugCat("");
      setSugSubcat("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit suggestion");
    } finally {
      setSugSubmitting(false);
    }
  }

  async function handleApproveSuggestion(sugId) {
    setError("");
    try {
      await approveSuggestionApi(sugId);
      await Promise.all([refreshTemplates(), refreshSuggestions()]);
      showToast("Suggestion approved & added to template library! 🎉");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to approve suggestion");
    }
  }

  async function handleRejectSuggestion(sugId) {
    setError("");
    try {
      await rejectSuggestionApi(sugId);
      await refreshSuggestions();
      showToast("Suggestion rejected ❌");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reject suggestion");
    }
  }

  async function handleDeleteSuggestion(sugId) {
    setError("");
    try {
      await deleteSuggestionApi(sugId);
      await refreshSuggestions();
      showToast("Suggestion deleted 🗑️");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete suggestion");
    }
  }

  return {
    suggestions,
    setSuggestions,
    refreshSuggestions,
    sugName,
    setSugName,
    sugBody,
    setSugBody,
    sugType,
    setSugType,
    sugCat,
    setSugCat,
    sugSubcat,
    setSugSubcat,
    sugSubmitting,
    sugFilterStatus,
    setSugFilterStatus,
    handleSubmitSuggestion,
    handleApproveSuggestion,
    handleRejectSuggestion,
    handleDeleteSuggestion,
  };
}
