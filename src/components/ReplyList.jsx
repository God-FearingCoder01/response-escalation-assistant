import Icon from "./Icon";
import {ImportText,Notepad} from "./Notepad";
import {downloadNotepad} from "../utils/notepad";
import ReplyParts from "./ReplyParts";
import { agentLabel } from "./ToolMenu";
import { searchReplies } from "../utils/searchUtils";
import { Fragment, useState } from "react";

export default function ReplyList({ reshapeNote, deleteNote, importTextNotes, notesLoading, learning, replyStatus="ready", retryReplies, agent, onExtract, templates, favorites, notes = [], categories = [], onMove, createNote, updateNote, onPick, onStar, onTools, channel, setChannel }) {
  const preference = "rea_favorites_" + JSON.stringify([agent?.company_id,agent?.agent_initials]);
  const viewKey="notepad:"+preference;
  const [plain,setPlain]=useState(()=>localStorage.getItem(viewKey)==="yes");
  const [importing,setImporting]=useState(false);
  const [notice,setNotice]=useState("");
  function selectView(enabled){
    setPlain(enabled);
    localStorage.setItem(viewKey,enabled?"yes":"no");
    setQuery("");setPreview(null);setNotice("");
  }
  const [compact,setCompact] = useState(()=>localStorage.getItem(preference)!=="list");
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState(null);
  const [personal, setPersonal] = useState(false);
  const [draft, setDraft] = useState(null);
  const [sorting, setSorting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(action) {
    setBusy(true);
    setError("");
    try { await action(); }
    catch (e) { setError(e.message || "Unable to save. Try again."); }
    finally { setBusy(false); }
  }
  const [expanded, setExpanded] = useState({});
  const replies = personal ? notes : templates.filter(t => t.category_type === "customer_reply");
  const byId = new Map(replies.map(t => [String(t.id), t]));
  const pinned = favorites.map(t => byId.get(String(t.id))).filter(Boolean);
  const ids = new Set(pinned.map(t => String(t.id)));
  const term = query.trim().toLowerCase();
  const others = replies.filter(t => !ids.has(String(t.id)));
  const results = term && searchReplies([...pinned,...others], term, personal);

  const categoryName = value => {
    const name = value?.trim();
    if (personal && (!name || name === "Personal Notes" || name === "Private Notes")) return "General";
    return name || "Uncategorized";
  };
  const sectionKey = (...path) => JSON.stringify([personal, ...path]);
  const folders = new Map();
  for (const item of replies) {
    const name = categoryName(item.category);
    if (!folders.has(name)) folders.set(name, { direct: [], children: new Map(), count: 0 });
    const folder = folders.get(name);
    folder.count++;
    const sub = !personal && item.subcategory?.trim();
    if (!sub || sub === name) folder.direct.push(item);
    else {
      if (!folder.children.has(sub)) folder.children.set(sub, []);
      folder.children.get(sub).push(item);
    }
  }

  function searchResults() {
    const categories = [];
    for (const [name, folder] of folders) {
      categories.push({name, items: folder.direct.concat(...folder.children.values())});
      for (const [sub, items] of folder.children) {
        categories.push({name: sub, parent: name, items});
      }
    }
    const matches = searchReplies(categories, term);
    const shown = new Set();
    const rows = matches.map(({name, parent, items}) => {
      const key = "match:" + sectionKey(parent, name);
      if (expanded[key]) items.forEach(item => shown.add(item));
      return group(key, parent ? parent + " › " + name : name, items);
    });
    const remaining = results.filter(item => !shown.has(item));
    return <>
      {rows}
      {remaining.length > 0 && group("results", "Results", remaining)}
      {!matches.length && !results.length && <p className="text-sm py-4">{personal ? "No matching notes" : "No matching replies"}</p>}
    </>;
  }

  function group(key, label, items, count = items.length, children = null, nested = false) {
    const favorite = key === "favorites";
    const grid = favorite && compact && !sorting && count>1;
    const categoryMatch = key.startsWith("match:");
    const visible = key === "results" || sorting || (expanded[key] ?? favorite);
    return <div key={key}>
      <div className="flex items-center border-b border-[var(--field-border)]">
        <button disabled={key === "results" || sorting} aria-expanded={!!visible}
          onClick={() => setExpanded(old => ({...old, [key]: !visible}))}
          className="flex flex-1 min-w-0 items-center gap-2 py-3 text-left text-sm font-semibold">
          {key !== "results" && !sorting && <span aria-hidden className={nested ? "w-3 text-[var(--subsection)]" : "w-3 text-[var(--section-arrow)]"}><Icon name={visible?"down":"right"} className="h-3 w-3" strokeWidth={3} /></span>}
          <span className={`flex-1 break-words min-w-0 ${nested ? "text-xs uppercase tracking-wider font-bold text-[var(--subsection)]" : "text-base font-bold"}`}>{label}</span>
          {categoryMatch && <span className="rounded-md bg-[var(--field-bg)] px-2 py-1 text-xs text-[var(--section-arrow)]">Category</span>}
          <span className="text-xs font-normal text-[var(--text-muted)]">{count}</span>
        </button>
        {favorite && count>1 && visible && !sorting && <button className="text-xs font-semibold p-2 text-[var(--section-arrow)]"
          onClick={()=>{localStorage.setItem(preference,compact?"list":"compact");setCompact(!compact);setPreview(null);}}>
          {compact?"List":"Compact"}</button>}
        {favorite && visible && count > 1 && <button disabled={busy} className="text-xs font-semibold py-2 px-2" onClick={()=>{setSorting(!sorting);setPreview(null);}}>{sorting ? "Done" : "Reorder"}</button>}
      </div>
      {visible && <div className={favorite || key === "results" ? "" : "ml-1 pl-3 border-l border-[var(--field-border)]"}>
        <div className={grid ? "grid grid-cols-2 gap-2 pt-2" : undefined}>
        {items.map((t,index) => {
          const saved = ids.has(String(t.id));
          const open = preview === key + ":" + t.id;
          const previewButton = (
              <button aria-label={'Preview '+t.name} aria-expanded={open} className="p-2 text-lg" onClick={() => setPreview(open ? null : key + ":" + t.id)}><Icon name={open?"minus":"plus"} /></button>
          );
          const details = open && <>
            {personal && <button className="text-xs underline py-2" onClick={()=>setDraft({...t, category: categoryName(t.category)})}>Edit note</button>}
            <ReplyParts key={t.body} template={t} onPick={onPick}/>
          </>;
          if (grid) return <Fragment key={t.id}>
            <div style={{order:index}} className="min-w-0 flex items-stretch rounded-xl bg-[var(--field-bg)] border border-[var(--field-border)] hover:border-[var(--section-arrow)]">
              <button title={t.body} className="min-w-0 flex-1 font-bold text-sm px-1 py-2 min-h-12 [overflow-wrap:anywhere]"
                onClick={e=>onPick(t,e.shiftKey)}>{t.name}</button>
              {previewButton}
            </div>
            {open && <div className="col-span-2" style={{order:index+(index%2?0:1)}}>{details}</div>}
          </Fragment>;
          return <div key={t.id} className="border-b border-[var(--field-border)]">
            <div className="flex items-center">
              <button className="flex-1 min-w-0 text-left py-3 px-1 hover:bg-[#4cd34c]/10 rounded-lg" disabled={sorting} title="Click to insert or replace · Shift-click to append" onClick={event => onPick(t, event.shiftKey)}>
                <span className="block font-semibold text-sm">{t.name}</span>
                <span className="block truncate text-xs text-[var(--text-muted)]">{t.body}</span>
              </button>
              {sorting ? [-1,1].map(step =>
                <button key={step} className="text-xl px-3 py-2 disabled:opacity-25" disabled={busy || !items[index+step]}
                  aria-label={`Move ${t.name} ${step < 0 ? "up" : "down"}`}
                  onClick={()=>save(()=>onMove(t.id,items[index+step].id))}>{step < 0 ? "↑" : "↓"}</button>) : <>
              {previewButton}
              <button aria-label={'Favorite '+t.name} aria-pressed={saved} className={saved ? "p-2 text-xl text-amber-500" : "p-2 text-xl text-[var(--text-muted)]"} disabled={busy} onClick={() => save(()=>onStar(t.id))}><Icon name="star" fill={saved?"currentColor":"none"} className="h-4 w-4" /></button>
              </>}
            </div>
            {details}
          </div>;
        })}
        </div>
        {children}
      </div>}
    </div>;
  }

  return <section className="reply-workspace mx-auto max-w-xl">
    {importing && <ImportText notes={notes} loading={notesLoading} onImport={importTextNotes} onClose={ids=>{
      setImporting(false);
      if(ids){
        selectView(true);
        setNotice(ids.length+" notes imported into General.");
        if(ids.length) sessionStorage.removeItem(viewKey);
      }
    }}/>}
    <header className="space-y-3 pb-3">
      <div className="flex items-center gap-2">
        <img src="/REA.png" alt="REA" className="w-8 h-8" />
        <h1 className="font-bold text-lg flex-1">Customer Replies</h1>
        <button className="rounded-lg px-3 py-2 text-sm bg-[var(--field-bg)] border border-[var(--field-border)]" disabled={!!draft || busy} onClick={onTools}>Tools <Icon name="menu" /></button>
      </div>
      <div className="flex rounded-xl p-1 bg-[var(--field-bg)] text-xs font-semibold">
        {["Customer Support Book", "Sticky Notes"].map((name,i) =>
          <button key={name} disabled={busy || !!draft} aria-pressed={personal === Boolean(i)}
            className={`flex-1 min-w-0 break-words px-1 py-2 rounded-lg ${personal === Boolean(i) ? "bg-[#4cd34c] text-black" : "text-[var(--text-muted)]"}`}
            onClick={() => {setPersonal(Boolean(i)); setQuery(""); setPreview(null); setSorting(false); setError("");}}>
              {i === 1 && <span className="block text-[11px] font-bold">{agentLabel(agent)}</span>}
              <span className="font-extrabold">{name}</span>
          </button>)}
      </div>
      {!sorting && !draft && learning?.phrase && ![...templates,...notes].some(t=>t.body?.trim().toLowerCase()===learning.phrase.toLowerCase()) &&
        <aside className="rounded-xl p-3 text-sm bg-[var(--field-bg)]">
          <strong>Frequently typed reply</strong><p className="my-2">{learning.phrase}</p>
          <button className="text-[var(--section-arrow)] font-bold mr-4" onClick={()=>{
            setPersonal(true); setQuery(""); setDraft({name:learning.phrase.split(" ").slice(0,5).join(" "),body:learning.phrase,category:"General"}); learning.dismiss();
          }}>Review Sticky Note</button>
          <button onClick={learning.dismiss}>Dismiss</button>
        </aside>}
      {error && <p role="alert" className="text-sm">{error}</p>}
      {draft ? <form className="space-y-3" onSubmit={e => {
        e.preventDefault();
        const data = {name: draft.name.trim(), body: draft.body.trim(), category: draft.category?.trim() || "General"};
        save(async () => {
          if (draft.id) await updateNote(draft.id, data);
          else await createNote(data);
          setExpanded(old => ({...old, [sectionKey(categoryName(data.category))]: true}));
          setDraft(null); setQuery(""); setPreview(null);
        });
      }}>
        <input autoFocus aria-label="Note title" placeholder="Note title" className="w-full rounded-lg p-3 bg-[var(--field-bg)]" value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/>
        <input list="sticky-categories" aria-label="Note category" placeholder="Choose or type a category" className="w-full rounded-lg p-3 bg-[var(--field-bg)]"
          value={draft.category || ""} onChange={e=>setDraft({...draft,category:e.target.value})}/>
        <datalist id="sticky-categories">{[...new Set(categories.map(categoryName))].map(name => <option key={name} value={name}/>)}</datalist>
        <textarea aria-label="Note text" placeholder="Note text" rows={5} className="w-full rounded-lg p-3 bg-[var(--field-bg)]" value={draft.body} onChange={e=>setDraft({...draft,body:e.target.value})}/>
        <button disabled={busy || !draft.name.trim() || !draft.body.trim()} className="rounded-lg bg-[#4cd34c] text-black px-4 py-2 disabled:opacity-50">Save note</button>
        <button type="button" disabled={busy} className="p-2" onClick={()=>{setDraft(null);setError("");}}>Cancel</button>
      </form> : !sorting && <>
      {personal && <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
        <div className="flex rounded-lg bg-[var(--field-bg)] p-1 mr-auto">
          {["Categories","Notepad"].map((label,i)=><button key={label} aria-pressed={plain===!!i} onClick={()=>selectView(!!i)}
            className="px-2 py-1.5 rounded-md aria-pressed:bg-[#4cd34c]/20 aria-pressed:text-[var(--section-arrow)]">{label}</button>)}
        </div>
        <button disabled={notesLoading} onClick={()=>setImporting(true)} title="Import a .txt file or paste notes" className="py-2">Import .txt</button>
        <button disabled={notesLoading||!notes.length} onClick={()=>downloadNotepad(notes)} title="Download all notes as plain text" className="py-2 disabled:opacity-50">Export .txt</button>
      </div>}
      {personal && notice && <button role="status" onClick={()=>setNotice("")} className="text-xs text-[var(--section-arrow)]">{notice} ×</button>}
      <input type="search" aria-label={personal ? "Search sticky notes" : "Search all replies"} placeholder={personal ? "Search sticky notes" : "Search all replies"} value={query}
        onChange={e => {setQuery(e.target.value); setPreview(null);}}
        className="w-full rounded-xl border border-[var(--field-border)] bg-[var(--field-bg)] px-3 py-2.5 text-sm focus:outline-[#4cd34c]" />
      <div className="flex justify-between items-center text-xs text-[var(--text-muted)]">
        {personal ? <button className="font-bold py-1" onClick={()=>setDraft({name:"",body:""})}>+ New note</button> : <button className="font-semibold py-1 text-[var(--section-arrow)]" onClick={onExtract}>Smart Extractor</button>}
        <select aria-label="Reply format" value={channel} onChange={e => setChannel(e.target.value)}
          className="rounded-lg bg-[var(--field-bg)] text-[var(--app-text)] p-1.5">
          <option value="unsigned">Unsigned</option><option value="signed">Signed</option>
        </select>
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-right text-[var(--text-muted)]">{personal && plain ? (globalThis.chrome?.runtime?.id ? "Click a note to insert · Shift-click to append" : "Click a note to copy") : globalThis.chrome?.runtime?.id ? "Click to insert · Shift-click to append" : "Click a reply to copy · Select + to choose parts"}</p>
      </div>
      </>}
    </header>
    {!draft && personal && plain && !importing && <Notepad reshapeNote={reshapeNote} deleteNote={deleteNote} notes={notes} query={query} loading={notesLoading}
      onPick={onPick} onEdit={note=>setDraft({...note})} storageKey={viewKey}/>}
    {!draft && !(personal && plain) && <div key={personal + term} className="max-h-[calc(100dvh-18rem)] overflow-y-auto">
      {!personal && !replies.length && replyStatus!=="ready" ?
        <div role="status" className="flex items-center gap-2 py-4 text-sm">
          {replyStatus==="loading" ? <><span className="h-4 w-4 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin"/>Loading your customer replies…</> :
          replyStatus==="offline" ? "Offline. Reconnecting…" : <>Couldn’t load replies. <button className="underline" onClick={retryReplies}>Retry</button></>}
        </div> : term ? searchResults() : <>
        {pinned.length > 0 && group("favorites", "Favorites", pinned)}
        {!sorting && <h2 className="pt-4 pb-1 text-xs tracking-wide font-medium text-[var(--text-muted)]">{personal ? "My_Sticky_notes" : "WinBucks_Support_Handbook"}</h2>}
        {!sorting && [...folders].sort(([a],[b]) => a.localeCompare(b, undefined, {numeric:true})).map(([name, folder]) =>
          group(sectionKey(name), name, folder.direct, folder.count,
            [...folder.children].map(([sub, items]) => group(sectionKey(name, sub), sub, items, items.length, null, true))))}
      </>}
      {(personal || replies.length>0 || replyStatus==="ready") && !term && !replies.length && <p className="text-sm py-4">{personal ? "Create your first sticky note above." : "No customer replies available"}</p>}
    </div>}
  </section>;
}
