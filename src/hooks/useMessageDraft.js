import { useState } from "react";
import { useDraft } from "./useDraft";

export function useMessageDraft(agent, screen, template) {
  const [entry, setEntry] = useState({});
  const scope = template && agent ? "parameters:" + screen + ":" + template.id : null;
  const keyFor = (id, page) => [agent?.company_id, agent?.id, page, id].join(":");
  const key = keyFor(template?.id, screen);
  const values = scope && entry.key === key ? entry.values : {};
  if (entry.key && entry.key !== key) setEntry({});

  function setValues(update, target = template, page = screen) {
    const targetKey = keyFor(target?.id, page);
    setEntry(old => {
      const previous = old.key === targetKey ? old.values : {};
      return { key: targetKey, values: typeof update === "function" ? update(previous) : update };
    });
  }

  const draft = useDraft(agent, scope, Object.keys(values).length ? values : null, setValues);
  return { values, setValues, draft };
}
