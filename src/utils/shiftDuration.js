// SQLite returns naive UTC timestamps. PostgreSQL may include a UTC offset.
function timestamp(value) {
  if (!value) return NaN;
  return Date.parse(/(Z|[+-]\d\d:\d\d)$/i.test(value) ? value : value + "Z");
}

function endOfIssue(issue, now) {
  return issue.status === "Resolved" ? timestamp(issue.resolved_at || issue.updated_at) : now;
}

export function calculateIssueAge(issue, now = Date.now()) {
  const elapsed = endOfIssue(issue, now) - timestamp(issue.created_at);
  if (!Number.isFinite(elapsed)) return "N/A";
  const minutes = Math.floor(elapsed / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return minutes + "m";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + "h" + (minutes % 60 ? " " + minutes % 60 + "m" : "");
  return Math.floor(hours / 24) + "d " + hours % 24 + "h";
}

function localDay(date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
}

// Count the daily shift intervals that overlap [created, resolved), using
// the same local clock as the shift picker. Count calendar days, not 24h blocks.
export function shiftsAffected(issue, shifts, now = Date.now()) {
  const start = new Date(timestamp(issue.created_at));
  const last = new Date(Math.max(start.getTime(), endOfIssue(issue, now) - 1));
  if (!Number.isFinite(last.getTime())) return 0;
  const firstMinute = start.getHours() * 60 + start.getMinutes();
  const lastMinute = last.getHours() * 60 + last.getMinutes();
  let count = 0;
  for (const shift of shifts) {
    if (!shift.is_active) continue;
    const [sh, sm] = shift.start_time.split(":").map(Number);
    const [eh, em] = shift.end_time.split(":").map(Number);
    const from = sh * 60 + sm;
    const to = eh * 60 + em;
    if (!Number.isFinite(from + to) || from === to) continue;
    const firstDay = localDay(start) + Number(firstMinute >= to) - Number(to < from);
    const lastDay = localDay(last) - Number(lastMinute < from);
    count += Math.max(0, lastDay - firstDay + 1);
  }
  return count;
}
