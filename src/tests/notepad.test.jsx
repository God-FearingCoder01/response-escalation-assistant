import {it,expect,vi,afterEach} from "vitest";
import {render,screen,fireEvent,cleanup} from "@testing-library/react";
import {splitText,prepareNotes,notepadText,readNotepad} from "../utils/notepad";
import {Notepad,ImportText} from "../components/Notepad";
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
it("undoes preview joins and removals",()=>{
 HTMLDialogElement.prototype.showModal=vi.fn();
 HTMLDialogElement.prototype.close=vi.fn();
 render(<ImportText notes={[]}/>);
 fireEvent.change(screen.getByLabelText("Notepad text"),{target:{value:"A\n\nB"}});
 fireEvent.click(screen.getByText("Join with previous"));
 expect(screen.getByText("Import 1 note")).toBeTruthy();
 fireEvent.click(screen.getByText("Undo last change"));
 fireEvent.click(screen.getAllByText("Remove")[0]);
 expect(screen.getByText("B",{selector:"p"})).toBeTruthy();
 fireEvent.click(screen.getByText("Undo last change"));
 expect(screen.getByText("Import 2 notes")).toBeTruthy();
});
it("splits only after confirmation",()=>{
 HTMLDialogElement.prototype.showModal=vi.fn();
 HTMLDialogElement.prototype.close=vi.fn();
 const note={id:1,name:"test",body:"Alpha Beta"}, reshape=vi.fn();
 render(<Notepad notes={[note]} query="" storageKey="test" reshapeNote={reshape}/>);
 fireEvent.click(screen.getByLabelText("Manage test"));
 fireEvent.click(screen.getByText("Split"));
 const area=screen.getByLabelText("Split position");
 area.setSelectionRange(6,6);
 fireEvent.click(area);
 expect(reshape).not.toHaveBeenCalled();
 fireEvent.click(screen.getByText("Split note"));
 expect(reshape).toHaveBeenCalledWith(note,null,6);
});
