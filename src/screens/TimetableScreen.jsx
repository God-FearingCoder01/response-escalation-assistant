import {shiftTeam} from "../utils/shiftCoverage";
import {BackToBack} from "../components/BackToBack";
import { useEffect, useMemo, useState } from "react";
import { fetchAdminTimetableArchiveApi, fetchMasterTimetableApi, fetchMyTimetableApi, fetchShiftMatesApi, fetchTimetableArchiveApi } from "../services/api";
import Icon from "../components/Icon";

const monthLabel = (year, month) => new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
const isoDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const isOff = shift => shift?.trim().toLowerCase() === "off";
const shiftClass = (shift) => {
  const value = (shift || "").toLowerCase();
  if (value === "off") return "bg-slate-300 text-slate-900";
  if (/leave|holiday/.test(value)) return "bg-cyan-300 text-slate-950";
  if (/^(7|8)\s*(a\.?m?\.?|am)/.test(value)) return "bg-lime-400 text-slate-950";
  if (/^3\s*(p\.?m?\.?|pm)/.test(value)) return "bg-rose-500 text-slate-950";
  if (/^(12\s*a|2\s*p|3\s*p)/.test(value)) return "bg-fuchsia-500 text-slate-950";
  return "bg-violet-400 text-slate-950";
};

// True for shift labels that start at 8am ("8am", "8:00 AM", "08:00-17:00"...).
const startsAt8am = (shift) => {
  const value = (shift || "").trim().toLowerCase();
  return /^0?8(?::\d{2})?\s*a\.?m?\.?/.test(value) || /^0?8:\d{2}/.test(value);
};

function preferredMonth(list, now) {
  const target = list.find(item => Number(item.year) === now.getFullYear() && Number(item.month) === now.getMonth() + 1) || list[0];
  return target ? `${target.year}-${target.month}` : null;
}

export default function TimetableScreen({ activeScreen, currentAgent }) {
  const [archive, setArchive] = useState([]);
  const [adminArchive, setAdminArchive] = useState([]);
  const [adminArchiveLoaded, setAdminArchiveLoaded] = useState(false);
  const [selected, setSelected] = useState(null);
  const [view, setView] = useState("personal");
  const [chosenWeek, setChosenWeek] = useState(null);
  const [masterData, setMasterData] = useState(null);
  const [masterLoading, setMasterLoading] = useState(false);
  const [schedule, setSchedule] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadedArchive, setLoadedArchive] = useState(false);
  const [error, setError] = useState("");
  const [clockNow, setClockNow] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(null);
  const [shiftMates, setShiftMates] = useState(null);
  const [matesLoading, setMatesLoading] = useState(false);

  useEffect(() => {
    if (activeScreen !== "timetable" || !currentAgent?.agent_initials) return;
    let cancelled = false;
    fetchTimetableArchiveApi(currentAgent.agent_initials).then((items) => {
      if (cancelled) return;
      const list = Array.isArray(items) ? items : [];
      setArchive(list);
      if (list.length) setSelected(preferredMonth(list, new Date()));
      setLoadedArchive(true);
    });
    return () => { cancelled = true; };
  }, [activeScreen, currentAgent?.agent_initials]);

  useEffect(() => {
    if (activeScreen !== "timetable" || !currentAgent?.is_admin) return;
    let cancelled = false;
    fetchAdminTimetableArchiveApi().then((items) => {
      if (cancelled) return;
      const seen = new Set();
      const list = (Array.isArray(items) ? items : []).filter((item) => {
        const key = `${item.year}-${item.month}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      setAdminArchive(list);
      setSelected(existing => existing || preferredMonth(list, new Date()));
      setAdminArchiveLoaded(true);
    }).catch(() => { if (!cancelled) setAdminArchiveLoaded(true); });
    return () => { cancelled = true; };
  }, [activeScreen, currentAgent?.is_admin]);

  const [year, month] = (selected || `${new Date().getFullYear()}-${new Date().getMonth() + 1}`).split("-").map(Number);
  useEffect(() => {
    const timer = setInterval(() => setClockNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (activeScreen !== "timetable" || view !== "personal" || !currentAgent?.agent_initials || !selected) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    setSchedule(null);
    fetchMyTimetableApi(currentAgent.agent_initials, year, month)
      .then((data) => {
        if (cancelled) return;
        if (data?.entries) setSchedule(data);
      })
      .catch((err) => { if (!cancelled) setError(err.message || "Could not load this timetable."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [activeScreen, currentAgent?.agent_initials, selected, year, month, view]);

  useEffect(() => {
    setSelectedDate(null);
    setChosenWeek(null);
  }, [selected, activeScreen]);

  useEffect(() => {
    if (activeScreen !== "timetable" || view !== "personal" || !currentAgent?.agent_initials || !selectedDate || !schedule) return;
    let cancelled = false;
    setMatesLoading(true);
    setShiftMates(null);
    fetchShiftMatesApi(currentAgent.agent_initials, selectedDate, year, month)
      .then((data) => { if (!cancelled) setShiftMates(data); })
      .catch(() => { if (!cancelled) setShiftMates(null); })
      .finally(() => { if (!cancelled) setMatesLoading(false); });
    return () => { cancelled = true; };
  }, [activeScreen, currentAgent?.agent_initials, selectedDate, schedule, view]);

  const dayMap = useMemo(() => new Map((schedule?.entries || []).map((entry) => [entry.date, entry.shift])), [schedule]);
  const selectedShift = selectedDate ? dayMap.get(selectedDate) : null;
  const weeks = useMemo(() => {
    const first = new Date(year, month - 1, 1);
    const start = new Date(year, month - 1, 1 - first.getDay());
    const count = Math.ceil((first.getDay() + new Date(year, month, 0).getDate()) / 7);
    return Array.from({ length: count }, (_, weekIndex) => Array.from({ length: 7 }, (_, dayIndex) => {
      const date = new Date(start);
      date.setDate(start.getDate() + weekIndex * 7 + dayIndex);
      return date;
    }));
  }, [year, month]);
  const today = isoDate(clockNow);
  const currentMonth = clockNow.getFullYear() === year && clockNow.getMonth() + 1 === month;
  const defaultWeek = currentMonth ? Math.floor((new Date(year, month - 1, 1).getDay() + clockNow.getDate() - 1) / 7) : 0;
  const masterWeekIndex = chosenWeek ?? defaultWeek;
  const masterWeek = weeks[masterWeekIndex] || weeks[0] || [];
  const masterWeekStart = masterWeek[0] ? isoDate(masterWeek[0]) : "";
  const monthOptions = view === "master" && currentAgent?.is_admin ? adminArchive : archive;

  useEffect(() => {
    if (activeScreen !== "timetable" || view !== "master" || !currentAgent?.agent_initials || !selected || !masterWeekStart) return;
    let cancelled = false;
    setMasterLoading(true);
    setMasterData(null);
    setError("");
    fetchMasterTimetableApi(currentAgent.agent_initials, year, month, masterWeekStart)
      .then((data) => { if (!cancelled) setMasterData(data); })
      .catch((err) => { if (!cancelled) setError(err.message || "Could not load the master timetable."); })
      .finally(() => { if (!cancelled) setMasterLoading(false); });
    return () => { cancelled = true; };
  }, [activeScreen, view, currentAgent?.agent_initials, selected, year, month, masterWeekStart]);
  const totals = useMemo(() => {
    const counts = new Map();
    (schedule?.entries || []).forEach(({ shift }) => {
      const label = shift.trim();
      counts.set(label, (counts.get(label) || 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [schedule]);
  const legendCounts = useMemo(() => {
    const counts = { morning: 0, afternoon: 0, off: 0, leave: 0 };
    (schedule?.entries || []).forEach(({ shift }) => {
      const value = (shift || "").trim().toLowerCase();
      if (value === "off") counts.off += 1;
      else if (/leave|holiday/.test(value)) counts.leave += 1;
      else if (/^(7|8)\s*(a\.?m?\.?|am)/.test(value)) counts.morning += 1;
      else counts.afternoon += 1;
    });
    return counts;
  }, [schedule]);

  if (activeScreen !== "timetable" || !currentAgent) return null;

  return (
    <section className="max-w-7xl mx-auto space-y-3 animate-fade-in">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mt-2 text-sm font-medium" style={{ color: "var(--text-muted)" }}><span className="mr-1 text-fuchsia-400">◷</span>{clockNow.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {clockNow.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</p>
        </div>
        <label className="relative flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold" style={{ borderColor: "var(--field-border)", backgroundColor: "var(--panel-bg)", color: "var(--app-text)" }}>
          <Icon src="/calendar.png" alt="" className="h-5 w-5 object-contain" />
          <select aria-label="Choose timetable month" value={selected || ""} onChange={(event) => setSelected(event.target.value)} className="min-w-0 flex-1 cursor-pointer text-[var(--app-text)] bg-[var(--field-bg)] rounded-lg p-1" disabled={!monthOptions.length}>
            {monthOptions.map((item) => <option style={{color:"var(--app-text)",backgroundColor:"var(--field-bg)"}} key={`${item.year}-${item.month}-${item.id}`} value={`${item.year}-${item.month}`}>{monthLabel(item.year, item.month)}</option>)}
          </select>
        </label>
      </header>

      {(!loadedArchive || (currentAgent?.is_admin && !adminArchiveLoaded)) && <div className="rounded-2xl border p-8 text-center text-sm" style={{ borderColor: "var(--panel-border)", color: "var(--text-muted)" }}>Loading your available timetables…</div>}
      {loadedArchive && (!currentAgent?.is_admin || adminArchiveLoaded) && !archive.length && !(currentAgent?.is_admin && adminArchive.length) && <div className="rounded-2xl border p-10 text-center" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}><Icon src="/calendar.png" alt="" className="mx-auto h-10 w-10 object-contain"/><h2 className="mt-3 text-lg font-bold" style={{ color: "var(--app-text)" }}>No timetable uploaded yet</h2><p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>Your monthly schedule will appear here when your admin imports it.</p></div>}
      {(archive.length > 0 || (currentAgent?.is_admin && adminArchive.length > 0)) && <div className="flex gap-2">
        {archive.length > 0 && <button type="button" onClick={() => { setView("personal"); setSelected(preferredMonth(archive, clockNow)); }} className={`rounded-xl border px-4 py-2 text-sm font-bold ${view === "personal" ? "border-fuchsia-400 bg-fuchsia-500/15 text-fuchsia-400" : ""}`} style={view !== "personal" ? { borderColor: "var(--panel-border)", color: "var(--text-muted)" } : undefined}>My timetable</button>}
        {(archive.length > 0 || currentAgent?.is_admin) && <button type="button" onClick={() => { setView("master");
          setChosenWeek(null);
          const list = currentAgent?.is_admin ? adminArchive : archive;
          if (list.length) setSelected(preferredMonth(list, clockNow)); }} className={`rounded-xl border px-4 py-2 text-sm font-bold ${view === "master" ? "border-fuchsia-400 bg-fuchsia-500/15 text-fuchsia-400" : ""}`} style={view !== "master" ? { borderColor: "var(--panel-border)", color: "var(--text-muted)" } : undefined}>Master timetable</button>}
      </div>}
      {error && <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-300">{error}</div>}

      {view === "personal" && archive.length > 0 && <>
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border p-2" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}><p className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>Scheduled shifts</p><p className="mt-1 text-lg font-bold text-fuchsia-400">{schedule?.entries?.filter((entry) => entry.shift.toLowerCase() !== "off").length ?? "—"}</p></div>
          <div className="rounded-xl border p-2" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}><p className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>Days off</p><p className="mt-1 text-lg font-bold text-[var(--app-text)]">{schedule?.entries?.filter((entry) => entry.shift.toLowerCase() === "off").length ?? "—"}</p></div>
          <div className="rounded-xl border p-2" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}><p className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>Shift patterns</p><p className="mt-2 text-sm font-semibold" style={{ color: "var(--app-text)" }}>{schedule ? `${totals.length} different entries` : "—"}</p></div>
        </div>

        {loading ? <div className="rounded-2xl border p-8 text-center text-sm" style={{ borderColor: "var(--panel-border)", color: "var(--text-muted)" }}>Loading timetable…</div> : schedule && <>
          <BackToBack schedules={[schedule]} personal/>
          <div className="min-[850px]:hidden rounded-xl border border-[var(--field-border)] p-2">
            <div className="grid grid-cols-7 text-center gap-1">
              {["Su","Mo","Tu","We","Th","Fr","Sa"].map(day =>
                <span key={day} className="text-xs font-semibold py-1 text-[var(--text-muted)]">{day}</span>)}
              {weeks.flat().map(date => {
                const key = isoDate(date);
                const shift = dayMap.get(key);
                const available = dayMap.has(key);
                const off = isOff(shift);
                return <button key={key} type="button" disabled={!available}
                  aria-pressed={selectedDate === key} aria-current={key === today ? "date" : undefined}
                  aria-label={`${key} · ${available ? shift : "Unavailable"}`}
                  onClick={() => setSelectedDate(key)}
                  className={`relative rounded-lg h-9 text-sm font-semibold disabled:opacity-35 enabled:hover:ring-1 ring-[#4cd34c] ${key === today ? "ring-1" : ""} ${selectedDate === key ? "bg-[#4cd34c] text-black" : off ? "text-[var(--subsection)] bg-amber-400/10" : ""}`}>
                  {date.getDate()}
                  {off && <span aria-hidden className="absolute bottom-0.5 left-1/2 -translate-x-1/2 h-1 w-1 rounded-full bg-current" />}
                </button>;
              })}
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="px-2 text-xs font-semibold text-[var(--subsection)]">● OFF</span>
              {dayMap.has(today) && <button className="text-sm font-semibold p-2 text-[var(--section-arrow)]" onClick={() => setSelectedDate(today)}>Today</button>}
            </div>
          </div>
          <div className="hidden min-[850px]:block overflow-x-auto rounded-2xl border p-3 sm:p-4 shadow-xl" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}>
            <div className="min-w-[760px]">
              <div className="grid grid-cols-7 gap-2 mb-2">{["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((day) => <div key={day} className="rounded-lg border px-1 py-3 text-center text-xs font-bold uppercase tracking-wide" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}>{day}</div>)}</div>
              <div className="space-y-2">{weeks.map((week, weekIndex) => <div className="grid grid-cols-7 gap-2" key={weekIndex}>{week.map((date) => {
                const inMonth = date.getMonth() === month - 1;
                const shift = dayMap.get(isoDate(date));
                const hasEntry = Boolean(shift);
                return <button type="button" key={isoDate(date)} disabled={!hasEntry} onClick={() => setSelectedDate(isoDate(date))} className={`min-h-24 rounded-xl border p-2 flex flex-col justify-between text-left transition hover:border-fuchsia-400 focus:outline-none focus:ring-2 focus:ring-fuchsia-400 ${!hasEntry ? "opacity-60" : ""} ${hasEntry ? "cursor-pointer" : "cursor-default"} ${selectedDate === isoDate(date) ? "ring-2 ring-fuchsia-400" : ""}`} style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--field-bg)" }} aria-label={`${date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}: ${shift || "no shift entry"}${hasEntry ? ". Select to view coworkers." : ""}`}><span className="text-xs font-bold" style={{ color: isOff(shift) ? "var(--subsection)" : "var(--text-muted)" }}>{date.getDate()}</span>{shift ? <span className={`mt-3 rounded-md px-1 py-2 text-center text-xs font-extrabold leading-tight ${shiftClass(shift)}`}>{shift}</span> : inMonth ? <span className="mt-3 rounded-md border border-dashed px-1 py-2 text-center text-[10px]" style={{ borderColor: "var(--field-border)", color: "var(--text-muted)" }}>No entry</span> : null}</button>;
              })}</div>)}</div>
            </div>
          </div>

          {selectedDate && <div className="rounded-2xl border p-5" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div><div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-[.18em] text-fuchsia-400">Selected shift</p>
                <button type="button" className="rounded-lg border border-[var(--field-border)] px-3 py-1 text-sm font-semibold" onClick={() => setSelectedDate(null)}>Reset</button>
              </div><h2 className="mt-1 text-lg font-bold" style={{ color: "var(--app-text)" }}>{new Date(`${selectedDate}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</h2></div>
              <span className={`inline-flex w-fit rounded-lg px-3 py-2 text-sm font-extrabold ${selectedShift ? shiftClass(selectedShift) : "bg-slate-600 text-white"}`}>{selectedShift || "No shift entry"}</span>
            </div>
            <div className="mt-4 border-t pt-4" style={{ borderColor: "var(--panel-border)" }}>
              <h3 className="text-sm font-bold" style={{ color: "var(--app-text)" }}>Also working this shift</h3>
              {(startsAt8am(selectedShift) || shiftMates?.coworkers?.some((agent) => startsAt8am(agent.shift))) && (
                <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>Staggered 8am manager starts are grouped with the 7am AM team.</p>
              )}
              {matesLoading ? <p className="mt-2 text-sm" style={{ color: "var(--text-muted)" }}>Finding teammates…</p> : shiftMates?.coworkers?.length ? <div className="mt-2 flex flex-wrap gap-2">{shiftMates.coworkers.map((agent) => <span key={agent.agent_initials} className="rounded-full border px-3 py-1.5 text-sm font-semibold" style={{ borderColor: "var(--badge-border)", color: "var(--app-text)" }}>{agent.agent_name}<span className="ml-2 text-xs font-normal" style={{ color: "var(--text-muted)" }}>{agent.shift}</span></span>)}</div> : !selectedShift || shiftTeam(selectedShift)==null ?
                <p className="mt-2 text-sm text-[var(--text-muted)]">No working shift to check for this date.</p>
              : shiftMates?.date===selectedDate && shiftMates.shift===selectedShift && shiftMates.coworkers?.length===0 ?
                <p role="status" className="mt-2 rounded-lg border border-orange-500/60 bg-orange-500/10 p-3 text-sm font-semibold">
                  <Icon name="warning" /> Solo shift · You’re the only agent scheduled on this shift.
                </p>
              : <p className="mt-2 text-sm">Unable to verify shift coverage.</p>}
            </div>
          </div>}

          <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
            {Object.values(legendCounts).some(Boolean) && <span className="font-bold mr-1">Legend</span>}
            {legendCounts.morning > 0 && <span className="rounded-md bg-lime-400 px-2 py-1 font-bold text-slate-950"><Icon src="/sun.png" fallback="☀" className="h-3.5 w-3.5 mr-1" />Morning shift · {legendCounts.morning}</span>}
            {legendCounts.afternoon > 0 && <span className="rounded-md bg-fuchsia-500 px-2 py-1 font-bold text-slate-950"><Icon name="moon" /> Afternoon / evening · {legendCounts.afternoon}</span>}
            {legendCounts.off > 0 && <span className="rounded-md bg-amber-400/10 px-2 py-1 font-bold text-[var(--subsection)]">● Off · {legendCounts.off}</span>}
            {legendCounts.leave > 0 && <span className="rounded-md bg-cyan-300 px-2 py-1 font-bold text-slate-950">Leave · {legendCounts.leave}</span>}
          </div>
        </>}
      </>}

      {view === "master" && (archive.length > 0 || (currentAgent?.is_admin && adminArchive.length > 0)) && <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-2" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}>
          <div><p className="text-xs font-bold uppercase tracking-wider text-fuchsia-400">Master timetable</p><h2 className="mt-1 text-lg font-bold" style={{ color: "var(--app-text)" }}>{masterWeek[0] && masterWeek[6] ? `${masterWeek[0].toLocaleDateString(undefined, { day: "numeric", month: "short" })} – ${masterWeek[6].toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}` : "Weekly roster"}</h2></div>
          <div className="flex items-center gap-2">
            <button type="button" disabled={masterWeekIndex <= 0} onClick={() => setChosenWeek(masterWeekIndex - 1)} className="rounded-lg border px-3 py-2 text-sm font-bold disabled:opacity-40" style={{ borderColor: "var(--field-border)", color: "var(--app-text)" }}>← Previous week</button>
            <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>Week {masterWeekIndex + 1} of {weeks.length}</span>
            <button type="button" disabled={masterWeekIndex >= weeks.length - 1} onClick={() => setChosenWeek(masterWeekIndex + 1)} className="rounded-lg border px-3 py-2 text-sm font-bold disabled:opacity-40" style={{ borderColor: "var(--field-border)", color: "var(--app-text)" }}>Next week →</button>
          </div>
        </div>
        {masterLoading ? <div className="rounded-2xl border p-8 text-center text-sm" style={{ borderColor: "var(--panel-border)", color: "var(--text-muted)" }}>Loading master timetable…</div> : masterData && <div className="overflow-x-auto rounded-2xl border shadow-xl" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)" }}>
          <table className="min-w-[900px] w-full border-collapse text-left text-sm">
            <thead><tr>
              <th className="sticky left-0 z-10 min-w-[12rem] border-b border-r px-4 py-3 text-xs font-bold uppercase tracking-wide" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}>Agent</th>
              {masterWeek.map((date) => <th key={isoDate(date)} className="min-w-28 border-b border-r px-3 py-3 text-center text-xs font-bold uppercase tracking-wide" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--field-bg)", color: "var(--app-text)" }}>{date.toLocaleDateString(undefined, { weekday: "short" })}<span className="mt-1 block normal-case" style={{ color: "var(--text-muted)" }}>{date.toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span></th>)}
            </tr></thead>
            <tbody>{masterData.agents.map((agent) => {
              const entries = new Map(agent.entries.map((entry) => [entry.date, entry.shift]));
              return <tr key={agent.agent_initials}>
                <th scope="row" className="sticky left-0 z-10 border-b border-r px-4 py-3 font-semibold" style={{ borderColor: "var(--panel-border)", backgroundColor: "var(--panel-bg)", color: "var(--app-text)" }}>{agent.agent_name}<span className="ml-2 text-xs font-normal" style={{ color: "var(--text-muted)" }}>{agent.agent_initials}</span></th>
                {masterWeek.map((date) => {
                  const shift = entries.get(isoDate(date));
                  return <td key={isoDate(date)} className="border-b border-r px-2 py-2 text-center" style={{ borderColor: "var(--panel-border)" }}>{shift ? <span className={`inline-block min-w-24 rounded-md px-2 py-2 text-xs font-extrabold ${shiftClass(shift)}`}>{shift}</span> : <span className="text-xs" style={{ color: "var(--text-muted)" }}>—</span>}</td>;
                })}
              </tr>;
            })}</tbody>
          </table>
          {!masterData.agents.length && <p className="p-8 text-center text-sm" style={{ color: "var(--text-muted)" }}>No agent shifts are listed for this week.</p>}
        </div>}
      </div>}
    </section>
  );
}
