// A clipboard write must finish before showing success or updating usage.
export async function writeClipboard(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const previous = document.activeElement;
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.style.cssText = "position:fixed;left:-9999px;top:0";
  document.body.appendChild(field);
  try {
    field.select();
    if (!document.execCommand?.("copy")) throw new Error("Clipboard unavailable");
  } finally {
    field.remove();
    previous?.focus?.({ preventScroll: true });
  }
}

export function messageError(text) {
  if (!text?.trim()) return "Enter a message before copying.";
  const missing = [...new Set(Array.from(text.matchAll(/\{([^{}\n]+)\}/g), m => m[1]))];
  if (missing.length) return "Complete these fields before copying: " + missing.join(", ");
  if (text.includes("⚠️ Reusable info unavailable")) return "Reusable information is missing. Check the template with an admin.";
  if (/(?:^|\s)([\^#][\w.-]+)(?:\s+\1)+\s*$/.test(text)) return "Remove the repeated signature before copying.";
  return "";
}

// Invalid typed values stay visible as placeholders in the preview.
export function validParameter(value, type) {
  const input = String(value ?? "").trim();
  if (type === "number") return /^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(input);
  if (type === "time") return /^(?:[01]\d|2[0-3]):?[0-5]\d(?::[0-5]\d)?$/.test(input);
  if (!["date", "datetime"].includes(type)) return true;
  const [date, time] = input.split(/[T ]/);
  if (time && !validParameter(time, "time")) return false;
  let parts = date.split(/[-./]/);
  if (/^\d{6}$/.test(date)) parts = ["20" + date.slice(0, 2), date.slice(2, 4), date.slice(4)];
  if (parts[2]?.length === 4) parts.reverse();
  if (parts.length !== 3 || parts[0].length !== 4) return false;
  const [year, month, day] = parts.map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() + 1 === month && parsed.getUTCDate() === day;
}
