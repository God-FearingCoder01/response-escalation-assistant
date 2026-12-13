import { useState, useCallback, useEffect, useRef } from "react";
import { translateText, getPresetPhrases } from "../services/translationService";
import { fetchAgentUserDataApi, saveAgentUserDataApi } from "../services/api";

const HISTORY_KEY = "rea_translator_history_v1";

export function useTranslator({ currentAgent = null, showToast = () => {} } = {}) {
  const [sourceText, setSourceText] = useState("");
  const [translatedText, setTranslatedText] = useState("");
  const [sourceLang, setSourceLang] = useState("en"); // 'en' or 'sn'
  const [targetLang, setTargetLang] = useState("sn"); // 'sn' or 'en'
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationProvider, setTranslationProvider] = useState("");
  const [presetPhrases, setPresetPhrases] = useState(getPresetPhrases());

  const agentInitials = currentAgent?.agent_initials ? currentAgent.agent_initials.toUpperCase() : "GUEST";
  const historyKey = `rea_translator_history_${currentAgent?.company_id}_${agentInitials}`;

  // Persistent user-scoped translation history
  const [history, setHistory] = useState([]);

  const historyVersion = useRef(0);

  // Load history whenever active agent changes (localStorage + backend server sync)
  useEffect(() => {
    if (!agentInitials) return;
    const version = ++historyVersion.current;

    let localHistory = [];
    try {
      const stored = localStorage.getItem(historyKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          localHistory = parsed;
        }
      }
    } catch (e) {}

    setHistory(localHistory);
    setSourceText("");
    setTranslatedText("");

    let mounted = true;
    async function syncHistory() {
      try {
        const serverData = await fetchAgentUserDataApi(agentInitials);
        if (serverData && Array.isArray(serverData.translation_history) && mounted && version === historyVersion.current) {
          setHistory(serverData.translation_history);
          try { localStorage.setItem(historyKey, JSON.stringify(serverData.translation_history)); } catch (e) {}
        }
      } catch (err) {}
    }

    if (agentInitials !== "GUEST") syncHistory();
    return () => {
      mounted = false;
    };
  }, [historyKey, agentInitials]);

  // Loading a cache must never write it back over newer server history.
  const saveHistory = useCallback(async next => {
    if (agentInitials === "GUEST") return false;
    const version = ++historyVersion.current;
    const saved = await saveAgentUserDataApi({ agent_initials: agentInitials, translation_history: next });
    if (version !== historyVersion.current) return false;
    if (!saved) {
      showToast("Translation history change not confirmed. Please retry.");
      return false;
    }
    setHistory(next);
    try { localStorage.setItem(historyKey, JSON.stringify(next)); } catch {}
    return true;
  }, [agentInitials, historyKey, showToast]);

  // Listen for admin preset phrases updates
  useEffect(() => {
    const updatePresets = () => {
      setPresetPhrases(getPresetPhrases());
    };
    window.addEventListener("rea_preset_phrases_updated", updatePresets);
    return () => window.removeEventListener("rea_preset_phrases_updated", updatePresets);
  }, []);

  // Helper to safely add/update translation in history
  const addToHistory = useCallback((srcText, transText, src, tgt) => {
    if (!srcText || !srcText.trim() || !transText || !transText.trim()) return;
    const historyItem = {
      id: Date.now(),
      sourceText: srcText.trim(),
      translatedText: transText.trim(),
      sourceLang: src || sourceLang,
      targetLang: tgt || targetLang,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    return saveHistory([
      historyItem,
      ...history.filter(
        (h) =>
          !(
            h.sourceText.toLowerCase() === srcText.trim().toLowerCase() &&
            h.sourceLang === (src || sourceLang) &&
            h.targetLang === (tgt || targetLang)
          )
      ),
    ].slice(0, 25));
  }, [sourceLang, targetLang, history, saveHistory]);

  // Swap translation direction (e.g. EN -> ND <==> ND -> EN)
  const handleSwapLanguages = useCallback(() => {
    setSourceLang(targetLang);
    setTargetLang(sourceLang);

    // Swap text inputs as well if translated text exists
    setSourceText(translatedText);
    setTranslatedText(sourceText);
  }, [sourceText, translatedText, sourceLang, targetLang]);

  // Execute translation
  const handleTranslate = useCallback(async (customText, overrideSrc, overrideTgt) => {
    const textToTranslate = customText !== undefined ? customText : sourceText;
    const src = overrideSrc || sourceLang;
    const tgt = overrideTgt || targetLang;

    if (!textToTranslate || !textToTranslate.trim()) {
      setTranslatedText("");
      return;
    }

    setIsTranslating(true);
    try {
      const res = await translateText(textToTranslate, src, tgt);
      setTranslatedText(res.translatedText);
      setTranslationProvider(res.provider);

      // Add to persistent history log (keep max 25 recent items)
      if (res.translatedText && res.translatedText.trim()) {
        addToHistory(textToTranslate, res.translatedText, src, tgt);
      }
    } catch (err) {
      console.error("Translation error:", err);
      showToast?.("Failed to translate text. Please try again.");
    } finally {
      setIsTranslating(false);
    }
  }, [sourceText, sourceLang, targetLang, addToHistory, showToast]);

  // Load preset phrase
  const handleSelectPreset = useCallback((preset) => {
    let srcT = "";
    let transT = "";

    const isNdebele = (lang) => lang === "nde" || lang === "nd";

    if (sourceLang === "en") {
      srcT = preset.en;
      transT = isNdebele(targetLang) ? (preset.nd || preset.sn) : preset.sn;
    } else if (sourceLang === "sn") {
      srcT = preset.sn;
      transT = isNdebele(targetLang) ? (preset.nd || preset.en) : preset.en;
    } else {
      srcT = preset.nd || preset.en;
      transT = targetLang === "sn" ? preset.sn : preset.en;
    }

    setSourceText(srcT);
    setTranslatedText(transT);
    setTranslationProvider("preset");
    addToHistory(srcT, transT, sourceLang, targetLang);
  }, [sourceLang, targetLang, addToHistory]);

  // Clear translation inputs
  const handleClear = useCallback(() => {
    setSourceText("");
    setTranslatedText("");
    setTranslationProvider("");
  }, []);

  // Clear history log
  const handleClearHistory = useCallback(async () => {
    if (await saveHistory([])) showToast("Translation history cleared!");
  }, [saveHistory, showToast]);

  return {
    sourceText,
    setSourceText,
    translatedText,
    setTranslatedText,
    sourceLang,
    setSourceLang,
    targetLang,
    setTargetLang,
    isTranslating,
    translationProvider,
    history,
    addToHistory,
    handleSwapLanguages,
    handleTranslate,
    handleSelectPreset,
    handleClear,
    handleClearHistory,
    presetPhrases,
  };
}
