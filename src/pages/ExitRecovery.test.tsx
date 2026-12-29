import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach,expect,it,vi } from "vitest";
import { ExitRecovery } from "./ExitRecovery";
import { ExitGateError } from "@/core/utils/orderbookService/venue/exitRecovery";
import { EXIT_RECOVERY as T } from "@/copy/exitRecovery";
import { EXIT_STATUS } from "@/copy/exitStatus";
import v from "@/venue/fixtures/exit-proof-vectors.json";
const api=vi.hoisted(()=>({readExitGate:vi.fn(),prepareExit:vi.fn(),quoteExit:vi.fn(),submitExit:vi.fn()}));
vi.mock("@/core/utils/orderbookService/venue/exitRecovery",async actual=>({...await actual<Record<string,unknown>>(),...api}));
vi.mock("@/core/utils/orderbookService/venue/exitSigner",()=>({exitWallets:()=>["Demo wallet"]}));
const main=v.exits[0].account,plan={args:v.exits[0].arguments[0],root:v.balance_root,units:"935070"};
const quote={plan,fee:"12"};
beforeEach(()=>{vi.resetAllMocks();api.readExitGate.mockResolvedValue({state:"open",snapshotId:7});
 api.prepareExit.mockResolvedValue([plan]);api.quoteExit.mockResolvedValue(quote);});
const mount=()=>render(<MemoryRouter><ExitRecovery /></MemoryRouter>);
async function find(){const input=await screen.findByRole("textbox",{name:"Wallet address"});fireEvent.change(input,{target:{value:main}});
 fireEvent.click(screen.getByRole("button",{name:"Find my coins"}));}
async function review(){await find();fireEvent.click(await screen.findByRole("button",{name:/Review native/}));
 await screen.findByText(main,{exact:true});fireEvent.change(screen.getByRole("combobox",{name:"Wallet to use"}),{target:{value:"Demo wallet"}});}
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
  expect(await screen.findByText("We could not check your coins. Check the address and the balance file.")).toBeVisible();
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
  const send=screen.getByRole("button",{name:"Confirm in my wallet"});fireEvent.click(send);fireEvent.click(send);
  expect(await screen.findByText(/934999/)).toBeVisible();expect(screen.getByText("0x22")).toBeVisible();
  expect(api.submitExit).toHaveBeenCalledTimes(1);expect(screen.queryByRole("button",{name:/Review native/})).toBeNull();
});
it.each(["unknown","failed"])("keeps a %s receipt distinct from payment and never retries",async(state)=>{
  api.submitExit.mockResolvedValue({state,hash:"0x123"});mount();await review();fireEvent.click(screen.getByRole("button",{name:"Confirm in my wallet"}));
  expect(await screen.findByText("0x123")).toBeVisible();
  if (state === "unknown") {
    expect(screen.getByText("We could not confirm payment. Check this request before you try again.")).toBeVisible();
    expect(screen.queryByText(/turned down/i)).toBeNull();
    expect(screen.queryByText(/check again, then choose find my coins/i)).toBeNull();
  } else {
    const refusal = screen.getByText(/the network turned down this request/i);
    expect(refusal).toHaveAttribute("role", "status");
    expect(refusal).toHaveTextContent(/check again, then choose find my coins/i);
    expect(screen.queryByText(/could not confirm payment/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Check again" }));
    const findAgain = await screen.findByRole("button", { name: "Find my coins" });
    expect(findAgain).toBeEnabled();
    fireEvent.click(findAgain);
    expect(await screen.findByRole("button", { name: /Review native/ })).toBeVisible();
    expect(api.prepareExit).toHaveBeenCalledTimes(2);
    expect(api.readExitGate).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("button", { name: "Confirm in my wallet" })).toBeNull();
  }
  expect(api.submitExit).toHaveBeenCalledTimes(1);expect(screen.queryByText(/Coins paid/)).toBeNull();
});

it("keeps a refused exit read-only if a dispute blocks the next check", async () => {
  api.submitExit.mockResolvedValue({ state: "failed", hash: "0x456" });
  mount();
  await review();
  fireEvent.click(screen.getByRole("button", { name: "Confirm in my wallet" }));
  const refusal = await screen.findByText(/the network turned down this request/i);
  expect(refusal).toHaveTextContent(/check again, then choose find my coins if shown/i);
  api.readExitGate.mockResolvedValueOnce({ state: "closed", reason: EXIT_STATUS.reason.DisputePending });
  fireEvent.click(screen.getByRole("button", { name: "Check again" }));
  expect(await screen.findByText(EXIT_STATUS.reason.DisputePending)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Find my coins" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Confirm in my wallet" })).toBeNull();
  expect(api.prepareExit).toHaveBeenCalledTimes(1);
  expect(api.submitExit).toHaveBeenCalledTimes(1);
});

it("explains a new dispute discovered during review and lets the user check the gate again", async () => {
  api.quoteExit.mockRejectedValueOnce(new ExitGateError({state:"closed", reason:EXIT_STATUS.reason.DisputePending} as never));
  mount();
  await find();
  fireEvent.click(await screen.findByRole("button", {name:/Review native/}));
  expect(await screen.findByText(EXIT_STATUS.reason.DisputePending)).toBeVisible();
  expect(screen.queryByRole("button", {name:"Find my coins"})).toBeNull();
  fireEvent.click(screen.getByRole("button", {name:"Check again"}));
  expect(await screen.findByRole("button", {name:"Find my coins"})).toBeVisible();
});

it("keeps the selected balance file visible when returning from review", async () => {
  mount();
  const file = new File(["local copy"], "ledger.scale");
  Object.assign(file, {arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer});
  const upload = await screen.findByLabelText(/^(Ledger file|Balance file \(optional\))$/);
  fireEvent.change(upload, {target:{files:[file]}});
  await find();
  fireEvent.click(await screen.findByRole("button",{name:/Review native/}));
  await screen.findByText(main,{exact:true});
  const reader = api.prepareExit.mock.calls[0][2];
  expect(await reader()).toEqual(new Uint8Array([1,2,3]));
  fireEvent.click(screen.getByRole("button",{name:"Back"}));
  expect((screen.getByLabelText(/^(Ledger file|Balance file \(optional\))$/) as HTMLInputElement).files?.[0]?.name).toBe(file.name);
});

it("identifies the exact archive file to obtain when the online archive is down", async () => {
  api.readExitGate.mockResolvedValueOnce({state:"open",snapshotId:83});
  mount();
  expect(await screen.findByText("snapshots/83/ledger.scale")).toBeVisible();
  expect(api.prepareExit).not.toHaveBeenCalled();
});

it("links to recovery help while the network is unavailable", async () => {
  api.readExitGate.mockResolvedValue({ state: "unavailable", reason: "Offline" });
  mount();
  expect(await screen.findByText("Offline")).toBeVisible();
  const link = screen.getByRole("link", { name: "Help with this page" });
  expect(link).toHaveAttribute("href", "/help?topic=recovery");
  expect(link).toHaveAttribute("target", "_blank");
  const home = screen.getByRole("link", { name: T.home });
  expect(home).toHaveAttribute("href", "/");
  const nav = screen.getByRole("navigation");
  expect(nav.querySelectorAll("a")).toHaveLength(2);
  expect(nav.firstElementChild).toBe(link);
  expect(nav.lastElementChild).toBe(home);
  expect(nav).toHaveClass("flex", "flex-wrap", "gap-3");
});

it("says about how long until the way out opens, and that it can take longer", async () => {
  api.readExitGate.mockResolvedValueOnce({ state: "closed", reason: EXIT_STATUS.reason.ExitTooSoon, opensAt: 42n, now: 37n, opensInMs: 3_000_000 });
  mount();
  const wait = await screen.findByText(T.waitTime("about 50 minutes"));
  expect(screen.getByRole("status")).toContainElement(wait);
  expect(T.waitTime("x")).toMatch(/longer/);
  expect(screen.getByText(T.wait("42"))).toBeVisible();
});
it("gives no time while a dispute is open", async () => {
  api.readExitGate.mockResolvedValueOnce({ state: "closed", reason: EXIT_STATUS.reason.DisputePending, opensAt: null, now: 37n });
  mount();
  expect(await screen.findByText(EXIT_STATUS.reason.DisputePending)).toBeVisible();
  expect(screen.queryByText(/about \d/)).toBeNull();
});
it("does not claim that the exchange works because no stop is recorded", () => {
  expect(EXIT_STATUS.reason.NotHalted).not.toMatch(/is working/i);
  expect(EXIT_STATUS.reason.NotHalted).toMatch(/send to wallet/i);
  expect(EXIT_STATUS.reason.NotHalted).toMatch(/check here again/i);
});
it("says what the payment counts, and shows whole coins with the exact units beside them", async () => {
  const coin = { symbol: "PDEX", decimals: 12 };
  api.prepareExit.mockResolvedValue([{ ...plan, coin }]);
  api.quoteExit.mockResolvedValue({ plan: { ...plan, coin }, fee: "12000000000", feeCoin: coin });
  api.submitExit.mockResolvedValue({ state: "paid", units: "934999", hash: "0x11", block: "0x22" });
  mount(); await find();
  fireEvent.click(await screen.findByRole("button", { name: T.review("PDEX (native)") }));
  await screen.findByText(main, { exact: true });
  expect(screen.getByText("0.00000093507 PDEX")).toBeVisible(); expect(screen.getByText("0.012 PDEX")).toBeVisible();
  expect(screen.getByText(T.units("935070"))).toBeVisible(); expect(screen.getByText(T.units("12000000000"))).toBeVisible();
  expect(screen.getByText("PDEX (native)")).toBeVisible();
  for (const said of [T.counts, T.leftOut]) expect(screen.getByText(said)).toBeVisible();
  expect(T.counts).toMatch(/trades that wait/i); expect(T.leftOut).toMatch(/later trades/i);
  fireEvent.change(screen.getByRole("combobox", { name: "Wallet to use" }), { target: { value: "Demo wallet" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm in my wallet" }));
  expect(await screen.findByText(T.paidCoins("0.000000934999 PDEX (native)", "934999"))).toBeVisible();
});
it("keeps the coin's number and the smallest units when the network does not name the coin", async () => {
  mount(); await review();
  expect(screen.getByText(T.unnamed)).toBeVisible();
  expect(screen.getByText("935070")).toBeVisible(); expect(screen.getByText("native")).toBeVisible();
});
it("tells two coins with one name apart", async () => {
  const coin = { symbol: "USDT", decimals: 6 };
  api.prepareExit.mockResolvedValue(["local:7", "local:9"].map(asset => ({ ...plan, args: { ...plan.args, asset }, coin })));
  mount(); await find();
  expect(await screen.findByRole("button", { name: T.review("USDT (local:7)") })).toBeVisible();
  expect(screen.getByRole("button", { name: T.review("USDT (local:9)") })).toBeVisible();
});
it.each([["coins are due", [plan]], ["none are due", []]])("says that earlier sends are paid on their own when %s", async (_name, plans) => {
  api.prepareExit.mockResolvedValue(plans);
  mount(); await find();
  expect(await screen.findByText(T.sends)).toBeVisible();
  expect(screen.getByRole("link", { name: T.sendsLink })).toHaveAttribute("href", "/wallet/activity?tab=withdrawals");
  expect(screen.getByRole("link", { name: T.sendsLink })).toHaveAttribute("target", "_blank");
  expect(screen.getByRole("link", { name: T.sendsLink })).toHaveClass("text-text", "underline");
});

it.each(["unavailable", "open", "elsewhere"])("keeps a keyboard retry in context when the next read is %s", async outcome => {
  let finish!: (value: unknown) => void;
  const offline = { state: "unavailable", reason: EXIT_STATUS.unreadable };
  api.readExitGate.mockResolvedValueOnce(offline).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  mount();
  const again = await screen.findByRole("button", { name: T.again });
  expect(again).not.toHaveFocus();
  again.focus();
  fireEvent.click(again);
  const home = screen.getByRole("link", { name: T.home });
  expect(screen.getByText(T.checking)).toHaveFocus();
  if (outcome === "elsewhere") home.focus();
  await act(async () => finish(outcome === "open" ? { state: "open", snapshotId: 7 } : offline));
  if (outcome === "elsewhere") expect(home).toHaveFocus();
  else expect(screen.getByText(outcome === "open" ? EXIT_STATUS.open : EXIT_STATUS.unreadable)).toHaveFocus();
  expect(api.readExitGate).toHaveBeenCalledTimes(2);
  expect(api.prepareExit).not.toHaveBeenCalled();
  expect(api.submitExit).not.toHaveBeenCalled();
});

it.each(["failed", "unknown"])("focuses the next read after a %s receipt without resubmitting", async state => {
  api.submitExit.mockResolvedValue({ state, hash: "0x123" });
  mount();
  await review();
  fireEvent.click(screen.getByRole("button", { name: T.sign }));
  expect(await screen.findByText(state === "failed" ? T.failed : T.unknown)).toBeVisible();
  api.readExitGate.mockResolvedValueOnce({ state: "unavailable", reason: EXIT_STATUS.unreadable });
  const again = screen.getByRole("button", { name: T.again });
  again.focus();
  fireEvent.click(again);
  expect(screen.getByText(T.checking)).toHaveFocus();
  expect(await screen.findByText(EXIT_STATUS.unreadable)).toHaveFocus();
  expect(api.submitExit).toHaveBeenCalledTimes(1);
  expect(api.readExitGate).toHaveBeenCalledTimes(2);
  expect(api.quoteExit).toHaveBeenCalledTimes(1);
  expect(api.prepareExit).toHaveBeenCalledTimes(1);
});
