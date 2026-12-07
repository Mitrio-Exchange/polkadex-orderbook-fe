import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach,expect,it,vi } from "vitest";
import { ExitRecovery } from "./ExitRecovery";
import { EXIT_STATUS } from "@/copy/exitStatus";
import v from "@/venue/fixtures/exit-proof-vectors.json";
const api=vi.hoisted(()=>({readExitGate:vi.fn(),prepareExit:vi.fn(),quoteExit:vi.fn(),submitExit:vi.fn()}));
vi.mock("@/core/utils/orderbookService/venue/exitRecovery",()=>api);
vi.mock("@/core/utils/orderbookService/venue/exitSigner",()=>({exitWallets:()=>["Demo wallet"]}));
const main=v.exits[0].account,plan={args:v.exits[0].arguments[0],root:v.balance_root,units:"935070"};
const quote={plan,fee:"12"};
beforeEach(()=>{vi.resetAllMocks();api.readExitGate.mockResolvedValue({state:"open",snapshotId:7});
 api.prepareExit.mockResolvedValue([plan]);api.quoteExit.mockResolvedValue(quote);});
const mount=()=>render(<MemoryRouter><ExitRecovery /></MemoryRouter>);
async function find(){const input=await screen.findByRole("textbox",{name:"Wallet address"});fireEvent.change(input,{target:{value:main}});
 fireEvent.click(screen.getByRole("button",{name:"Find my coins"}));}
async function review(){await find();fireEvent.click(await screen.findByRole("button",{name:/Review native/}));
 await screen.findByText(main,{exact:true});fireEvent.change(screen.getByRole("combobox",{name:"Wallet to sign"}),{target:{value:"Demo wallet"}});}
it("shows each closed gate and dispute hold without asking for an address or signature",async()=>{
  for(const reason of [...Object.values(EXIT_STATUS.reason),EXIT_STATUS.recovered]){
    api.readExitGate.mockResolvedValueOnce({state:"closed",reason,opensAt:42n,now:37n});
    const view=mount();expect(await screen.findByText(reason)).toBeVisible();expect(screen.getByText(/42/)).toBeVisible();
    expect(screen.queryByRole("textbox",{name:"Wallet address"})).toBeNull();view.unmount();
  }
  expect(api.prepareExit).not.toHaveBeenCalled();expect(api.submitExit).not.toHaveBeenCalled();
});
it("distinguishes a failed chain read, a bad proof and a checked empty wallet",async()=>{
  api.readExitGate.mockRejectedValueOnce(Error("no node"));mount();
  expect(await screen.findByText(EXIT_STATUS.unreadable)).toBeVisible();
  fireEvent.click(screen.getByRole("button",{name:"Check again"}));
  api.prepareExit.mockRejectedValueOnce(Error("bad root"));await find();
  expect(await screen.findByText("We could not check your coins. Check the address and ledger file.")).toBeVisible();
  api.prepareExit.mockResolvedValueOnce([]);fireEvent.click(screen.getByRole("button",{name:"Find my coins"}));
  expect(await screen.findByText("No coins are due for this wallet.")).toBeVisible();
});
it("drops late results when the user changes address",async()=>{
  let done!:(p:unknown)=>void;api.prepareExit.mockImplementationOnce(()=>new Promise(r=>{done=r;}));mount();await find();
  fireEvent.change(screen.getByRole("textbox",{name:"Wallet address"}),{target:{value:v.exits[1].account}});
  await act(async()=>done([plan]));expect(screen.queryByRole("button",{name:/Review native/})).toBeNull();
});
it("reviews the beneficiary and fee, submits once and shows the finalized amount",async()=>{
  api.submitExit.mockResolvedValue({state:"paid",units:"934999",hash:"0x11",block:"0x22"});mount();await review();
  expect(screen.getByText(/935070/)).toBeVisible();expect(screen.getByText(/12/)).toBeVisible();expect(api.submitExit).not.toHaveBeenCalled();
  const send=screen.getByRole("button",{name:"Sign with my wallet"});fireEvent.click(send);fireEvent.click(send);
  expect(await screen.findByText(/934999/)).toBeVisible();expect(screen.getByText("0x22")).toBeVisible();
  expect(api.submitExit).toHaveBeenCalledTimes(1);expect(screen.queryByRole("button",{name:/Review native/})).toBeNull();
});
it.each(["unknown","failed"])("keeps a %s receipt distinct from payment and never retries",async(state)=>{
  api.submitExit.mockResolvedValue({state,hash:"0x123"});mount();await review();fireEvent.click(screen.getByRole("button",{name:"Sign with my wallet"}));
  expect(await screen.findByText("0x123")).toBeVisible();
  expect(screen.getByText(state==="unknown"?"We could not confirm payment. Check this request before you try again.":"The network turned down this request.")).toBeVisible();
  expect(api.submitExit).toHaveBeenCalledTimes(1);expect(screen.queryByText(/Coins paid/)).toBeNull();
});
