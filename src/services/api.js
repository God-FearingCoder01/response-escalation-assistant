export const getApiBase = () => {
  if (import.meta?.env?.VITE_API_URL) return import.meta.env.VITE_API_URL;
  if (typeof window !== "undefined") {
    if (window.location.protocol === "chrome-extension:") {
      return "http://localhost:8000";
    }
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      return "http://localhost:8000";
    }
    return window.location.origin;
  }
  return "http://localhost:8000";
};

export const API_BASE = getApiBase();
export const THEME_KEY = "rea_theme_v1";
export const AGENT_KEY = "rea_active_agent_v1";
export const AGENT_TOKEN_KEY = "rea_agent_session_v1";
export const ADMIN_TOKEN_KEY = "rea_admin_token_v1";
export const ADMIN_INITIALS_KEY = "rea_admin_initials_v1";
export const COMPANY_KEY = "rea_active_company_id_v1";

if (typeof window !== "undefined") {
  localStorage.removeItem(ADMIN_TOKEN_KEY);
  localStorage.removeItem(ADMIN_INITIALS_KEY);
}

function getRouteCompanySlug() {
  if (typeof window === "undefined") return null;
  const routeSlug = window.location.pathname.split("/").filter(Boolean)[0]?.toLowerCase();
  return routeSlug && routeSlug !== "monitor" ? routeSlug : null;
}

function getConfiguredCompanySlug() {
  return import.meta.env?.VITE_REA_COMPANY_SLUG?.toLowerCase() || getRouteCompanySlug();
}

export function getCompanyHeaders() {
  if (typeof window === "undefined") return {};
  const companySlug = getConfiguredCompanySlug();
  const companyId = localStorage.getItem(COMPANY_KEY);
  const headers = {};
  if (companySlug) headers["X-Company-Slug"] = companySlug;
  else if (companyId) headers["X-Company-ID"] = companyId;
  const agentToken = sessionStorage.getItem(AGENT_TOKEN_KEY);
  if (agentToken) headers["X-Agent-Token"] = agentToken;
  try {
    const agent = JSON.parse(sessionStorage.getItem(AGENT_KEY) || "null");
    if (agent?.agent_initials) headers["X-Agent-Initials"] = agent.agent_initials;
  } catch (e) {}
  return headers;
}

export function getAdminHeaders() {
  if (typeof window === "undefined") return {};
  const token = sessionStorage.getItem(ADMIN_TOKEN_KEY);
  const initials = sessionStorage.getItem(ADMIN_INITIALS_KEY);
  // Remove credentials persisted by older releases.
  localStorage.removeItem(ADMIN_TOKEN_KEY);
  localStorage.removeItem(ADMIN_INITIALS_KEY);
  const companyId = localStorage.getItem(COMPANY_KEY);
  const headers = {};
  const agentToken = sessionStorage.getItem(AGENT_TOKEN_KEY);
  if (agentToken) headers["X-Agent-Token"] = agentToken;
  if (token) headers["X-Admin-Token"] = token;
  if (initials) headers["X-Admin-Initials"] = initials;
  const companySlug = getConfiguredCompanySlug();
  if (companySlug) headers["X-Company-Slug"] = companySlug;
  else if (companyId) headers["X-Company-ID"] = companyId;
  return headers;
}

export const DEFAULT_TEMPLATES = [
  // Tech Escalation Templates
  {
    id: 1,
    name: "Self Exclusion",
    body: "Account {customer_name} is requesting to be removed from self exclusion.",
    category_type: "tech_escalation",
    category: "Account Escalations",
    subcategory: "Self Exclusion",
  },
  {
    id: 2,
    name: "Account Verification",
    body: "Account {account_number} is facing error code 146, kindly assist.",
    category_type: "tech_escalation",
    category: "Account Escalations",
    subcategory: "Verification",
  },
  {
    id: 3,
    name: "Permanent Deactivation",
    body: "User {account_number} has requested for the permanent deactivation of his account because {reason}.",
    category_type: "tech_escalation",
    category: "Account Escalations",
    subcategory: "Deactivation",
  },
  {
    id: 4,
    name: "Processing Withdrawal",
    body: "{withdrawal_type} {payment_method} withdrawal of ${amount} from account number {account_number}; on {date} time {time}hrs.",
    category_type: "tech_escalation",
    category: "Payment Escalations",
    subcategory: "Withdrawal",
    placeholder_config: JSON.stringify({
      "withdrawal_type": {
        control_type: "combobox",
        mapped_target: "payment_method",
        options: ["Processing", "Pending"],
        mapping: {
          "Processing": "",
          "Pending": ["Ecocash", "Innbucks", "Omari"],
        },
      },
    }),
  },
  {
    id: 5,
    name: "Big Five Game Free Spins Escalation",
    body: "Account number {account_number} completed {animal?} on Big Five but has not seen his free spins on {:game}",
    category_type: "tech_escalation",
    category: "Game Escalations",
    subcategory: "Free Spins",
    placeholder_config: JSON.stringify({
      "animal?": {
        control_type: "combobox",
        mapped_target: ":game",
        options: ["Elephant", "Rhino", "Lion", "Buffalo", "Leopard"],
        mapping: {
          Elephant: "Big Game Slot",
          Rhino: "Stampede Slot",
          Lion: "King Jungle Slot",
          Buffalo: "Buffalo Gold",
          Leopard: "Leopard Riches",
        },
      },
    }),
  },
  // Customer Reply Templates
  {
    id: 5,
    name: "Standard Welcome Greeting",
    body: "Good {greeting} {customer_name}, my name is {agent_name} from Customer Support. How may I assist you today?",
    category_type: "customer_reply",
    category: "Agent Introductions",
    subcategory: "Welcome",
  },
  {
    id: 6,
    name: "Follow-up Response Greeting",
    body: "Hello {customer_name}, thank you for reaching back out. I'm {agent_name} and I'll be glad to continue assisting you.",
    category_type: "customer_reply",
    category: "Agent Introductions",
    subcategory: "Follow-up",
  },
  {
    id: 7,
    name: "Deposit Under Review",
    body: "Hi {customer_name}, your deposit of ${amount} is currently being processed by our financial partner. Reference: {reference_no}.",
    category_type: "customer_reply",
    category: "Transactions",
    subcategory: "Deposit",
  },
  {
    id: 8,
    name: "Withdrawal Status Update",
    body: "Hi {customer_name}, your withdrawal request for ${amount} (Ref: {reference_no}) has been approved and sent to your account.",
    category_type: "customer_reply",
    category: "Transactions",
    subcategory: "Withdrawal",
  },
  {
    id: 9,
    name: "Password Reset Instructions",
    body: "Hi {customer_name}, a password reset link has been dispatched to your registered email address. Please follow the instructions to secure your account.",
    category_type: "customer_reply",
    category: "Security",
    subcategory: "Password Reset",
  },
  {
    id: 10,
    name: "KYC Document Request",
    body: "Hi {customer_name}, to complete your account verification, please upload your proof of ID and address in the portal.",
    category_type: "customer_reply",
    category: "Security",
    subcategory: "Verification",
  },
  {
    id: 11,
    name: "Game Cache Troubleshooting",
    body: "Hi {customer_name}, if you're experiencing display issues with {game_title}, please clear your browser cache or switch to Google Chrome.",
    category_type: "customer_reply",
    category: "Games",
    subcategory: "Troubleshooting",
  },
];

export const DEFAULT_AGENTS = [
  { id: 1, agent: "System Administrator", agent_name: "Sys_Admin", agent_initials: "SA", is_admin: true, is_active: true },
  { id: 2, agent: "Chris Whyt", agent_name: "Chris", agent_initials: "CW", is_admin: false, is_active: true },
];

export function generateInitials(name) {
  if (!name) return "";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return parts.map((p) => p[0]).join("").slice(0, 3).toUpperCase();
}

export function escapeForTelegramMarkdownV2(text) {
  if (!text) return "";
  return text.replace(/[_*[\]()~`>#+\-=|{}.!]/g, "\\$&");
}

export function formatDateTimeString(val, controlType = "text", dateFormat = "") {
  if (val === null || val === undefined) return "";
  const strVal = String(val).trim();
  if (!strVal) return "";

  // Guard: If controlType is not explicitly a date/time picker, return raw text value directly
  if (!["date", "time", "datetime"].includes(controlType)) {
    return strVal;
  }

  // Enforce no colons for Time Picker (time only) control
  if (controlType === "time") {
    return strVal.replace(/:/g, "");
  }

  // Check if string matches YYYY-MM-DD, DD/MM/YYYY, DD.MM.YYYY, DD-MM-YYYY, or ISO datetime
  const dtMatch = strVal.match(/^(?:(\d{4})[-/.](\d{2})[-/.](\d{2})|(\d{2})[/.-](\d{2})[/.-](\d{4}))(?:[T\s](\d{2}):?(\d{2}))?/);

  // NOTE: variables declared first so the YYMMDD branch below can assign into them safely
  let YYYY = "2026", MM = "01", DD = "01", HH = "00", mm = "00";
  let parsedByYYMMDD = false;

  if (dtMatch) {
    if (dtMatch[1]) {
      YYYY = dtMatch[1];
      MM = dtMatch[2];
      DD = dtMatch[3];
      if (dtMatch[7]) HH = dtMatch[7];
      if (dtMatch[8]) mm = dtMatch[8];
    } else if (dtMatch[4]) {
      DD = dtMatch[4];
      MM = dtMatch[5];
      YYYY = dtMatch[6];
      if (dtMatch[7]) HH = dtMatch[7];
      if (dtMatch[8]) mm = dtMatch[8];
    }
  } else {
    // Try to parse a compact 6-digit YYMMDD string (e.g. "260828" from MP260828.1718.T4291255)
    const yymmddMatch = strVal.match(/^(\d{2})(\d{2})(\d{2})$/);
    if (yymmddMatch) {
      YYYY = `20${yymmddMatch[1]}`;
      MM = yymmddMatch[2];
      DD = yymmddMatch[3];
      parsedByYYMMDD = true;
    } else {
      // If the input value is non-date text (e.g., agent name, customer name, manual text), return as-is
      const isNumericOnly = /^\d+$/.test(strVal.replace(/[/.:-]/g, ""));
      const isDateParsable = !isNaN(Date.parse(strVal));
      if (!isNumericOnly && !isDateParsable) {
        return strVal;
      }
      // Fallback extraction from system date if raw string doesn't match full ISO pattern
      const now = new Date();
      YYYY = String(now.getFullYear());
      MM = String(now.getMonth() + 1).padStart(2, "0");
      DD = String(now.getDate()).padStart(2, "0");
      HH = String(now.getHours()).padStart(2, "0");
      mm = String(now.getMinutes()).padStart(2, "0");
    }
  }

  if (dateFormat && dateFormat !== "default") {
    let out = dateFormat;
    out = out.replace(/YYYY/g, YYYY);
    out = out.replace(/MM/g, MM);
    out = out.replace(/DD/g, DD);
    out = out.replace(/HH/g, HH);
    out = out.replace(/mm/g, mm);
    if (controlType === "time") {
      out = out.replace(/:/g, "");
    }
    return out;
  }

  // Enforce DD/MM/YYYY format for Date Picker (date only) control
  if (controlType === "date") {
    return `${DD}/${MM}/${YYYY}`;
  }

  return `${DD}/${MM}/${YYYY} ${HH}:${mm}`;
}

export function sanitizeAccountNumber(val) {
  if (val === null || val === undefined) return "";
  const cleaned = String(val).replace(/\s+/g, "");
  const idx = cleaned.indexOf("7");
  if (idx === -1) return "";
  return cleaned.slice(idx);
}

/**
 * Converts any supported date string into "YYYY-MM-DD" format required by <input type="date">.
 * Accepts: YYMMDD (6 digits), DD/MM/YYYY, DD.MM.YYYY, DD-MM-YYYY, YYYY-MM-DD.
 * Returns "" if the input cannot be parsed as a date.
 */
export function toHTMLDateValue(val) {
  if (val === null || val === undefined) return "";
  const s = String(val).trim();
  if (!s) return "";

  // YYYY-MM-DD — already in the correct format
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  // YYYY-MM-DDTHH:mm or YYYY-MM-DD HH:mm or YYYY/MM/DD
  const isoMatch = s.match(/^(\d{4})[-/.](\d{2})[-/.](\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2].padStart(2, "0")}-${isoMatch[3].padStart(2, "0")}`;

  // DD/MM/YYYY, DD.MM.YYYY, DD-MM-YYYY
  const ddmmyyyy = s.match(/^(\d{2})[/.\-](\d{2})[/.\-](\d{4})$/);
  if (ddmmyyyy) return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;

  // YYMMDD (6 digits, e.g. "260828" from MP260828...)
  const yymmdd = s.match(/^(\d{2})(\d{2})(\d{2})$/);
  if (yymmdd) return `20${yymmdd[1]}-${yymmdd[2]}-${yymmdd[3]}`;

  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  return "";
}

/**
 * Converts any supported time string into "HH:mm" format required by <input type="time">.
 * Accepts: HH:mm, HH:mm:ss, HHMM (4 digits), ISO datetime strings.
 * Returns "" if the input cannot be parsed.
 */
export function toHTMLTimeValue(val) {
  if (val === null || val === undefined) return "";
  const s = String(val).trim();
  if (!s) return "";

  // HH:mm format (e.g. "14:30")
  if (/^\d{2}:\d{2}$/.test(s)) return s;

  // HH:mm:ss format (e.g. "14:30:00")
  if (/^\d{2}:\d{2}:\d{2}$/.test(s)) return s.slice(0, 5);

  // HHMM format (4 digits, e.g. "1430" or "0915")
  if (/^\d{4}$/.test(s)) {
    return `${s.slice(0, 2)}:${s.slice(2, 4)}`;
  }

  // ISO string or timestamp with time (e.g. "2026-08-31T14:30:00")
  const dtMatch = s.match(/[T\s](\d{2}):(\d{2})/);
  if (dtMatch) {
    return `${dtMatch[1]}:${dtMatch[2]}`;
  }

  return "";
}

export function getDateAutoValues() {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, "0");
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const y = String(now.getFullYear());
  const h = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  const monthName = now.toLocaleString("default", { month: "long" });

  const hoursNum = now.getHours();
  let greeting = "morning";
  if (hoursNum >= 12 && hoursNum < 17) {
    greeting = "afternoon";
  } else if (hoursNum >= 17) {
    greeting = "evening";
  }
  const greetingCap = greeting.charAt(0).toUpperCase() + greeting.slice(1);

  return {
    day: d,
    date: d,
    dd: d,
    day_number: d,
    day_num: d,
    month: m,
    month_number: m,
    month_num: m,
    month_name: monthName,
    mm: m,
    year: y,
    yyyy: y,
    yy: y.slice(-2),
    time: `${h}${min}`,
    time_24: `${h}${min}`,
    time24: `${h}${min}`,
    time_24h: `${h}${min}`,
    time24h: `${h}${min}`,
    time_24_hour: `${h}${min}`,
    time_24hour: `${h}${min}`,
    hh: h,
    min: min,
    minute: min,
    minutes: min,
    greeting: greeting,
    Greeting: greetingCap,
    greeting_time: greeting,
    greeting_period: greeting,
    time_of_day: greeting,
    tod: greeting,
    good_greeting: `Good ${greeting}`,
    Good_greeting: `Good ${greetingCap}`,
  };
}

export function splitIntoSentences(text) {
  if (!text || typeof text !== "string") return [];
  const trimmed = text.trim();
  if (!trimmed) return [];
  const matches = trimmed.match(/[^.!?\n]+[.!?\n]+/g);
  if (!matches || matches.length === 0) return [trimmed];
  const sentences = matches.map((s) => s.trim()).filter(Boolean);

  const matchedLength = matches.reduce((acc, curr) => acc + curr.length, 0);
  if (matchedLength < trimmed.length) {
    const remainder = trimmed.slice(matchedLength).trim();
    if (remainder) sentences.push(remainder);
  }

  return sentences.length > 0 ? sentences : [trimmed];
}

export function resolveConditionalMappings(placeholders = [], parsedConfig = {}, values = {}) {
  const resolvedValues = { ...values };
  const mappedTargetKeys = new Set();
  const dynamicOptionsMap = {};
  const silencedTargetKeys = new Set();

  // Automatically classify any target placeholders starting with ':' as mapped targets
  (placeholders || []).forEach((p) => {
    if (p.startsWith(":")) {
      mappedTargetKeys.add(p);
      mappedTargetKeys.add(p.slice(1));
    }
  });

  (placeholders || []).forEach((ph) => {
    const cfg = parsedConfig?.[ph];
    const isTrigger = ph.endsWith("?") || (Boolean(cfg?.mapped_target) && cfg.mapped_target.trim() !== "");

    if (isTrigger) {
      let targetKey = cfg?.mapped_target;
      if (!targetKey && ph.endsWith("?")) {
        const baseName = ph.replace(/\?$/, "");
        const exactMatch = (placeholders || []).find(
          (p) => p === `:${baseName}` || (p.startsWith(":") && p.slice(1) === baseName) || p === baseName
        );
        const firstColonTarget = (placeholders || []).find((p) => p.startsWith(":"));
        targetKey = exactMatch || firstColonTarget || `:${baseName}`;
      }

      if (targetKey && targetKey.trim() !== "") {
        const rawTarget = targetKey.trim();
        const cleanName = rawTarget.replace(/^:/, "");
        const colonName = ":" + cleanName;

        mappedTargetKeys.add(rawTarget);
        mappedTargetKeys.add(cleanName);
        mappedTargetKeys.add(colonName);

        const triggerVal = values[ph] ?? resolvedValues[ph] ?? cfg?.options?.[0] ?? "";
        let mappingResult = undefined;

        if (cfg?.mapping && typeof cfg.mapping === "object" && triggerVal) {
          mappingResult = cfg.mapping[triggerVal];
        } else if (Array.isArray(cfg?.options) && Array.isArray(cfg?.mapped_options) && triggerVal) {
          const idx = cfg.options?.indexOf ? cfg.options.indexOf(triggerVal) : -1;
          if (idx !== -1 && cfg.mapped_options[idx] !== undefined) {
            mappingResult = cfg.mapped_options[idx];
          }
        }

        if (mappingResult !== undefined && mappingResult !== null) {
          if (Array.isArray(mappingResult) && mappingResult.length > 0) {
            dynamicOptionsMap[rawTarget] = mappingResult;
            dynamicOptionsMap[cleanName] = mappingResult;
            dynamicOptionsMap[colonName] = mappingResult;

            const selectedVal = values[cleanName] || values[rawTarget] || values[colonName];
            const activeVal = (selectedVal && mappingResult.includes(selectedVal)) ? selectedVal : mappingResult[0];

            resolvedValues[rawTarget] = activeVal;
            resolvedValues[cleanName] = activeVal;
            resolvedValues[colonName] = activeVal;
          } else if (typeof mappingResult === "string") {
            const trimmedVal = mappingResult.trim();
            if (trimmedVal.includes(",")) {
              const opts = trimmedVal.split(",").map((s) => s.trim()).filter(Boolean);
              if (opts.length > 1) {
                dynamicOptionsMap[rawTarget] = opts;
                dynamicOptionsMap[cleanName] = opts;
                dynamicOptionsMap[colonName] = opts;

                const selectedVal = values[cleanName] || values[rawTarget] || values[colonName];
                const activeVal = (selectedVal && opts.includes(selectedVal)) ? selectedVal : opts[0];

                resolvedValues[rawTarget] = activeVal;
                resolvedValues[cleanName] = activeVal;
                resolvedValues[colonName] = activeVal;
              } else {
                resolvedValues[rawTarget] = trimmedVal;
                resolvedValues[cleanName] = trimmedVal;
                resolvedValues[colonName] = trimmedVal;
              }
            } else if (trimmedVal === "" || trimmedVal === "''" || trimmedVal === '""') {
              resolvedValues[rawTarget] = "";
              resolvedValues[cleanName] = "";
              resolvedValues[colonName] = "";

              silencedTargetKeys.add(rawTarget);
              silencedTargetKeys.add(cleanName);
              silencedTargetKeys.add(colonName);
            } else {
              resolvedValues[rawTarget] = trimmedVal;
              resolvedValues[cleanName] = trimmedVal;
              resolvedValues[colonName] = trimmedVal;
            }
          }
        }
      }
    }
  });

  return { resolvedValues, mappedTargetKeys, dynamicOptionsMap, silencedTargetKeys };
}

// Helper fetch wrapper checking json content-type safely with timeout
async function safeFetchJson(url, options = {}) {
  const headers = { ...getCompanyHeaders(), ...(options.headers || {}) };
  const timeoutMs = options.timeoutMs || 4000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...options,
      headers,
      signal: options.signal || controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const ct = res.headers.get("content-type");
      if (ct && ct.includes("application/json")) {
        return await res.json();
      }
    }
    return null;
  } catch (err) {
    clearTimeout(timer);
    return null;
  }
}

export async function fetchHealthApi(timeoutMs = 4000) {
  return await safeFetchJson(`${API_BASE}/health`, { timeoutMs });
}

export async function fetchCompaniesApi() {
  return await safeFetchJson(`${API_BASE}/companies`, { headers: getAdminHeaders() });
}

export function parseApiError(errData, fallback = "Operation failed") {
  if (!errData) return fallback;
  if (typeof errData.detail === "string") return errData.detail;
  if (Array.isArray(errData.detail) && errData.detail.length > 0) {
    const first = errData.detail[0];
    if (typeof first?.msg === "string") return first.msg;
  }
  if (typeof errData.message === "string") return errData.message;
  return fallback;
}

export async function createCompanyApi(payload) {
  const res = await fetch(`${API_BASE}/companies`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAdminHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to create company"));
  }
  return await res.json();
}

export async function updateCompanyApi(id, payload) {
  const res = await fetch(`${API_BASE}/companies/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...getAdminHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to update company"));
  }
  return await res.json();
}

export async function fetchCompanyBySlugApi(slug) {
  const res = await fetch(`${API_BASE}/companies/by-slug/${encodeURIComponent(slug)}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw Object.assign(new Error("Company lookup failed"), { status: res.status });
  return res.json();
}

export async function verifySuperAdminPinApi(pin) {
  const res = await fetch(`${API_BASE}/superadmin/verify-pin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pin }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Invalid Super Admin PIN"));
  }
  return await res.json();
}

export async function requestSuperAdminPinResetApi(email) {
  const res = await fetch(`${API_BASE}/superadmin/request-pin-reset`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Email verification failed"));
  }
  return await res.json();
}

export async function resetSuperAdminPinApi(token, newPin) {
  const res = await fetch(`${API_BASE}/superadmin/reset-pin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, new_pin: newPin }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to reset Super Admin PIN"));
  }
  return await res.json();
}

export async function updateSuperAdminSettingsApi(payload) {
  const res = await fetch(`${API_BASE}/superadmin/update-settings`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAdminHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to update Super Admin settings"));
  }
  return await res.json();
}

export async function resetCompanyAdminPinApi(companyId, agentId, newPin) {
  const res = await fetch(`${API_BASE}/superadmin/reset-company-admin-pin`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAdminHeaders() },
    body: JSON.stringify({ company_id: companyId, agent_id: agentId, new_pin: newPin }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to reset Company Admin PIN"));
  }
  return await res.json();
}

export async function fetchTemplatesApi() {
  return await safeFetchJson(`${API_BASE}/templates`, { headers: getCompanyHeaders() });
}

export async function createTemplateApi(payload) {
  const res = await fetch(`${API_BASE}/templates`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAdminHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to create template"));
  }
  return await res.json();
}

export async function updateTemplateApi(id, payload) {
  const res = await fetch(`${API_BASE}/templates/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...getAdminHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to update template"));
  }
  return await res.json();
}

export async function deleteTemplateApi(id) {
  const res = await fetch(`${API_BASE}/templates/${id}`, {
    method: "DELETE",
    headers: { ...getAdminHeaders() },
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to delete template"));
  }
  return true;
}

export async function importTemplatesApi(payload) {
  const res = await fetch(`${API_BASE}/import`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAdminHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Import failed"));
  }
  return await res.json();
}

export async function deduplicateTemplatesApi() {
  const res = await fetch(`${API_BASE}/templates/deduplicate`, {
    method: "POST",
    headers: { ...getAdminHeaders() },
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Deduplication failed"));
  }
  return await res.json();
}

export async function batchDeleteTemplatesApi(templateIds) {
  const res = await fetch(`${API_BASE}/templates/batch-delete`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAdminHeaders() },
    body: JSON.stringify({ template_ids: templateIds }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Batch deletion failed"));
  }
  return await res.json();
}

export async function fetchAgentsApi() {
  return await safeFetchJson(`${API_BASE}/agents`);
}

// Admin only: includes deactivated profiles so they can be seen and reactivated.
export async function fetchAllAgentsApi() {
  return await safeFetchJson(`${API_BASE}/agents/all`, { headers: getAdminHeaders() });
}

export async function fetchTimetableArchiveApi(agentInitials) {
  return await safeFetchJson(`${API_BASE}/timetables/archive`, {
    headers: { "X-Agent-Initials": agentInitials || "" },
  });
}

export async function fetchMyTimetableApi(agentInitials, year, month) {
  const params = new URLSearchParams({ year: String(year), month: String(month) });
  return await safeFetchJson(`${API_BASE}/timetables/me?${params}`, {
    headers: { "X-Agent-Initials": agentInitials || "" },
  });
}

export async function fetchMasterTimetableApi(agentInitials, year, month, weekStart) {
  const params = new URLSearchParams({ year: String(year), month: String(month), week_start: weekStart });
  return await safeFetchJson(`${API_BASE}/timetables/master?${params}`, {
    headers: { "X-Agent-Initials": agentInitials || "" },
  });
}

export async function fetchShiftMatesApi(agentInitials, date, year, month) {
  const params = new URLSearchParams({ date, year: String(year), month: String(month) });
  return await safeFetchJson(`${API_BASE}/timetables/shift-mates?${params}`, {
    headers: { "X-Agent-Initials": agentInitials || "" },
  });
}

export async function fetchAdminTimetableArchiveApi() {
  return await safeFetchJson(`${API_BASE}/timetables/admin/archive`, { headers: getAdminHeaders() });
}

export async function importTimetableApi(payload) {
  const res = await fetch(`${API_BASE}/timetables/import`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAdminHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Unable to import timetable"));
  }
  return await res.json();
}

export async function createAgentApi(payload) {
  const res = await fetch(`${API_BASE}/agents`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAdminHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to create agent"));
  }
  return await res.json();
}

export async function updateAgentApi(id, payload) {
  const res = await fetch(`${API_BASE}/agents/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...getAdminHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to update agent"));
  }
  return await res.json();
}

// Admin only: saves the order agents are listed in on the Welcome screen.
export async function reorderAgentsApi(agentIds) {
  const res = await fetch(`${API_BASE}/agents/reorder`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...getAdminHeaders() },
    body: JSON.stringify({ agent_ids: agentIds }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to save the agent order"));
  }
  return await res.json();
}

export async function deleteAgentApi(id) {
  const res = await fetch(`${API_BASE}/agents/${id}`, {
    method: "DELETE",
    headers: { ...getAdminHeaders() },
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to delete agent"));
  }
  return true;
}

export async function resetAgentPinApi(id) {
  const res = await fetch(`${API_BASE}/agents/${id}/reset-pin`, {
    method: "POST",
    headers: { ...getAdminHeaders() },
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to reset agent PIN"));
  }
  return await res.json();
}

export async function verifyAgentPinApi(agentInitials, pin) {
  const res = await fetch(`${API_BASE}/agents/verify-pin`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getCompanyHeaders() },
    body: JSON.stringify({ agent_initials: agentInitials, pin }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    return { valid: false, detail: parseApiError(errData, "PIN verification failed") };
  }
  return await res.json();
}

export async function changeAgentPinApi(agentInitials, currentPin, newPin, setupToken = null) {
  const companyHeaders = getCompanyHeaders();
  if (setupToken) companyHeaders["X-Agent-Token"] = setupToken;
  const res = await fetch(`${API_BASE}/agents/change-pin`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...companyHeaders },
    body: JSON.stringify({ agent_initials: agentInitials, pin: currentPin, new_pin: newPin }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to update PIN"));
  }
  return await res.json();
}

export async function fetchAgentSessionApi() {
  const res = await fetch(`${API_BASE}/agents/session`, { headers: getCompanyHeaders() });
  if (!res.ok) return null;
  return await res.json();
}

export async function fetchSuggestionsApi() {
  return await safeFetchJson(`${API_BASE}/suggestions`, { headers: getCompanyHeaders() });
}

export async function createSuggestionApi(payload) {
  const res = await fetch(`${API_BASE}/suggestions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getCompanyHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to submit suggestion"));
  }
  return await res.json();
}

export async function approveSuggestionApi(id) {
  const res = await fetch(`${API_BASE}/suggestions/${id}/approve`, {
    method: "POST",
    headers: { ...getAdminHeaders() },
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Approval failed"));
  }
  return await res.json();
}

export async function rejectSuggestionApi(id) {
  const res = await fetch(`${API_BASE}/suggestions/${id}/reject`, {
    method: "POST",
    headers: { ...getAdminHeaders() },
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Rejection failed"));
  }
  return await res.json();
}

export async function deleteSuggestionApi(id) {
  const res = await fetch(`${API_BASE}/suggestions/${id}`, {
    method: "DELETE",
    headers: { ...getAdminHeaders() },
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Deletion failed"));
  }
  return await res.json();
}

export async function fetchFavoritesApi(initials) {
  return await safeFetchJson(`${API_BASE}/favorites/${initials}`);
}

export async function toggleFavoriteApi(initials, id) {
  return await safeFetchJson(`${API_BASE}/favorites/${initials}/${id}`, { method: "POST" });
}

export async function fetchHistoryApi(initials) {
  return await safeFetchJson(`${API_BASE}/history/${initials}`);
}

export async function recordHistoryApi(initials, id) {
  return await safeFetchJson(`${API_BASE}/history/${initials}/${id}`, { method: "POST" });
}

export async function createSupportRequestApi(payload) {
  const res = await fetch(`${API_BASE}/support-requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to submit support request"));
  }
  return await res.json();
}

export async function fetchSupportRequestsApi() {
  return await safeFetchJson(`${API_BASE}/support-requests`, {
    headers: { ...getAdminHeaders() },
  });
}

export async function updateSupportRequestStatusApi(id, status) {
  const res = await fetch(`${API_BASE}/support-requests/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...getAdminHeaders() },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to update support request status"));
  }
  return await res.json();
}

// --- SHIFT ISSUE REGISTER (SIR) API ---

export async function fetchSirShiftsApi() {
  return await safeFetchJson(`${API_BASE}/sir/shifts`, { headers: getCompanyHeaders() });
}

export async function createSirShiftApi(payload) {
  const res = await fetch(`${API_BASE}/sir/shifts`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getCompanyHeaders(), ...getAdminHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to create shift configuration"));
  }
  return await res.json();
}

export async function updateSirShiftApi(id, payload) {
  const res = await fetch(`${API_BASE}/sir/shifts/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...getCompanyHeaders(), ...getAdminHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to update shift configuration"));
  }
  return await res.json();
}

export async function deleteSirShiftApi(id) {
  const res = await fetch(`${API_BASE}/sir/shifts/${id}`, {
    method: "DELETE",
    headers: { ...getCompanyHeaders(), ...getAdminHeaders() },
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to delete shift configuration"));
  }
  return await res.json();
}

export async function fetchSirTargetsApi() {
  return await safeFetchJson(`${API_BASE}/sir/targets`, { headers: getCompanyHeaders() });
}

export async function createSirTargetApi(payload) {
  const res = await fetch(`${API_BASE}/sir/targets`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getCompanyHeaders(), ...getAdminHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to create escalation target"));
  }
  return await res.json();
}

export async function deleteSirTargetApi(id) {
  const res = await fetch(`${API_BASE}/sir/targets/${id}`, {
    method: "DELETE",
    headers: { ...getCompanyHeaders(), ...getAdminHeaders() },
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to delete escalation target"));
  }
  return await res.json();
}

export async function fetchSirIssuesApi() {
  return await safeFetchJson(`${API_BASE}/sir/issues`, { headers: getCompanyHeaders() });
}

export async function createSirIssueApi(payload) {
  const res = await fetch(`${API_BASE}/sir/issues`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getCompanyHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to record shift issue"));
  }
  return await res.json();
}

export async function updateSirIssueApi(id, payload) {
  const res = await fetch(`${API_BASE}/sir/issues/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...getCompanyHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to update shift issue"));
  }
  return await res.json();
}

export async function deleteSirIssueApi(id) {
  const res = await fetch(`${API_BASE}/sir/issues/${id}`, {
    method: "DELETE",
    headers: getCompanyHeaders(),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to delete shift issue"));
  }
  return await res.json();
}

// --- PRIVATE NOTES API ENDPOINTS ---

export async function fetchPrivateNotesApi(agentInitials) {
  const headers = { ...getCompanyHeaders() };
  if (agentInitials) headers["X-Agent-Initials"] = agentInitials;
  return await safeFetchJson(`${API_BASE}/private-notes`, { headers });
}

export async function createPrivateNoteApi(payload, agentInitials) {
  const headers = { "Content-Type": "application/json", ...getCompanyHeaders() };
  if (agentInitials) headers["X-Agent-Initials"] = agentInitials;
  const res = await fetch(`${API_BASE}/private-notes`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to create private note"));
  }
  return await res.json();
}

export async function updatePrivateNoteApi(id, payload, agentInitials) {
  const headers = { "Content-Type": "application/json", ...getCompanyHeaders() };
  if (agentInitials) headers["X-Agent-Initials"] = agentInitials;
  const res = await fetch(`${API_BASE}/private-notes/${id}`, {
    method: "PUT",
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to update private note"));
  }
  return await res.json();
}

export async function deletePrivateNoteApi(id, agentInitials) {
  const headers = { ...getCompanyHeaders() };
  if (agentInitials) headers["X-Agent-Initials"] = agentInitials;
  const res = await fetch(`${API_BASE}/private-notes/${id}`, {
    method: "DELETE",
    headers,
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to delete private note"));
  }
  return await res.json();
}

export async function fetchPrivateNoteCategoriesApi(agentInitials) {
  const headers = { ...getCompanyHeaders() };
  if (agentInitials) headers["X-Agent-Initials"] = agentInitials;
  return await safeFetchJson(`${API_BASE}/private-notes/categories`, { headers });
}

export async function createPrivateNoteCategoryApi(categoryName, agentInitials) {
  const headers = { "Content-Type": "application/json", ...getCompanyHeaders() };
  if (agentInitials) headers["X-Agent-Initials"] = agentInitials;
  const res = await fetch(`${API_BASE}/private-notes/categories`, {
    method: "POST",
    headers,
    body: JSON.stringify({ name: categoryName }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to create category"));
  }
  return await res.json();
}

export async function deletePrivateNoteCategoryApi(categoryName, agentInitials) {
  const headers = { ...getCompanyHeaders() };
  if (agentInitials) headers["X-Agent-Initials"] = agentInitials;
  const res = await fetch(`${API_BASE}/private-notes/categories/${encodeURIComponent(categoryName)}`, {
    method: "DELETE",
    headers,
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to delete category"));
  }
  return await res.json();
}

export async function trackPrivateNoteUsageApi(id) {
  const res = await fetch(`${API_BASE}/private-notes/${id}/use`, {
    method: "POST",
    headers: getCompanyHeaders(),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(parseApiError(errData, "Failed to track private note usage"));
  }
  return await res.json();
}

export async function fetchAgentUserDataApi(agentInitials) {
  if (!agentInitials) return null;
  return await safeFetchJson(`${API_BASE}/api/agent-data`);
}

export async function saveAgentUserDataApi(payload) {
  if (!payload || !payload.agent_initials) return null;
  try {
    const res = await fetch(`${API_BASE}/api/agent-data`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getCompanyHeaders(),
      },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const ct = res.headers.get("content-type");
      if (ct && ct.includes("application/json")) {
        return await res.json();
      }
    }
  } catch (e) {
    console.error("Error saving agent user data:", e);
  }
  return null;
}

export function fetchReportingApi() {
  return safeFetchJson(`${API_BASE}/sir/reporting`);
}

export async function saveReportingApi(settings) {
  const response = await fetch(`${API_BASE}/sir/reporting`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...getAdminHeaders() },
    body: JSON.stringify(settings),
  });
  if (!response.ok) throw new Error(parseApiError(await response.json().catch(() => null), "Retry saving."));
  return response.json();
}

export async function importTextNotesApi(notes) {
  const headers=getCompanyHeaders();
  const response=await fetch(API_BASE+"/private-notes/import-text",{
    method:"POST", headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(notes)
  });
  // Older deployments only expose the single-note API. Keep writes ordered.
  if ([404,405].includes(response.status)) {
    const ids=[];
    for (const note of notes) {
      if (getCompanyHeaders()["X-Agent-Token"]!==headers["X-Agent-Token"]) throw new Error("Session changed.");
      const saved=await createPrivateNoteApi(note,headers["X-Agent-Initials"]);
      ids.push(saved.id);
    }
    return ids;
  }
  if (!response.ok) throw new Error("Could not complete the import. Check your connection and retry.");
  return (await response.json()).ids;
}

export async function reshapeNoteApi(note,previous,offset) {
  const params=new URLSearchParams({note_id:note.raw_id});
  if(previous) params.set("previous_id",previous.raw_id);
  const data=previous ? {previous_body:previous.body} :
    {left:note.body.slice(0,offset),right:note.body.slice(offset)};
  const res=await fetch(API_BASE+"/private-notes/reshape?"+params,{
    method:"POST",headers:{...getCompanyHeaders(),"Content-Type":"application/json"},
    body:JSON.stringify({body:note.body,...data})
  });
  if(!res.ok) throw new Error(res.status===409?"Notes changed. Refresh and try again.":"Could not save. Check that the REA server is up to date.");
}
