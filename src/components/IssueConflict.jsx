export default function IssueConflict({ latest, reload }) {
  return (
    <section role="alert" className="rounded-xl border border-amber-500 p-3 text-sm space-y-2">
      <strong>{latest ? "This issue changed while you were editing." : "This issue is no longer available."}</strong>
      <p>Your draft is still below. Save is paused to protect other agents’ changes.</p>
      {latest && <>
        <details>
          <summary className="cursor-pointer font-bold">Compare latest saved details</summary>
          <dl className="grid grid-cols-[auto_1fr] gap-2 whitespace-pre-wrap break-words py-2">
            {Object.entries({
              Title: latest.title, Status: latest.status, Shift: latest.shift_name,
              Time: latest.time_noticed, Description: latest.description, Actions: latest.actions_taken,
              Response: latest.customer_response, Escalation: latest.escalated_to, Notes: latest.additional_notes,
              "Carry forward": latest.carry_forward ? "Yes" : "No", Instructions: latest.next_shift_instructions,
            }).map(([label, text]) => <div className="contents" key={label}><dt>{label}</dt><dd>{text || "—"}</dd></div>)}
          </dl>
        </details>
        <button type="button" className="underline font-bold" onClick={reload}>Discard my edits and load latest</button>
      </>}
    </section>
  );
}
