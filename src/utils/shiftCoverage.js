// Keep the staggered teams consistent with _shift_team_key in timetables.py.
export function shiftTeam(shift) {
  const value = String(shift ?? "").trim().toLowerCase();
  if (!value || /\b(off|leave|holiday|vacation|sick|absent|rest)\b/.test(value)) return null;
  const start = value.match(/^(\d{1,2})(?::([0-5]\d))?\s*([ap])\.?m\.?/);
  const clock = start || value.match(/^(\d{1,2}):[0-5]\d\b/);
  if (!clock) {
    if (/^(morning|am)$/.test(value)) return 7;
    if (/^(afternoon|evening|night|pm)$/.test(value)) return 14;
    return null;
  }
  let hour = Number(clock[1]);
  if (start) {
    if (hour < 1 || hour > 12) return null;
    hour = hour % 12 + (start[3] === "p" ? 12 : 0);
  }
  if (hour > 23) return null;
  return hour === 8 ? 7 : hour === 15 ? 14 : hour;
}

export function soloShifts(schedules) {
  const teams = new Map();
  for (const {agent_initials,agent_name,entries} of schedules) {
    const id = agent_initials?.trim().toUpperCase();
    if (!id) continue;
    for (const {date,shift} of entries) {
      const team = shiftTeam(shift);
      if (team == null || !date) continue;
      const key = date + "/" + team;
      if (!teams.has(key)) teams.set(key,new Map());
      teams.get(key).set(id,{id,name:agent_name,date,shift,team});
    }
  }
  return [...teams.values()].filter(group=>group.size===1)
    .map(group=>group.values().next().value)
    .sort((a,b)=>a.date.localeCompare(b.date) || a.team-b.team);
}
