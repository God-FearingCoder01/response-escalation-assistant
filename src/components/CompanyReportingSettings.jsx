import { useState } from "react";

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default function CompanyReportingSettings({ sir }) {
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const settings = { ...sir.reporting, ...draft };

  async function upload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";
    if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 3 * 1024 * 1024) {
      setError("Choose a PNG or JPEG no larger than 3 MB.");
      return;
    }
    setBusy(true);
    setError("");
    const reader = new FileReader();
    reader.onload = () => setDraft(prev => ({ ...prev, logo_url: reader.result }));
    reader.onerror = () => setError("Could not read that image. Please try again.");
    reader.onloadend = () => setBusy(false);
    reader.readAsDataURL(file);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (await sir.saveReporting({ reporting_week_start: settings.reporting_week_start, ...draft })) {
        setDraft({});
      } else {
        setError("Save not confirmed. Review your settings and retry.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <h4 className="text-sm font-bold uppercase tracking-wider text-[#4cd34c]">C. Organization Reporting Settings</h4>
      <p className="text-xs">The reporting week and PDF logo apply to everyone in this company.</p>
      {sir.offline ? <p role="status">Offline. Reconnect to save reporting settings.</p> :
        sir.reportingError ? <button type="button" onClick={sir.loadReporting}>Settings unavailable. Retry</button> :
          !sir.reporting && <p role="status">Loading reporting settings…</p>}
      <fieldset disabled={busy || !sir.reporting || sir.offline} className="space-y-4 disabled:opacity-60">
        <label className="block text-sm">Reporting week starts on
          <select className="ml-3 rounded-lg border p-2 bg-[var(--app-bg)]" value={settings.reporting_week_start || ""}
            onChange={e => setDraft({ ...draft, reporting_week_start: e.target.value })}>
            <option disabled value="">Select day</option>
            {weekdays.map(day => <option key={day}>{day}</option>)}
          </select>
        </label>
        {settings.logo_url && <div className="flex gap-3 items-center">
          <img src={settings.logo_url} className="h-12 max-w-36 object-contain" alt="Company logo preview" />
          <button type="button" className="text-red-400" onClick={() => setDraft({ ...draft, logo_url: null })}>Remove logo</button>
        </div>}
        <label className="block text-sm">Company logo (PNG or JPEG, up to 3 MB)
          <input type="file" accept="image/png,image/jpeg" className="block mt-2 text-xs" onChange={upload} />
        </label>
        {error && <p role="alert" className="text-red-400">{error}</p>}
        <button disabled={!Object.keys(draft).length} className="bg-[#4cd34c] text-black font-bold rounded-xl px-5 py-2 disabled:opacity-50">
          {busy ? "Please wait…" : "Save Reporting Settings"}
        </button>
      </fieldset>
    </form>
  );
}
