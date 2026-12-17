import { useEffect, useRef, useState } from "react";

const PREFIX = "rea:draft:1:";
const LIFETIME = 4 * 60 * 60 * 1000;

function owner(agent) {
  return agent?.company_id && agent?.id ? PREFIX + agent.company_id + ":" + agent.id + ":" : null;
}

function read(key) {
  const raw = sessionStorage.getItem(key);
  if (!raw) return null;
  try {
    const record = JSON.parse(raw);
    if (record.expires > Date.now()) return record;
  } catch { /* Invalid or expired records are discarded below. */ }
  sessionStorage.removeItem(key);
  return null;
}

export function pruneExpiredDrafts() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(PREFIX)) read(key);
    }
  } catch { /* Individual forms report unavailable storage. */ }
}

export function clearAgentDrafts(agent) {
  const prefix = owner(agent);
  if (!prefix) return;
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(prefix)) sessionStorage.removeItem(key);
    }
  } catch { /* Browser storage may be unavailable. */ }
}

// A new form's initial values must never overwrite a recoverable draft.
export function useDraft(agent, scope, data, restore) {
  const key = owner(agent) && scope ? owner(agent) + scope : null;
  const serialized = JSON.stringify(data);
  const previous = useRef({});
  const [state, setState] = useState({});
  const status = state.key === key ? state.status : null;

  useEffect(() => {
    if (!key) {
      previous.current = {};
      setState({});
      return;
    }
    try {
      if (previous.current.key !== key) {
        previous.current = { key, serialized };
        if (read(key)) {
          setState({ key, status: "pending" });
          return;
        }
        // The extractor can populate a different template in the same render.
        if (!scope.startsWith("parameters:") || data === null) {
          setState({ key });
          return;
        }
      } else {
        if (previous.current.serialized === serialized || status === "pending") return;
        previous.current.serialized = serialized;
      }
      if (data === null) {
        sessionStorage.removeItem(key);
        setState({ key });
      } else {
        sessionStorage.setItem(key, JSON.stringify({ data, expires: Date.now() + LIFETIME }));
        setState({ key, status: "saved" });
      }
    } catch {
      setState({ key, status: "error" });
    }
  }, [key, serialized, status]);

  function discard(resetBaseline = false) {
    if (!key) return;
    try {
      sessionStorage.removeItem(key);
      if (resetBaseline === true) previous.current = {};
      setState({ key });
    } catch { setState({ key, status: "error" }); }
  }

  function resume() {
    try {
      const record = read(key);
      if (!record) return setState({ key, status: "expired" });
      restore(record.data);
      setState({ key, status: "saved" });
    } catch { setState({ key, status: "error" }); }
  }

  return { status, discard, resume };
}
