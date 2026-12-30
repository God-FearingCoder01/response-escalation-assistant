import {afterEach,it,expect,vi} from "vitest";
import {cleanup,render,fireEvent,screen} from "@testing-library/react";
import {searchReplies} from "../utils/searchUtils";
import ReplyList from "../components/ReplyList";
import {insertReply} from "../utils/insertReply";

afterEach(cleanup);
it.each([["wd","Withdrawal"],["dep","Deposit"],["pw","Password"],["forgot","Password Reset"],["kyc","Account Verification"],["cashout","Cash Out"],["withdrwal","Withdrawal"],["withdawral","Withdawral"],["withdrwal","Withdrawal Steps"],["pasword","Password"]])("matches %s to %s",(q,name)=>{
  expect(searchReplies([{name:"Other",body:q},{name} ],q)[0].name).toBe(name);
});
it("shows loading, compact favorites, and list previews",()=>{
 const templates=["A","B","C","D","E"].map((name,id)=>({name,id,category_type:"customer_reply",body:"Text "+name}));
 const onPick=vi.fn();
 const {rerender}=render(<ReplyList templates={[]} favorites={[]} replyStatus="loading"/>);
 expect(screen.getByRole("status").textContent).toContain("Loading your customer replies…");
 expect(screen.queryByText("No customer replies available")).toBeNull();
 rerender(<ReplyList templates={templates} favorites={templates} onPick={onPick}/>);
 fireEvent.click(screen.getByText("B"),{shiftKey:true});
 expect(onPick).toHaveBeenCalledWith(templates[1],true);
 expect(screen.queryByText("Text E")).toBeNull();
 fireEvent.click(screen.getByText("E"));
 expect(onPick).toHaveBeenCalledWith(templates[4],false);
 expect(screen.queryByText("Text A")).toBeNull();
 fireEvent.click(screen.getByText("List"));
 expect(screen.getByText("Text A")).toBeTruthy();
});
it("never sends Undo to a different tab",async()=>{
 const tab={id:1,url:"https://dashboard.tawk.to/"};
 const tabs={query:vi.fn().mockResolvedValueOnce([tab]).mockResolvedValue([{...tab,id:2}]),sendMessage:vi.fn(async()=>({status:"inserted",token:"t"}))};
 const result=await insertReply("hello",false,{runtime:{id:"rea"},tabs});
 expect(await result.undo()).toBe(false);
 expect(tabs.sendMessage).toHaveBeenCalledTimes(1);
});

it("shows the tickets category separately from the same-named note without duplicate rows",()=>{
 const notes=[{id:1,name:"tickets",category:"Tickets",body:"Reply"},{id:2,name:"Refund",category:"Tickets",body:"Check"}];
 const onPick=vi.fn();
 render(<ReplyList templates={[]} favorites={[notes[0]]} notes={notes} onPick={onPick}/>);
 fireEvent.click(screen.getByText("Sticky Notes"));
 fireEvent.change(screen.getByRole("searchbox"),{target:{value:"tickets"}});
 const category=screen.getByRole("button",{name:/Tickets Category 2/});
 expect(screen.getByText("tickets")).toBeTruthy();
 fireEvent.click(category);
 expect(onPick).not.toHaveBeenCalled();
 fireEvent.click(screen.getByText("Refund"));
 expect(onPick).toHaveBeenCalledWith(notes[1],false);
 fireEvent.click(category);
 expect(screen.getByText("tickets")).toBeTruthy();
});

it("includes matching handbook subcategories with their parent",()=>{
 const templates=[{id:1,name:"Receipt",category_type:"customer_reply",category:"Transactions",subcategory:"Deposits"}];
 render(<ReplyList templates={templates} favorites={[]}/>);
 fireEvent.change(screen.getByRole("searchbox"),{target:{value:"dep"}});
 fireEvent.click(screen.getByRole("button",{name:/Transactions › Deposits Category 1/}));
 expect(screen.getByText("Receipt")).toBeTruthy();
});

it("inserts only selected Sticky Note parts in source order, keeping links intact",()=>{
 const note={id:"priv_1",name:"Tickets",body:"Hello. Skip {name}.\n\n- Visit https://winbucks.co.zw/\n- Email support@winbucks.co.zw."};
 const onPick=vi.fn();
 render(<ReplyList templates={[]} favorites={[note]} notes={[note]} onPick={onPick}/>);
 fireEvent.click(screen.getByText("Sticky Notes"));
 fireEvent.click(screen.getByLabelText("Preview Tickets"));
 fireEvent.click(screen.getByText("- Visit https://winbucks.co.zw/"));
 fireEvent.click(screen.getByText("Skip {name}."));
 fireEvent.click(screen.getByText("Hello."));
 fireEvent.click(screen.getByText("Skip {name}."));
 expect(onPick).not.toHaveBeenCalled();
 fireEvent.click(screen.getByText("Copy selected (2)"),{shiftKey:true});
 expect(onPick).toHaveBeenCalledWith({...note,body:"Hello.\n\n- Visit https://winbucks.co.zw/"},true);
});
