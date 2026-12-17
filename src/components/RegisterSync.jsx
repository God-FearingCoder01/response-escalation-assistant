export default function RegisterSync({ state }) {
  const { lastSync, syncing, refresh, loading, offline, issuesReady, migrationRequired } = state;
  return (
    <div className="flex items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
      <span role="status">
        {migrationRequired ? "Issue register unavailable. Ask an administrator to check the database migrations."
          : offline ? "Offline. Cached records may be outdated."
          : loading ? "Loading shift issues…"
          : !issuesReady ? "Could not verify issue records. Retry before editing."
          : lastSync ? `Last synced ${new Date(lastSync).toLocaleTimeString()}` : ""}
      </span>
      <button type="button" className="rounded-lg border px-3 py-2 disabled:opacity-60"
        disabled={syncing || loading || offline} onClick={refresh}>
        {syncing ? "Refreshing…" : "Refresh"}
      </button>
    </div>
  );
}
