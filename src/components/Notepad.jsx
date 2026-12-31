import {useEffect,useMemo,useRef,useState} from "react";
import {noteOrder,prepareNotes,readNotepad,splitText} from "../utils/notepad";

export function ImportText({file,notes,onClose,onImport,loading}) {
  const dialog=useRef(null);
  const [history,setHistory]=useState([]);
  function revise(next) {
    setHistory(h=>[...h.slice(-19),{text,mode}]);
    setMode("marker");
    setText(next.join("\n--- REA NOTE ---\n"));
  }
  const [text,setText]=useState("");
  const [mode,setMode]=useState("auto");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [filename,setFilename]=useState("");
  useEffect(()=>{
    const el=dialog.current;
    el.showModal();
    return ()=>el.close();
  },[]);
  const parts=useMemo(()=>splitText(text,mode),[text,mode]);
  const rows=useMemo(()=>prepareNotes(parts.slice(0,2000),notes),[parts,notes]);
  const batch=rows.filter(r=>!r.duplicate).map(r=>r.note);
  const tooMany=parts.length>2000;
  useEffect(()=>{if(file) choose(file);},[file]);
  async function choose(file){
    if(!file) return;
    setHistory([]);setBusy(true);setError("");setText("");setFilename("");
    try {setText(await readNotepad(file));setFilename(file.name);setMode("auto");}
    catch(err){setError(err.message);}
    finally {setBusy(false);}
  }
  async function submit(){
    setBusy(true);setError("");
    try {
      const ids=await onImport(batch);
      onClose(ids);
    } catch {setError("Import interrupted. Review the list before retrying. Saved notes will be skipped.");}
    finally {setBusy(false);}
  }
  return <dialog ref={dialog} aria-label="Import from Notepad" onCancel={e=>{e.preventDefault();if(!busy) onClose();}}
    className="m-auto w-[94vw] max-w-xl rounded-2xl border border-[var(--field-border)] bg-[var(--app-bg)] text-[var(--app-text)] backdrop:bg-black/60">
    <div className="p-4 space-y-3 text-sm max-h-[90dvh] flex flex-col">
      <h2 className="font-bold text-lg">Import from Notepad</h2>
      <p className="text-xs text-[var(--text-muted)]">Choose a .txt file or paste your replies. Each block becomes a Sticky Note in General, in the order shown.</p>
      <label className="cursor-pointer font-bold text-[var(--section-arrow)] truncate shrink-0">
        <input type="file" accept=".txt,text/plain" disabled={busy} onChange={e=>{choose(e.target.files[0]);e.target.value="";}} className="sr-only"/>
        {filename || "Choose a .txt file"}
      </label>
      <textarea disabled={busy} value={text} maxLength={2097152} onChange={e=>{setHistory([]);setText(e.target.value);setError("");}}
        rows={text?3:7} aria-label="Notepad text" placeholder="Paste notes here…" className="font-mono p-3 rounded-xl bg-[var(--field-bg)] border border-[var(--field-border)] w-full shrink-0"/>
      <select aria-label="Split notes by" disabled={busy} className="rounded-lg p-2 bg-[var(--field-bg)] shrink-0" value={mode} onChange={e=>{setHistory([]);setMode(e.target.value)}}>
        <option value="auto">Blank lines or REA separators</option>
        <option value="line">One note per line</option>
        <option value="marker">Only split at --- REA NOTE ---</option>
        <option value="whole">Keep as one note</option>
      </select>
      {!!history.length && <button disabled={busy} className="underline text-sm" onClick={()=>{
        const last=history.at(-1);setText(last.text);setMode(last.mode);setHistory(history.slice(0,-1));
      }}>Undo last change</button>}
      {tooMany ? <p role="alert">Import up to 2,000 notes at a time.</p> : rows.length>0 && <>
        <span className="text-xs font-bold">{batch.length} new · {rows.length-batch.length} duplicates skipped</span>
        <ol className="overflow-auto min-h-12 divide-y divide-[var(--field-border)]">
          {rows.map(({note,duplicate},i)=><li key={i} className="py-2">
            <div className="text-xs text-[var(--text-muted)] flex justify-between mb-1">
              <span>{i+1}{duplicate?" · Duplicate":""}</span>
              {i>0 && <button disabled={busy} className="underline" onClick={()=>{
                const next=[...parts];
                next.splice(i-1,2,parts[i-1]+"\n\n"+parts[i]);
                revise(next);
              }}>Join with previous</button>}
              <button className="underline" disabled={busy} onClick={()=>revise(parts.filter((_,j)=>j!==i))}>Remove</button>
            </div>
            <p className="whitespace-pre-wrap break-words">{note.body}</p>
          </li>)}
        </ol>
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="flex justify-between shrink-0">
        <button disabled={busy} onClick={()=>onClose()}>Cancel</button>
        <button disabled={loading||busy||!batch.length||tooMany} className="px-4 py-2 rounded-xl font-bold bg-[#4cd34c] text-black disabled:opacity-40" onClick={submit}>
          {busy?"Working…":"Import "+batch.length+(batch.length===1?" note":" notes")}</button>
      </div>
    </div>
  </dialog>;
}

export function Notepad({reshapeNote,deleteNote,notes,query,onPick,onEdit,storageKey,loading}) {
  const ordered=useMemo(()=>noteOrder(notes),[notes]);
  const list=useRef(null);
  const [index,setIndex]=useState(0);
  const term=query.trim().toLowerCase();
  const matches=ordered.filter(note=>term && note.body.toLowerCase().includes(term));
  const current=matches[index%matches.length];
  function move(step){
    if(matches.length) setIndex(n=>(n+step+matches.length)%matches.length);
  }
  useEffect(()=>{
    if(!loading && !term) list.current.scrollTop=Number(sessionStorage.getItem(storageKey))||0;
  },[storageKey,loading,term]);
  useEffect(()=>{setIndex(0);},[term]);
  useEffect(()=>{
    if(current) list.current.querySelector('[aria-current=true]')?.scrollIntoView?.({block:"center"});
  },[current?.id,term]);
  useEffect(()=>{
    const search=document.querySelector('.reply-workspace input[type=search]');
    function key(e){
      if(document.querySelector('dialog[open],[role=dialog]')) return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="f"){
        e.preventDefault();search?.focus();search?.select();
      } else if(e.key==="Enter" && e.target===search) {e.preventDefault();move(e.shiftKey?-1:1);}
    }
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[matches.length]);
  return <section aria-label="Notepad" className="rounded-xl border border-[var(--field-border)] overflow-hidden">
    <div className="flex items-center justify-between px-3 py-2 bg-[var(--field-bg)] text-xs text-[var(--text-muted)]">
      <span>{ordered.length} notes</span>
      {term?<div className="flex items-center gap-3">
        <span aria-live="polite">{current?(index%matches.length+1)+" of "+matches.length:"No matches"}</span>
        <button disabled={!current} aria-label="Previous match" onClick={()=>move(-1)}>↑</button>
        <button disabled={!current} aria-label="Next match" onClick={()=>move(1)}>↓</button>
      </div>:<span>Ctrl+F to find</span>}
    </div>
    <div ref={list} onScroll={e=>{if(!term && !loading) sessionStorage.setItem(storageKey,String(e.currentTarget.scrollTop));}}
      className="overflow-y-auto p-2 font-mono text-sm leading-5 h-[max(12rem,calc(100dvh-23rem))]">
      {!ordered.length && <p className="p-3">{loading?"Loading notes…":"Import a .txt file or add a note to get started."}</p>}
      {ordered.map((note,i)=>{
        const pos=term?note.body.toLowerCase().indexOf(term):-1;
        return <div key={note.id} aria-current={note===current} className="flex items-start group rounded-lg hover:bg-[#4cd34c]/10 aria-[current=true]:bg-[#4cd34c]/15">
          <button className="flex-1 text-left min-w-0 p-2 whitespace-pre-wrap [overflow-wrap:anywhere] select-text"
            onClick={e=>{if(!window.getSelection()?.isCollapsed && window.getSelection()?.containsNode(e.currentTarget,true)) return;onPick(note,e.shiftKey);}}>
            {pos<0?note.body:<>{note.body.slice(0,pos)}<mark>{note.body.slice(pos,pos+term.length)}</mark>{note.body.slice(pos+term.length)}</>}
          </button>
          <NoteActions note={note} previous={ordered[i-1]} reshape={reshapeNote} remove={deleteNote}/>
          <button aria-label={"Edit "+note.name} title="Edit note" onClick={()=>onEdit(note)} className="p-2 opacity-50 hover:opacity-100">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4"/></svg>
          </button>
        </div>;
      })}
    </div>
  </section>;
}

function NoteActions({note,previous,reshape,remove}) {
  const dialog=useRef(null);
  const [action,setAction]=useState(null);
  const [offset,setOffset]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function apply() {
    setBusy(true);
    try {
      if(action==="Delete") await remove(note.id);
      else await reshape(note,action==="Join"?previous:null,offset);
      dialog.current?.close();
    } catch(e) {setError(e.message);}
    finally {setBusy(false);}
  }
  return <>
    <button className="p-2" title="Manage note" aria-label={"Manage "+note.name}
      onClick={()=>{setAction("");setError("");setOffset(0);dialog.current.showModal()}}>•••</button>
    <dialog ref={dialog} aria-label="Manage note" onClose={()=>setAction(null)} onCancel={e=>{if(busy)e.preventDefault()}}
      className="m-auto w-[92%] max-w-md rounded-xl p-4 bg-[var(--field-bg)] text-inherit backdrop:bg-black/60">
      {action!==null && <>
      <h3 className="font-bold mb-3">{note.name}</h3>
      {action==="Split" ? <>
        <p>Click where the second note should start.</p>
        <textarea aria-label="Split position" readOnly defaultValue={note.body} rows={7}
          className="w-full p-2 my-2 rounded border bg-transparent caret-current"
          onSelect={e=>setOffset(e.currentTarget.selectionStart)} onClick={e=>setOffset(e.currentTarget.selectionStart)}/>
        <p>Second note starts with <strong>{note.body.slice(offset).trim().slice(0,50)}</strong></p>
      </> : <>
        {action==="Join" && <p>Keep the previous note’s title and category and remove this separate entry?</p>}
        {action==="Delete" && <p>Delete this Sticky Note permanently?</p>}
        <p className="my-3 max-h-[40vh] overflow-auto whitespace-pre-wrap break-words">{action==="Join" && previous?.body+"\n\n"}{note.body}</p>
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-4 py-2 text-sm font-bold">
        {!action ? <>
          {previous && <button onClick={()=>setAction("Join")}>Join with previous</button>}
          <button onClick={()=>setAction("Split")}>Split</button>
          <button onClick={()=>setAction("Delete")}>Delete</button>
        </> : <button className="rounded bg-green-400 text-black px-3 py-2 disabled:opacity-40"
          disabled={busy || (action==="Split" && (!note.body.slice(0,offset).trim() || !note.body.slice(offset).trim()))}
          onClick={apply}>{busy?"Saving…":action+" note"}</button>}
        <button disabled={busy} onClick={()=>dialog.current.close()}>Cancel</button>
      </div>
      </>}
    </dialog>
  </>;
}
