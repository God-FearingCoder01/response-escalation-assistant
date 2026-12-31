const marker = /^--- REA NOTE ---[ \t]*$/m;
const blank = /\n[ \t]*\n/;
const normalize = text => text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").trim();

export function noteOrder(notes) {
  const id = note => Number(note.raw_id ?? String(note.id).replace(/^priv_/,""));
  return [...notes].sort((a,b)=> (a.created_at||"").localeCompare(b.created_at||"") || id(a)-id(b));
}

export function splitText(text,mode="auto") {
  const source=normalize(text);
  if(mode==="auto") mode=marker.test(source)?"marker":"blank";
  const chunks=mode==="line" ? source.split("\n") : mode==="whole" ? [source] :
    mode==="marker" ? source.split(marker) : source.split(/\n(?:[ \t]*\n)+/);
  return chunks.map(s=>s.trim()).filter(Boolean);
}

export function prepareNotes(parts,existing) {
  const seen=new Set(existing.map(n=>normalize(n.body)));
  return parts.map(body=>{
    const duplicate=seen.has(body);
    seen.add(body);
    const first=body.split("\n")[0].replace(/\s+/g," ");
    return {duplicate, note:{name:Array.from(first).slice(0,64).join(""),body,category:"General"}};
  });
}

export async function readNotepad(file) {
  if(file.size>2*1024*1024) throw new Error("Choose a text file up to 2 MB.");
  const bytes=new Uint8Array(await file.arrayBuffer());
  const encoding=bytes[0]===255 && bytes[1]===254 ? "utf-16le" :
    bytes[0]===254 && bytes[1]===255 ? "utf-16be" : "utf-8";
  let text;
  try {text=new TextDecoder(encoding,{fatal:true}).decode(bytes);}
  catch {text=new TextDecoder("windows-1252").decode(bytes);}
  if(text.includes("\0")) throw new Error("Open this file in Notepad and save it as UTF-8 text.");
  if(!text.trim()) throw new Error("This file is empty.");
  return normalize(text);
}

export function notepadText(notes) {
  const parts=noteOrder(notes).map(n=>normalize(n.body));
  // Explicit boundaries keep multi-paragraph replies intact on reimport.
  const text=parts.some(s=>blank.test(s)) ? "--- REA NOTE ---\n"+parts.join("\n\n--- REA NOTE ---\n\n") : parts.join("\n\n");
  return "\uFEFF"+text.replaceAll("\n","\r\n");
}

export function downloadNotepad(notes) {
  const url=URL.createObjectURL(new Blob([notepadText(notes)],{type:"text/plain;charset=utf-8"}));
  const a=document.createElement("a");
  a.href=url;
  a.download="My_Sticky_notes.txt";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
