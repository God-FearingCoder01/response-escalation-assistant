import { useState, useEffect, useCallback, useRef } from "react";
import { COMPANY_KEY, fetchCompaniesApi, fetchCompanyBySlugApi, createCompanyApi, updateCompanyApi } from "../services/api";

export function useCompany() {
  const [companies, setCompanies] = useState([]);
  const [companyStatus, setCompanyStatus] = useState("loading");
  const requestId = useRef(0);

  const [activeCompanyId, setActiveCompanyId] = useState(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem(COMPANY_KEY);
      return stored ? parseInt(stored, 10) || 1 : 1;
    }
    return 1;
  });

  // Resolve slug from current URL path
  const getSlugFromUrl = () => {
    if (typeof window === "undefined") return null;
    const pathSegments = window.location.pathname.split("/").filter(Boolean);
    if (pathSegments.length > 0 && pathSegments[0] !== "monitor") {
      return pathSegments[0].toLowerCase();
    }
    return null;
  };

  const loadCompanies = useCallback(async () => {
    const request = ++requestId.current;
    const slug = import.meta.env?.VITE_REA_COMPANY_SLUG?.toLowerCase() || getSlugFromUrl();
    setCompanyStatus("loading");
    try {
      const result = slug ? await fetchCompanyBySlugApi(slug) : await fetchCompaniesApi();
      if (request !== requestId.current) return;
      if (slug ? result?.slug !== slug : !Array.isArray(result)) {
        setCompanyStatus("error");
        return;
      }
      const rows = slug ? [result] : result;
      const selected = rows.find(c => c.id === Number(localStorage.getItem(COMPANY_KEY))) || rows[0];
      setCompanies(rows);
      if (selected) {
        setActiveCompanyId(selected.id);
        localStorage.setItem(COMPANY_KEY, String(selected.id));
      }
      setCompanyStatus("ready");
    } catch (error) {
      if (request === requestId.current) setCompanyStatus(error.status === 404 ? "missing" : "error");
    }
  }, []);

  useEffect(() => {
    const resolveRoute = () => {
      // The full list requires super admin authentication in the monitor.
      if (getSlugFromUrl() || import.meta.env?.VITE_REA_COMPANY_SLUG) loadCompanies();
    };
    resolveRoute();
    window.addEventListener("popstate", resolveRoute);
    return () => {
      requestId.current += 1;
      window.removeEventListener("popstate", resolveRoute);
    };
  }, [loadCompanies]);

  const handleCreateCompany = async (payload) => {
    const newComp = await createCompanyApi(payload);
    await loadCompanies();
    return newComp;
  };

  const handleUpdateCompany = async (id, payload) => {
    const updatedComp = await updateCompanyApi(id, payload);
    await loadCompanies();
    return updatedComp;
  };

  const activeCompany = companies.find((c) => c.id === activeCompanyId) || companies[0];

  return {
    companies,
    companyStatus,
    activeCompanyId,
    activeCompany,
    reloadCompanies: loadCompanies,
    loadCompanies,
    handleCreateCompany,
    handleUpdateCompany,
  };
}
