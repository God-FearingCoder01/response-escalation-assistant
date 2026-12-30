import { API_BASE, AGENT_KEY, AGENT_TOKEN_KEY } from "../services/api";

export const SHIFT_KEY = "rea_shift_v1";
export const shiftStore = () => globalThis.chrome?.storage?.session;

// The server verifies the signature and revocation status. The client deadline
// can only shorten the lifetime, and never starts over on panel reopen.
export function deadline(token) {
  try {
    const encoded = token.split(".")[0].replace(/-/g, "+").replace(/_/g, "/");
    const {iat,exp,setup} = JSON.parse(atob(encoded));
    if (setup || !Number.isSafeInteger(iat) || !Number.isSafeInteger(exp)) return 0;
    return Math.min(exp,iat+9*3600)*1000;
  } catch { return 0; }
}

export function cacheShift(agent,token) {
  sessionStorage.setItem(AGENT_KEY,JSON.stringify(agent));
  sessionStorage.setItem(AGENT_TOKEN_KEY,token);
}

export function clearPanel(){
  sessionStorage.removeItem(AGENT_KEY);
  sessionStorage.removeItem(AGENT_TOKEN_KEY);
  sessionStorage.removeItem("rea_agent_setup_session_v1");
}

export async function saveShift(agent,token) {
  if (deadline(token)<=Date.now()) throw new Error("Session expired. Please sign in again.");
  if (webWorkspace()) {
    const result=await webRequest("start",null,token);
    if (!result?.id) throw new Error("Unable to start your shift. Please retry.");
    sessionStorage.setItem(WEB_SHIFT,result.id);
    localStorage.setItem(WEB_SHIFT,result.id);
  }
  cacheShift(agent,token);
  await shiftStore()?.set({[SHIFT_KEY]:{agent,token}});
}

export async function readShift() {
  const store=shiftStore();
  if (store) return (await store.get(SHIFT_KEY))[SHIFT_KEY];
  if (webWorkspace()) {
    const id=localStorage.getItem(WEB_SHIFT);
    if (!id) return null;
    const shift=await webRequest("resume",id);
    if (!shift || localStorage.getItem(WEB_SHIFT)!==id) return null;
    sessionStorage.setItem(WEB_SHIFT,id);
    return shift;
  }
  return {agent:JSON.parse(sessionStorage.getItem(AGENT_KEY)||"null"),token:sessionStorage.getItem(AGENT_TOKEN_KEY)};
}

export async function endShift() {
  const token=sessionStorage.getItem(AGENT_TOKEN_KEY);
  clearPanel();
  const id=sessionStorage.getItem(WEB_SHIFT);
  sessionStorage.removeItem(WEB_SHIFT);
  if (webWorkspace() && id && localStorage.getItem(WEB_SHIFT)===id) {
    localStorage.removeItem(WEB_SHIFT);
    await webRequest("end",id).catch(()=>null);
  }
  const store=shiftStore();
  if (store && (await store.get(SHIFT_KEY))[SHIFT_KEY]?.token===token)
    await store.remove(SHIFT_KEY);
}

// Only a non-secret shift identifier is shared across tabs. The credential
// needed to resume stays in a browser-session, HttpOnly cookie.
export const WEB_SHIFT="rea_web_shift_id";
export function webWorkspace() {
  const slug=location.pathname.split("/")[1];
  return !shiftStore() && slug && slug!=="monitor" && new URL(API_BASE).origin===location.origin;
}
async function webRequest(action,id,token) {
  const headers={"X-Company-Slug":location.pathname.split("/")[1],"X-REA-Shift":action};
  if (id) headers["X-REA-Session"]=id;
  if (token) headers["X-Agent-Token"]=token;
  const res=await fetch("/agents/shift",{method:"POST",headers,cache:"no-store"});
  if (!res.ok) return null;
  return res.json();
}
