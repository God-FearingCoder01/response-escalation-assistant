import {afterEach,it,expect,vi} from "vitest";
import {render,screen,cleanup} from "@testing-library/react";
import {backToBack,BackToBack,SavedShiftCheck} from "../components/BackToBack";
import {fetchMasterTimetableApi} from "../services/api";
vi.mock("../services/api",()=>({fetchMasterTimetableApi:vi.fn()}));
afterEach(cleanup);
const row=(date,shift,agent_initials="NM")=>({agent_initials,entries:[{date,shift}]});
const night=row("2026-12-31","2p.m-10p.m");
const early=row("2027-01-01","7a.m-4p.m");
it("matches consecutive dates once across years, regardless of order",()=>{
  expect(backToBack([early,night,early])).toHaveLength(1);
});
it.each(["OFF","8am-5pm","7am-3pm","7:30am-4pm","7pm-4am"])("excludes %s",shift=>{
  expect(backToBack([night,row("2027-01-01",shift)])).toHaveLength(0);
});
it("does not cross agents or missing days",()=>{
  expect(backToBack([night,row("2027-01-01","7am-4pm","VN"),row("2027-01-02","7am-4pm")])).toHaveLength(0);
});
it("shows the agent and both dates in the preview",()=>{
  render(<BackToBack schedules={[night,early]} agents={[{agent_name:"Nkosie",agent_initials:"NM"}]}/>);
  expect(screen.getByText("Nkosie (NM)")).toBeTruthy();
  expect(screen.getByText(/31 Dec 2026.*1 Jan 2027/)).toBeTruthy();
});
it("combines Saturday and Sunday from separate saved weeks",async()=>{
  fetchMasterTimetableApi.mockImplementation(async (_,y,m,start)=>({agents:
    start==="2026-11-29"?[row("2026-12-05","14:00–22:00")]:
    start==="2026-12-06"?[row("2026-12-06","07:00 to 16:00")]:[]}));
  render(<SavedShiftCheck record={{year:2026,month:12}} initials="SA"/>);
  expect(await screen.findByText(/5 Dec 2026.*6 Dec 2026/)).toBeTruthy();
});
