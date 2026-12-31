import {it,expect,vi,afterEach} from "vitest";
import {render,screen,fireEvent,cleanup} from "@testing-library/react";
import {splitText,prepareNotes,notepadText,readNotepad} from "../utils/notepad";
import {Notepad} from "../components/Notepad";
afterEach(cleanup);
const sample="You are welcome.\r\n\r\n\r\nCheck your history\r\n1. Menu\r\n2. Transactions\r\n\r\nThank you!";
it("keeps numbered steps together and strips the Windows BOM",()=>{
 expect(splitText("\uFEFF"+sample)).toEqual(["You are welcome.","Check your history\n1. Menu\n2. Transactions","Thank you!"]);
 expect(splitText(sample,"line")).toHaveLength(5);
 expect(splitText(sample,"whole")).toHaveLength(1);
});
it("preserves creation order, repeated paragraphs and Unicode across TXT round trips",()=>{
 const notes=[{id:"priv_12",body:"Thanks!"},{id:"priv_3",body:"You’re welcome.\n\nEnjoy 😊"}];
 const output=notepadText(notes);
 expect(output).toContain("\r\n");
 expect(splitText(output)).toEqual([notes[1].body,notes[0].body]);
});
it("skips exact duplicates without removing distinct variants",()=>{
 expect(prepareNotes(["Hello","Hi","Hi","Hi!"],[{body:"Hello"}]).map(r=>r.duplicate)).toEqual([true,false,true,false]);
});
it("reads Windows Unicode files",async()=>{
 const bytes=new Uint8Array([255,254,72,0,105,0]);
 expect(await readNotepad({size:6,arrayBuffer:async()=>bytes.buffer})).toBe("Hi");
});
it("keeps the full list during find and forwards Shift-click",()=>{
 const notes=[{id:1,name:"one",body:"One"},{id:2,name:"two",body:"Two"}];
 const onPick=vi.fn();
 render(<Notepad notes={notes} query="Two" storageKey="test" onPick={onPick}/>);
 fireEvent.click(screen.getByText("One"),{shiftKey:true});
 expect(onPick).toHaveBeenCalledWith(notes[0],true);
 expect(screen.getByText("1 of 1")).toBeTruthy();
});
