import { useState, useEffect, useCallback, useRef } from "react";
import {
  fetchGlobalVariables,
  resolveGlobalVariablesInText,
} from "../services/globalVariableService";

export function useGlobalVariables(companyId = 1, currentAgent = null) {
  const [globalVariables, setGlobalVariables] = useState([]);
  const [loadingVars, setLoadingVars] = useState(false);

  const request = useRef(0);
  const reloadGlobalVariables = useCallback(async () => {
    const id = ++request.current;
    if (!currentAgent?.agent_initials) {
      setGlobalVariables([]);
      return;
    }
    setLoadingVars(true);
    try {
      const data = await fetchGlobalVariables(companyId);
      if (id === request.current) setGlobalVariables(data || []);
    } catch (err) {
      console.error("Error loading global variables:", err);
    } finally {
      if (id === request.current) setLoadingVars(false);
    }
  }, [companyId, currentAgent?.agent_initials]);

  useEffect(() => {
    setGlobalVariables([]);
    reloadGlobalVariables();
    return () => { request.current += 1; };
  }, [reloadGlobalVariables]);

  const resolveVariables = useCallback(
    (text) => {
      return resolveGlobalVariablesInText(text, globalVariables);
    },
    [globalVariables]
  );

  return {
    globalVariables,
    loadingVars,
    reloadGlobalVariables,
    resolveVariables,
  };
}
