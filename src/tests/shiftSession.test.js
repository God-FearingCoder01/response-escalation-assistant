import {it,expect,vi,afterEach} from "vitest";
import {saveShift,readShift,endShift,deadline,SHIFT_KEY} from "../utils/shiftSession";
const iat=Math.floor(Date.now()/1000);
const token=(hours,setup=false)=>btoa(JSON.stringify({iat,exp:iat+hours*3600,setup}))+".example";
afterEach(()=>{vi.unstubAllGlobals();sessionStorage.clear();});
it("caps the shift at nine hours and respects earlier server expiry",()=>{
  expect(deadline(token(12))).toBe((iat+32400)*1000);
  expect(deadline(token(8))).toBe((iat+28800)*1000);
  expect(deadline(token(9,true))).toBe(0);
  expect(deadline("invalid")).toBe(0);
});
it("resumes across panels, rejects setup sessions and removes the session on logout",async()=>{
 const data={};
 vi.stubGlobal("chrome",{storage:{session:{get:async()=>data,set:async v=>Object.assign(data,v),remove:async key=>delete data[key]}}});
 const agent={agent_initials:"NM"};
 await expect(saveShift(agent,token(9,true))).rejects.toThrow();
 await saveShift(agent,token(9));
 sessionStorage.clear();
 expect(await readShift()).toEqual({agent,token:token(9)});
 await saveShift(agent,token(9));
 await endShift();
 expect(data[SHIFT_KEY]).toBeUndefined();
});
