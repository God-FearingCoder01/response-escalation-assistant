import { insertReply, fallbackMessages } from "../utils/insertReply";
import { messageError, writeClipboard } from "../utils/clipboard";
import { useState, useEffect, useRef } from "react";
import {
  fetchAgentUserDataApi,
  saveAgentUserDataApi,
} from "../services/api";

function getTodayDateStr() {
  return new Date().toISOString().split("T")[0];
}

export function useUserInteractions({ currentAgent, apiStatus }) {
  const [toast, setToast] = useState({ show: false, message: "" });
  const [favoriteIds, setFavoriteIds] = useState([]);
  const [usageCounts, setUsageCounts] = useState({});
  const [recentlyUsed, setRecentlyUsed] = useState([]);
  const cacheKey = `${currentAgent?.company_id}_${currentAgent?.agent_initials?.toUpperCase()}`;
  const favoriteRequest = useRef(0);
  const toastTimerRef = useRef(null);

  // `icon` is an optional image path (e.g. "/unlocked.png") shown before the message.
  function showToast(message = "Copied to clipboard!", _type, icon = null, undo) {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ show: true, message, type: _type, icon, undo });
    toastTimerRef.current = setTimeout(() => {
      setToast({ show: false, message: "" });
    }, undo ? 10000 : 2800);
  }

  // Sync agent user data when active agent profile changes
  useEffect(() => {
    const request = ++favoriteRequest.current;
    if (!currentAgent?.agent_initials) {
      setFavoriteIds([]);
      setUsageCounts({});
      setRecentlyUsed([]);
      return;
    }
    const initials = currentAgent.agent_initials.toUpperCase();
    const today = getTodayDateStr();

    // 1. Instant reset & agent-scoped local storage load
    let favs = [];
    let counts = {};
    let recents = [];

    try {
      const favStored = localStorage.getItem(`REA_FAVORITES_${cacheKey}`);
      if (favStored) favs = JSON.parse(favStored);

      const storedDate = localStorage.getItem(`REA_USAGE_DATE_${cacheKey}`);
      if (storedDate === today) {
        const countsStored = localStorage.getItem(`REA_USAGE_COUNTS_${cacheKey}`);
        if (countsStored) counts = JSON.parse(countsStored);
      } else {
        localStorage.setItem(`REA_USAGE_DATE_${cacheKey}`, today);
        localStorage.setItem(`REA_USAGE_COUNTS_${cacheKey}`, JSON.stringify({}));
      }

      const recentsStored = localStorage.getItem(`REA_RECENTLY_USED_${cacheKey}`);
      if (recentsStored) recents = JSON.parse(recentsStored);
    } catch (e) {}

    setFavoriteIds(favs);
    setUsageCounts(counts);
    setRecentlyUsed(recents);

    let mounted = true;

    // 2. Cross-computer backend server database sync
    async function syncAgentUserData() {
      try {
        const serverData = await fetchAgentUserDataApi(initials);
        if (serverData && mounted) {
          if (request === favoriteRequest.current && Array.isArray(serverData.favorites)) {
            setFavoriteIds(serverData.favorites);
            try { localStorage.setItem(`REA_FAVORITES_${cacheKey}`, JSON.stringify(serverData.favorites)); } catch (e) {}
          }
          if (serverData.usage_counts) {
            setUsageCounts(serverData.usage_counts);
            try {
              localStorage.setItem(`REA_USAGE_COUNTS_${cacheKey}`, JSON.stringify(serverData.usage_counts));
              localStorage.setItem(`REA_USAGE_DATE_${cacheKey}`, serverData.usage_date || today);
            } catch (e) {}
          }
          if (Array.isArray(serverData.recently_used)) {
            setRecentlyUsed(serverData.recently_used);
            try { localStorage.setItem(`REA_RECENTLY_USED_${cacheKey}`, JSON.stringify(serverData.recently_used)); } catch (e) {}
          }
        }
      } catch (err) {
        console.error("Error syncing agent user data from backend:", err);
      }
    }

    syncAgentUserData();
    return () => {
      mounted = false;
    };
  }, [currentAgent]);

  async function saveFavorites(next, message) {
    if (!currentAgent) return;
    const request = ++favoriteRequest.current;
    const saved = await saveAgentUserDataApi({ agent_initials: currentAgent.agent_initials, favorites: next });
    if (request !== favoriteRequest.current) return;
    if (!saved) {
      showToast("Favorites change not confirmed. Please retry.");
      return;
    }
    setFavoriteIds(next);
    try {
      localStorage.setItem(`REA_FAVORITES_${cacheKey}`, JSON.stringify(next));
    } catch {}
    if (message) showToast(message);
  }

  function toggleFavorite(id) {
    if (!id) return;
    const isFav = favoriteIds.includes(id);
    return saveFavorites(isFav ? favoriteIds.filter(item => item !== id) : [...favoriteIds, id],
      isFav ? "Removed from Favorites ⭐" : "Added to Favorites ⭐");
  }

  function moveFavorite(id, direction) {
    const currentIndex = favoriteIds.findIndex(item => String(item) === String(id));
    const nextIndex = currentIndex + direction;
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= favoriteIds.length) return;
    const next = [...favoriteIds];
    [next[currentIndex], next[nextIndex]] = [next[nextIndex], next[currentIndex]];
    return saveFavorites(next);
  }

  async function recordCopyAction(templateId) {
    if (!templateId) return;
    const initials = currentAgent?.agent_initials || "DEFAULT";
    const today = getTodayDateStr();

    let storedDate;
    try { storedDate = localStorage.getItem(`REA_USAGE_DATE_${cacheKey}`); } catch {}
    const baseCounts = storedDate === today ? usageCounts : {};

    const nextCounts = { ...baseCounts, [templateId]: (baseCounts[templateId] || 0) + 1 };
    setUsageCounts(nextCounts);
    try {
      localStorage.setItem(`REA_USAGE_COUNTS_${cacheKey}`, JSON.stringify(nextCounts));
      localStorage.setItem(`REA_USAGE_DATE_${cacheKey}`, today);
    } catch (e) {}

    const filteredRecents = recentlyUsed.filter((item) => item.templateId !== templateId);
    const nextRecents = [{ templateId, timestamp: Date.now() }, ...filteredRecents].slice(0, 30);
    setRecentlyUsed(nextRecents);
    try { localStorage.setItem(`REA_RECENTLY_USED_${cacheKey}`, JSON.stringify(nextRecents)); } catch (e) {}

    saveAgentUserDataApi({
      agent_initials: initials,
      usage_counts: nextCounts,
      recently_used: nextRecents,
    });
  }

  async function insertTemplate(text, fallback, templateId, telegramOnly = false, append = false, source) {
    const error = messageError(text);
    if (error) {
      showToast(error);
      return false;
    }
    const delivery = await insertReply(text, telegramOnly, globalThis.chrome, append, source);
    const status = delivery?.status || delivery;
    if (["inserted", "replaced", "appended"].includes(status)) {
      showToast(status === "replaced" ? "Last reply replaced." :
        status === "appended" ? "Added to your draft." : "Draft inserted.", null, null,
        delivery?.undo && (async()=>{
          const restored = await delivery.undo().catch(()=>false);
          showToast(restored ? "Previous draft restored." : "Undo unavailable. Check your draft.");
        }));
      if (templateId) recordCopyAction(templateId);
      return true;
    }
    const notice = status === "unsupported" ? fallback :
      fallbackMessages[status] || "No reply box found. Message copied.";
    return copyText(text, notice, templateId);
  }

  async function copyText(text, customMessage = "Message copied to clipboard! 📋", templateId = null) {
    const error = messageError(text);
    if (error) {
      showToast(error);
      return false;
    }
    try {
      await writeClipboard(text);
    } catch {
      showToast("Copy failed. Check clipboard permission and retry.");
      return false;
    }
    showToast(customMessage);
    if (templateId) recordCopyAction(templateId);
    return true;
  }

  return {
    toast,
    setToast,
    showToast,
    favoriteIds,
    setFavoriteIds,
    usageCounts,
    setUsageCounts,
    recentlyUsed,
    setRecentlyUsed,
    toggleFavorite,
    moveFavorite,
    recordCopyAction,
    copyText,
    insertTemplate,
  };
}
