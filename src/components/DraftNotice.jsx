export default function DraftNotice({ draft }) {
  if (!draft?.status) return null;
  return (
    <div role="status" className="my-2 flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
      {draft.status === "pending" && <>
        Unfinished draft in this tab
        <button type="button" className="font-bold underline" onClick={draft.resume}>Restore draft</button>
        <button type="button" className="underline" onClick={draft.discard}>Discard draft</button>
      </>}
      {draft.status === "saved" && "Draft saved in this tab for up to 4 hours."}
      {draft.status === "expired" && "This draft has expired."}
      {draft.status === "error" && "Draft storage unavailable. Keep this page open."}
    </div>
  );
}
