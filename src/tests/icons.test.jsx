import {afterEach, expect, it} from "vitest";
import {render, screen, cleanup} from "@testing-library/react";
import ParameterMiniForm from "../components/ParameterMiniForm";
import Toast from "../components/Toast";

afterEach(cleanup);
it.each([["","Skip optional fields"],["Rose","Use reply"]])("keeps reply actions text-only for %s", (name,label)=>{
  const template = {name:"Greeting",body:"Hello {name}",placeholder_config:{
    name:{auto_fill_type:"custom",custom_default:" ",visibility:"show"}
  }};
  render(<ParameterMiniForm template={template} placeholderList={["name"]} values={{name}} initialShowHidden/>);
  expect(screen.getByRole("button",{name:label}).querySelector("img,svg")).toBeNull();
});
it("renders one status icon for a legacy notification",()=>{
  const {container}=render(<Toast toast={{show:true,type:"success",message:"💾 Saved!"}}/>);
  expect(container.textContent).toBe("Saved!");
  expect(container.querySelectorAll("svg")).toHaveLength(1);
});
