import {afterEach,expect,it,vi} from "vitest";
import {cleanup,render,screen,fireEvent} from "@testing-library/react";
import WebNavigation from "../components/WebNavigation";

afterEach(cleanup);
it("keeps admin tools out of the agent menu and closes the mobile menu on navigation",()=>{
  const navigate=vi.fn();
  const agent={agent_name:"Test",agent_initials:"TA",is_admin:false};
  const view=render(<WebNavigation agent={agent} screen="quick_access" navigate={navigate}/>);
  const menu=screen.getByRole("button",{name:/Menu/});
  fireEvent.click(menu);
  expect(screen.queryByText("Administration")).toBeNull();
  fireEvent.click(screen.getByText("My Timetable"));
  expect(navigate).toHaveBeenCalledWith("timetable");
  expect(menu.getAttribute("aria-expanded")).toBe("false");
  view.rerender(<WebNavigation agent={{...agent,is_admin:true}} screen="admin" navigate={navigate}/>);
  fireEvent.click(menu);
  expect(screen.getByText("Administration").getAttribute("aria-current")).toBe("page");
});
