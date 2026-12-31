import {afterEach,expect,it,vi} from "vitest";
import {cleanup,render,screen} from "@testing-library/react";
import {ShiftChecks,SavedShiftCheck} from "../components/BackToBack";
import {soloShifts} from "../utils/shiftCoverage";
import {fetchMasterTimetableApi} from "../services/api";
vi.mock("../services/api",()=>({fetchMasterTimetableApi:vi.fn()}));
afterEach(cleanup);
const row=(agent_initials,shift,date="2026-12-01")=>({agent_initials,entries:[{date,shift}]});
const am=row("NM","7a.m-4p.m");
const pm=row("VN","2pm-10pm");
it("counts distinct agents per team and date",()=>{
  expect(soloShifts([am,pm,row("nm","07:00-16:00"),row("VN","7am","2026-12-02")]).map(s=>s.id)).toEqual(["NM","VN","VN"]);
});
it("groups staggered managers with the correct team",()=>{
  expect(soloShifts([am,pm,row("A","08:00-17:00"),row("B","3:00 PM – 11 PM")])).toEqual([]);
});
it("excludes nonworking days and unknown codes",()=>{
  expect(soloShifts(["OFF","Annual Leave","Holiday","","Sick","?"].map(x=>row("A",x)))).toEqual([]);
});
it("shows the name and shift in the preview and clears after adding coverage",()=>{
  const agents=[{agent_name:"Nkosie",agent_initials:"NM"}];
  const view=render(<ShiftChecks schedules={[am]} agents={agents}/>);
  expect(screen.getByText("Nkosie (NM)")).toBeTruthy();
  expect(screen.getByText("7a.m-4p.m")).toBeTruthy();
  view.rerender(<ShiftChecks schedules={[am,row("VN","7am")]} agents={agents}/>);
  expect(screen.queryByLabelText("Solo shifts")).toBeNull();
});
it("checks published shifts alongside back-to-back warnings",async()=>{
  fetchMasterTimetableApi.mockResolvedValue({agents:[pm,row("VN","07:00-16:00","2026-12-02")]});
  render(<SavedShiftCheck record={{year:2026,month:12}} initials="SA"/>);
  expect(await screen.findByText(/Solo shifts · 2/)).toBeTruthy();
  expect(screen.getByText(/Back-to-back shifts · 1/)).toBeTruthy();
});
