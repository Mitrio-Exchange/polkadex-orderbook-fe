import { DepositRecovery } from "@/components/wallet/DepositRecovery";
import { useDepositRecovery } from "@orderbook/core/hooks/useDepositRecovery";
import { MOVE_FUNDS as M } from "@/copy/moveFunds";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, HashRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { Transfer } from "./Transfer";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
import { TRANSFER_PROGRESS as P } from "@/copy/transferProgress";
import { RECOVERY_PRIVACY } from "@/copy/recoveryPrivacy";
import { DEPOSIT_RECOVERY_EVENT } from "@/lib/wallet/depositRecovery";
vi.mock("@orderbook/core/hooks/useLocalDepositLimit", () => ({ useLocalDepositLimit: () => ({
  limit: { balance: 20_000_000n, minimum: 1n, max: 19_999_999n, blocked: null }, loading: false, failed: false,
}) }));
const mock = vi.hoisted(() => ({ main: "wallet-a", read: vi.fn(), check: vi.fn(), acknowledge: vi.fn(), deposit: vi.fn(), withdraw: vi.fn(), progress: vi.fn(),
  previewFile: vi.fn(), restore: vi.fn(), exportFile: vi.fn(), node: vi.fn(), nodeCheck: vi.fn(), close: vi.fn(), saved: null as unknown }));
vi.mock("@/config/venue", () => ({ venueConfig: { ok: true, config: { genesisHash: "chain", venueId: 0, pallet: "VenueSettlement", gatewayUrl: "https://node.invalid" } },
  venueNative: { id: "native", symbol: "UNIT", decimals: 12 } }));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({ venueService: () => ({ depositRecovery: () => mock, depositProgress: mock.progress, depositNode: mock.node }) }));
vi.mock("@orderbook/core/hooks", () => ({
  useFunds: () => ({ walletBalanceState: "ready", tradingBalanceState: "ready", balances: [{ asset: { id: "local:7", ticker: "VQ", decimal: 6 }, freeText: "10", onChainBalance: "20" }] }),
  useDeposit: () => ({ mutateAsync: mock.deposit, loading: false }), useWithdraw: () => ({ mutateAsync: mock.withdraw, loading: false }),
  useTransactionFee: () => ({ feeText: "0.01", success: true, loading: false }),
}));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: mock.main, tradeAddress: "key" } }) }));
vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({ useConnectWalletProvider: () => ({ selectedWallet: { address: mock.main }, localTradingAccounts: [{ address: "key" }] }) }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }) }));
vi.mock("@orderbook/core/providers/public/nativeApi", () => ({ useNativeApi: () => ({ api: { consts: { balances: { existentialDeposit: { toString: () => "1" } } } } }) }));
vi.mock("@/lib/wallet/depositExtrinsic", () => ({ depositExtrinsic: () => null }));
const hash = `0x${"aa".repeat(32)}`, blockHash = `0x${"bb".repeat(32)}`;
const saved = { version: 1, hash, beforeBlock: "1000", beforeHash: blockHash, main: "wallet-a", assetId: "local:7", units: "2500001", decimals: 6, ticker: "VQ",
  createdAt: 1, outcome: { state: "unknown", hash }, history: { floorBlock: "1000", headBlock: "1100", nextBlock: "1084", nextHash: blockHash, headHash: blockHash } };
beforeEach(() => {
  mock.main = "wallet-a"; mock.saved = null; mock.read.mockReset().mockImplementation(() => mock.saved);
  mock.check.mockReset().mockImplementation(async () => mock.saved);
  mock.acknowledge.mockReset().mockImplementation(async () => { mock.saved = null; window.dispatchEvent(new Event(DEPOSIT_RECOVERY_EVENT)); });
  mock.deposit.mockReset().mockImplementation(async () => { mock.saved = saved; window.dispatchEvent(new Event(DEPOSIT_RECOVERY_EVENT)); return saved.outcome; });
  mock.withdraw.mockReset().mockResolvedValue({ state: "requested", seq: 1 });
  mock.progress.mockReset().mockResolvedValue("waiting");
  mock.previewFile.mockReset().mockReturnValue(saved);
  mock.exportFile.mockReset();
  mock.close.mockReset().mockResolvedValue(undefined);
  mock.nodeCheck.mockReset().mockImplementation(async () => { mock.saved = { ...saved, history: undefined }; return mock.saved; });
  mock.node.mockReset().mockReturnValue({ check: mock.nodeCheck, close: mock.close });
  mock.restore.mockReset().mockImplementation(async () => {
    mock.saved = { ...saved, imported: true, history: undefined }; window.dispatchEvent(new Event(DEPOSIT_RECOVERY_EVENT)); return mock.saved;
  });
});
function open(ipfs = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const child = <Transfer />;
  return render(<QueryClientProvider client={client}>{ipfs ? <HashRouter>{child}</HashRouter>
    : <MemoryRouter initialEntries={["/wallet/transfer?asset=local:7"]}>{child}</MemoryRouter>}</QueryClientProvider>);
}
it("restores an uncertain sent deposit after remount, with no resend action or wallet prompt", async () => {
  const first = open(); await waitFor(() => expect(screen.getByPlaceholderText("0.00")).toBeInTheDocument());
  fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "2.500001" } });
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  await screen.findByRole("heading", { name: T.title }); first.unmount(); open();
  await screen.findByRole("heading", { name: T.title });
  expect(screen.getByText("2.500001 VQ")).toBeInTheDocument();
  expect(screen.getByText(T.origin)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: M.confirm })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: T.done })).not.toBeInTheDocument();
  expect(mock.deposit).toHaveBeenCalledOnce(); expect(mock.check).not.toHaveBeenCalled();
});
it("shows the balance check for a restored refusal without submitting again", async () => {
  mock.saved = { ...saved, outcome: { state: "failed", hash } };
  open();
  const refusal = await screen.findByText(P.failed);
  expect(refusal).toHaveTextContent(/check your wallet balance in Funds and review the amount/i);
  expect(screen.getByText(hash)).toBeVisible();
  expect(screen.queryByRole("button", { name: M.confirm })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: T.done }));
  await screen.findByPlaceholderText("0.00");
  expect(mock.acknowledge).toHaveBeenCalledWith(hash);
  expect(mock.deposit).not.toHaveBeenCalled();
});
it("offers a bounded read-only search and leaves a failed check visibly unresolved", async () => {
  mock.saved = saved; mock.check.mockRejectedValueOnce(Error("offline")); open();
  await userEvent.click(await screen.findByRole("button", { name: T.more }));
  expect(await screen.findByText(T.checkFailed)).toBeInTheDocument();
  expect(screen.queryByText(P.failed)).not.toBeInTheDocument();
  expect(screen.getByText(T.pending)).toBeInTheDocument(); expect(mock.deposit).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: T.more })).toBeEnabled();
});
it("keeps send-to-wallet reachable while a deposit is unresolved", async () => {
  mock.saved = saved; open();
  await screen.findByRole("heading", { name: T.title });
  await userEvent.click(await screen.findByRole("link", { name: T.withdraw }));
  fireEvent.change(await screen.findByPlaceholderText("0.00"), { target: { value: "1" } });
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(mock.withdraw).toHaveBeenCalledOnce(); expect(mock.deposit).not.toHaveBeenCalled();
});
it("requires acknowledgement of a restored known result before another deposit", async () => {
  mock.saved = { ...saved, imported: true, outcome: { state: "finalized", hash, blockHash, ingressNonce: "41" } }; open();
  expect(await screen.findByText(P.finalized)).toBeInTheDocument();
  expect(screen.getByText(T.fileDisplay)).toBeInTheDocument(); expect(screen.getByRole("button", { name: T.fileSave })).toBeEnabled();
  expect(screen.getByText(T.kept)).toBeInTheDocument(); expect(screen.queryByText(P.scope)).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: T.done }));
  await screen.findByPlaceholderText("0.00"); expect(mock.acknowledge).toHaveBeenCalledWith(hash);
});
it("does not show an unreadable saved record as an empty form", async () => {
  mock.read.mockImplementation(() => { throw Error("bad json"); }); open();
  expect(await screen.findByText(T.readFailed)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: M.confirm })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: T.withdraw })).toBeInTheDocument();
});
it("checks node progress for a restored receipt when the wallet display format changed", async () => {
  mock.main = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
  mock.saved = { ...saved, main: "0xd43593c715fdd31c61141abd04a99fd6822c8558854ccde39a5684e7a56da27d",
    outcome: { state: "finalized", hash, blockHash, ingressNonce: "41" } };
  open(); await screen.findByText(P.finalized);
  await waitFor(() => expect(mock.progress).toHaveBeenCalledWith("41", expect.any(AbortSignal)));
  expect(await screen.findByText(P.waiting)).toBeInTheDocument();
});
it("uses portable hash links when served from IPFS", async () => {
  window.history.replaceState(null, "", "/#/wallet/transfer?asset=local:7"); mock.saved = saved;
  const view = open(true);
  try {
    const link = await screen.findByRole("link", { name: T.withdraw }); expect(link.getAttribute("href")).toContain("#/wallet/transfer?");
    await userEvent.click(link); expect(await screen.findByRole("button", { name: M.confirm })).toBeInTheDocument();
  } finally { view.unmount(); window.history.replaceState(null, "", "/"); }
});
it("previews a browser file, guards new sends, and imports without a wallet prompt or automatic check", async () => {
  mock.main = `0x${"11".repeat(32)}`;
  const portable = { format: "venue-deposit-recovery", version: 1, genesisHash: `0x${"33".repeat(32)}`,
    venueId: 0, pallet: "venueSettlement", main: mock.main, hash, beforeBlock: saved.beforeBlock, beforeHash: blockHash,
    assetId: saved.assetId, units: saved.units, decimals: saved.decimals, ticker: saved.ticker, createdAt: saved.createdAt };
  const text = JSON.stringify(portable);
  mock.previewFile.mockReturnValue(portable);
  mock.restore.mockImplementationOnce(async () => {
    mock.saved = { ...saved, main: mock.main, imported: true, history: undefined };
    window.dispatchEvent(new Event(DEPOSIT_RECOVERY_EVENT)); return mock.saved;
  });
  open(); await screen.findByPlaceholderText("0.00");
  fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "1" } });
  expect(screen.getByRole("button", { name: M.confirm })).toBeEnabled();
  await userEvent.click(screen.getByText(T.fileTitle));
  const file = new File([text], "transfer.json", { type: "application/json" });
  await userEvent.upload(screen.getByLabelText(T.fileChoose), file);
  await screen.findByRole("button", { name: T.fileUse });
  expect(mock.previewFile).toHaveBeenCalledWith(text);
  expect(screen.getByText(T.fileDisplay)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
  expect(screen.getByText(T.filePause)).toBeVisible();
  expect(mock.restore).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: T.fileUse }));
  await screen.findByRole("heading", { name: T.title });
  expect(screen.getByText(T.fileDisplay)).toBeInTheDocument();
  expect(mock.restore).toHaveBeenCalledWith(text, expect.any(AbortSignal));
  expect(mock.deposit).not.toHaveBeenCalled(); expect(mock.withdraw).not.toHaveBeenCalled(); expect(mock.check).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: T.check })); expect(mock.check).toHaveBeenCalledOnce();
});
it("contains a rendering fault in the transfer panel and leaves the page usable", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  try {
    mock.previewFile.mockReturnValue({ ...saved, units: "broken" }); open(); await screen.findByPlaceholderText("0.00");
    await userEvent.click(screen.getByText(T.fileTitle));
    await userEvent.upload(screen.getByLabelText(T.fileChoose), new File(["file"], "transfer.json"));
    expect(await screen.findByRole("alert")).toHaveTextContent(`${P.title} could not load.`);
    expect(screen.getByRole("heading", { name: M.addTitle })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByPlaceholderText("0.00"); expect(mock.restore).not.toHaveBeenCalled(); expect(mock.deposit).not.toHaveBeenCalled();
  } finally { log.mockRestore(); }
});
async function openTransferNode() {
  mock.saved = saved;
  open();
  const summary = await screen.findByText(T.nodeTitle);
  await userEvent.click(summary);
  const input = screen.getByLabelText(T.nodeLabel);
  const check = screen.getByRole("button", { name: T.nodeCheck });
  return { summary, input, check };
}

it("sizes the saved transfer node controls for touch", async () => {
  const { summary, input, check } = await openTransferNode();
  for (const control of [summary, input, check]) expect(control).toHaveClass("min-h-[44px]");
});

it("never announces the empty server action as available", async () => {
  const { check } = await openTransferNode();
  expect(check).toBeDisabled();
  expect(check).not.toHaveAttribute("aria-disabled", "false");
});

it("describes the saved transfer node check before connecting", async () => {
  const { input, check } = await openTransferNode();
  await userEvent.type(input, "wss://archive.test");
  await userEvent.tab();
  expect(check).toHaveFocus();
  expect(check).toHaveAccessibleDescription([T.nodeTrust, T.nodeUnverified, T.nodeScope].join(" "));
  expect(mock.node).not.toHaveBeenCalled();
});

it("returns to a rejected saved transfer node link with the error already available", async () => {
  const { input, check } = await openTransferNode();
  await userEvent.type(input, "ws://archive.test");
  const states: (string | null)[] = [];
  input.addEventListener("focus", () => states.push(input.getAttribute("aria-invalid")));
  for (let attempt = 0; attempt < 2; attempt++) {
    await userEvent.tab();
    expect(check).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(input).toHaveFocus();
    expect(input).toHaveAccessibleDescription(expect.stringContaining(T.nodeUrl));
  }
  expect(states).toEqual(["true", "true"]);
  await userEvent.clear(input);
  expect(input).toHaveAccessibleDescription(`${RECOVERY_PRIVACY.reports} ${RECOVERY_PRIVACY.node}`);
  expect(mock.node).not.toHaveBeenCalled();
  expect(mock.check).not.toHaveBeenCalled();
  expect(mock.deposit).not.toHaveBeenCalled();
});

it("connects only on an explicit custom-node check after the default node fails", async () => {
  mock.saved = saved; mock.check.mockRejectedValueOnce(Error("offline")); open();
  await userEvent.click(await screen.findByRole("button", { name: T.more })); await screen.findByText(T.checkFailed);
  await userEvent.click(screen.getByText(T.nodeTitle));
  expect(screen.getByText(T.nodeDefault)).toHaveTextContent(T.check);
  expect(screen.getByText(T.nodeDefault)).toHaveTextContent(T.more);
  expect(screen.getByLabelText(T.nodeLabel)).toHaveAccessibleName(/server link/i);
  expect(screen.getByLabelText(T.nodeLabel)).toHaveAccessibleDescription(/hides.*link.*error reports.*server.*connection/i);
  expect(screen.getByRole("button", { name: T.nodeCheck })).toHaveAccessibleDescription(/trust.*wrong answers/i);
  for (const notice of Object.values(RECOVERY_PRIVACY)) expect(screen.getByText(notice)).toBeVisible();
  const input = screen.getByLabelText(T.nodeLabel);
  expect(input).toHaveAccessibleDescription(`${RECOVERY_PRIVACY.reports} ${RECOVERY_PRIVACY.node}`);
  await userEvent.type(input, "http://bad.test");
  await userEvent.click(screen.getByRole("button", { name: T.nodeCheck }));
  expect(screen.getByText(T.nodeUrl)).toBeInTheDocument(); expect(mock.node).not.toHaveBeenCalled();
  expect(input).toHaveAccessibleDescription(/wss:\/\/.*backslash.*#/i);
  await userEvent.clear(input); await userEvent.type(input, "wss://archive.test/private?key=secret");
  expect(mock.node).not.toHaveBeenCalled(); expect(screen.getByText(T.nodeUnverified)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: T.nodeCheck }));
  await waitFor(() => expect(mock.nodeCheck).toHaveBeenCalledOnce()); expect(mock.close).toHaveBeenCalledOnce();
  expect(screen.getByText("archive.test")).toBeInTheDocument(); expect(screen.queryByText("private?key=secret")).not.toBeInTheDocument();
  expect(mock.check).toHaveBeenCalledOnce(); expect(mock.deposit).not.toHaveBeenCalled(); expect(mock.withdraw).not.toHaveBeenCalled();
});
it("does not announce the custom server as busy during a default search", async () => {
  const { input, check } = await openTransferNode();
  await userEvent.type(input, "wss://archive.test");
  let finish!: (value: typeof saved) => void;
  mock.check.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await userEvent.click(screen.getByRole("button", { name: T.more }));
  await screen.findByRole("button", { name: T.stop });
  expect(check).not.toHaveAttribute("aria-busy", "true");
  expect(check).toBeDisabled();
  expect(mock.node).not.toHaveBeenCalled();
  await act(async () => finish(saved));
});

it("clears the previous server failure description when the link changes", async () => {
  const { input, check } = await openTransferNode();
  mock.nodeCheck.mockRejectedValueOnce(new Error("offline"));
  await userEvent.type(input, "wss://archive.test{Enter}");
  await screen.findByText(T.nodeFailed);
  expect(check).toHaveAccessibleDescription(expect.stringContaining(T.nodeFailed));
  await userEvent.type(input, "/other");
  expect(check).toHaveAccessibleDescription([T.nodeTrust, T.nodeUnverified, T.nodeScope].join(" "));
  expect(mock.nodeCheck).toHaveBeenCalledOnce();
});

it("rejects repeat form submissions before the custom reader is invoked", async () => {
  mock.saved = saved;
  const checkAtNode = vi.fn();
  const client = new QueryClient();
  function Pending({ busy = false }: { busy?: boolean }) {
    const recovery = useDepositRecovery(mock.main);
    return <DepositRecovery recovery={{ ...recovery, checkAtNode, busy, nodeHost: busy ? "archive.test" : null }} />;
  }
  const { rerender } = render(<QueryClientProvider client={client}><MemoryRouter><Pending /></MemoryRouter></QueryClientProvider>);
  await userEvent.click(await screen.findByText(T.nodeTitle));
  await userEvent.type(screen.getByLabelText(T.nodeLabel), "wss://archive.test{Enter}");
  expect(checkAtNode).toHaveBeenCalledOnce();
  rerender(<QueryClientProvider client={client}><MemoryRouter><Pending busy /></MemoryRouter></QueryClientProvider>);
  const check = screen.getByRole("button", { name: T.nodeCheck });
  fireEvent.submit(check.closest("form")!);
  expect(checkAtNode).toHaveBeenCalledOnce();
});

it("keeps keyboard focus through a slow custom server failure and checks only once until retry", async () => {
  const { input, check } = await openTransferNode();
  let fail!: (cause: Error) => void;
  mock.nodeCheck.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
  await userEvent.type(input, "wss://archive.test");
  await userEvent.tab();
  expect(check).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  await waitFor(() => expect(mock.nodeCheck).toHaveBeenCalledOnce());
  expect(check).toBeEnabled();
  expect(check).toHaveAttribute("aria-disabled", "true");
  expect(check).toHaveAttribute("aria-busy", "true");
  expect(check).toHaveAccessibleDescription(expect.stringContaining(T.checking));
  expect(check).toHaveFocus();
  await userEvent.keyboard("{Enter} ");
  expect(mock.node).toHaveBeenCalledOnce();
  await act(async () => fail(new Error("offline")));
  const failure = await screen.findByText(T.nodeFailed);
  expect(check.compareDocumentPosition(failure) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(check).toHaveAccessibleDescription(expect.stringContaining(T.nodeFailed));
  expect(check).toHaveFocus();
  expect(check).not.toHaveAttribute("aria-disabled", "true");
  expect(check).not.toHaveAttribute("aria-busy", "true");
  await userEvent.keyboard("{Enter}");
  await waitFor(() => expect(mock.nodeCheck).toHaveBeenCalledTimes(2));
  expect(mock.check).not.toHaveBeenCalled();
  expect(mock.deposit).not.toHaveBeenCalled();
});

it.each(["stay", "leave", "blur"])("hands off the server link to the check and respects focus on result: %s", async mode => {
  const { input, check } = await openTransferNode();
  const result = { ...saved, outcome: { state: "failed", hash } };
  let finish!: (value: typeof result) => void;
  mock.nodeCheck.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await userEvent.type(input, "wss://archive.test{Enter}");
  await waitFor(() => expect(mock.nodeCheck).toHaveBeenCalledOnce());
  expect(check).toHaveFocus();
  const outside = screen.getByRole("link", { name: T.withdraw });
  if (mode === "leave") outside.focus();
  if (mode === "blur") check.blur();
  mock.saved = result;
  await act(async () => finish(result));
  const outcome = await screen.findByText(P.failed);
  // The pending card is replaced, so check the link on the current screen.
  const destination = screen.getByRole("link", { name: T.withdraw });
  expect(mode === "leave" ? destination : mode === "blur" ? document.body : outcome).toHaveFocus();
  expect(mock.deposit).not.toHaveBeenCalled();
});

it("keeps Stop and withdrawals reachable during a custom search and forgets the URL on reload", async () => {
  mock.saved = saved;
  mock.node.mockImplementation((_main, _url, signal: AbortSignal) => ({ close: mock.close,
    check: () => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason))) }));
  const first = open(); await screen.findByRole("heading", { name: T.title });
  await userEvent.click(screen.getByText(T.nodeTitle)); await userEvent.type(screen.getByLabelText(T.nodeLabel), "wss://archive.test");
  await userEvent.click(screen.getByRole("button", { name: T.nodeCheck }));
  expect(screen.getByLabelText(T.nodeLabel)).toBeDisabled(); expect(screen.getByRole("link", { name: T.withdraw })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: T.stop }));
  await screen.findByText(T.stopped); await waitFor(() => expect(mock.close).toHaveBeenCalledOnce());
  expect(screen.getByRole("button", { name: T.nodeCheck })).toBeEnabled();
  first.unmount(); open(); await screen.findByRole("heading", { name: T.title });
  await userEvent.click(screen.getByText(T.nodeTitle)); expect(screen.getByLabelText(T.nodeLabel)).toHaveValue("");
  expect(mock.node).toHaveBeenCalledOnce(); expect(mock.deposit).not.toHaveBeenCalled();
});
it("shows a recovered result and a separate cleanup failure without losing acknowledgement", async () => {
  mock.saved = saved; mock.close.mockRejectedValueOnce(Error("secret"));
  mock.nodeCheck.mockImplementationOnce(async () => {
    mock.saved = { ...saved, outcome: { state: "finalized", hash, blockHash, ingressNonce: "41" } }; return mock.saved;
  });
  open(); await screen.findByRole("heading", { name: T.title });
  await userEvent.click(screen.getByText(T.nodeTitle)); await userEvent.type(screen.getByLabelText(T.nodeLabel), "wss://archive.test");
  await userEvent.click(screen.getByRole("button", { name: T.nodeCheck }));
  expect(await screen.findByText(P.finalized)).toBeInTheDocument(); expect(await screen.findByText(T.nodeClose)).toBeInTheDocument();
  expect(screen.getByText("archive.test")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: T.done })); await screen.findByPlaceholderText("0.00");
  expect(mock.acknowledge).toHaveBeenCalledWith(hash);
});

it("announces a restored reference copy separately from the pending transfer", async () => {
  mock.saved = saved;
  const user = userEvent.setup();
  open();
  const copy = await screen.findByRole("button", { name: P.copy });
  const notice = screen.getByRole("status", { name: P.copy });
  expect(notice).toBeEmptyDOMElement();
  copy.focus();
  await user.keyboard("{Enter}");
  expect(await navigator.clipboard.readText()).toBe(hash);
  expect(notice).toHaveTextContent(P.copied);
  expect(copy).toHaveFocus();
  expect(screen.getByText(T.pending)).toBeVisible();
  expect(mock.check).not.toHaveBeenCalled();
  expect(mock.deposit).not.toHaveBeenCalled();
  expect(mock.acknowledge).not.toHaveBeenCalled();
});

it("links the saved search to its warning and failed check without another send", async () => {
  mock.saved = saved;
  mock.check.mockRejectedValueOnce(new Error("offline"));
  const user = userEvent.setup();
  open();
  const search = await screen.findByRole("button", { name: T.more });
  expect(search).toHaveAccessibleDescription(expect.stringContaining(T.pending));
  search.focus();
  await user.keyboard("{Enter}");
  await screen.findByText(T.checkFailed);
  expect(search).toHaveFocus();
  expect(search).toHaveAccessibleDescription(expect.stringContaining(T.checkFailed));
  expect(mock.check).toHaveBeenCalledOnce();
  expect(mock.deposit).not.toHaveBeenCalled();
});

it("keeps Stop reachable by keyboard and returns to search when the read stops", async () => {
  mock.saved = saved;
  let finish!: (value: typeof saved) => void;
  mock.check.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const user = userEvent.setup();
  open();
  const search = await screen.findByRole("button", { name: T.more });
  search.focus();
  await user.keyboard("{Enter}");
  const stop = await screen.findByRole("button", { name: T.stop });
  expect(search).toHaveFocus();
  expect(search).toHaveAttribute("aria-busy", "true");
  expect(search).toHaveAttribute("aria-disabled", "true");
  await user.keyboard("{Enter}");
  expect(mock.check).toHaveBeenCalledOnce();
  await user.tab();
  expect(stop).toHaveFocus();
  expect(stop).toHaveClass("min-h-[44px]");
  await user.keyboard("{Enter}");
  await screen.findByText(T.stopped);
  await act(async () => finish(saved));
  await waitFor(() => expect(screen.queryByRole("button", { name: T.stop })).toBeNull());
  expect(search).toHaveFocus();
  expect(search).toHaveAccessibleDescription(expect.stringContaining(T.stopped));
  expect(mock.deposit).not.toHaveBeenCalled();
});

it("provides full touch targets for saved transfer search, details and navigation", async () => {
  mock.saved = saved;
  open();
  const search = await screen.findByRole("button", { name: T.more });
  for (const name of [P.funds, T.withdraw]) {
    expect.soft(screen.getByRole("link", { name })).toHaveClass("text-text", "underline", "trade-focus");
  }
  for (const target of [search, screen.getByText(T.details), screen.getByRole("link", { name: P.funds }),
    screen.getByRole("link", { name: T.withdraw })]) {
    expect(target).toHaveClass("min-h-[44px]");
  }
});

it("describes the saved transfer read failure at Retry", async () => {
  mock.read.mockImplementation(() => { throw new Error("offline"); });
  open();
  const retry = await screen.findByRole("button", { name: T.retry });
  expect(retry).toHaveAccessibleDescription(T.readFailed);
  expect(retry).toHaveClass("min-h-[44px]");
  expect(mock.deposit).not.toHaveBeenCalled();
});

it.each(["search", "stop", "other"])("preserves keyboard context when a saved result replaces %s", async source => {
  mock.saved = saved;
  const result = { ...saved, outcome: { state: "failed", hash } };
  let finish!: (value: typeof result) => void;
  mock.check.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const user = userEvent.setup();
  open();
  const search = await screen.findByRole("button", { name: T.more });
  search.focus();
  await user.keyboard("{Enter}");
  const stop = await screen.findByRole("button", { name: T.stop });
  if (source === "stop") stop.focus();
  if (source === "other") {
    const external = document.createElement("button");
    document.body.appendChild(external);
    try {
      external.focus();
      mock.saved = result;
      await act(async () => finish(result));
      await screen.findByText(P.failed);
      expect(external).toHaveFocus();
    } finally { external.remove(); }
  } else {
    mock.saved = result;
    await act(async () => finish(result));
    expect(await screen.findByText(P.failed)).toHaveFocus();
  }
  expect(mock.deposit).not.toHaveBeenCalled();
});

it("keeps the warning with Stop and explains when the search has been stopped", async () => {
  mock.saved = saved;
  let finish!: (value: typeof saved) => void;
  mock.check.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const user = userEvent.setup();
  open();
  await user.click(await screen.findByRole("button", { name: T.more }));
  const stop = screen.getByRole("button", { name: T.stop });
  expect(stop).toHaveAccessibleDescription(expect.stringContaining(T.checking));
  await user.click(stop);
  expect(stop).toHaveAttribute("aria-disabled", "true");
  expect(stop).toHaveAccessibleDescription(expect.stringContaining(T.stopped));
  await act(async () => finish(saved));
});

it("prevents keyboard repeats at the saved search and Stop controls", async () => {
  mock.saved = saved;
  const check = vi.fn();
  const stop = vi.fn();
  function PendingSearch() {
    const recovery = useDepositRecovery(mock.main);
    return <DepositRecovery recovery={{ ...recovery, busy: true, stopped: true, check, stop }} />;
  }
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><PendingSearch /></MemoryRouter></QueryClientProvider>);
  const search = await screen.findByRole("button", { name: T.checking });
  search.focus();
  await user.keyboard("{Enter}");
  await user.tab();
  expect(screen.getByRole("button", { name: T.stop })).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(check).not.toHaveBeenCalled();
  expect(stop).not.toHaveBeenCalled();
});

it("explains an unsuccessful Done action without exposing browser details or repeating the transfer", async () => {
  mock.saved = { ...saved, outcome: { state: "failed", hash } };
  mock.acknowledge.mockRejectedValueOnce(new Error("private storage diagnostic"));
  const user = userEvent.setup();
  open();
  const done = await screen.findByRole("button", { name: T.done });
  await user.click(done);
  const warning = await screen.findByRole("alert");
  expect(warning).toHaveTextContent(/could not.*saved result/i);
  expect(warning).toHaveTextContent(/site storage.*try again/i);
  expect(warning).toHaveTextContent(/do not send the transfer again/i);
  expect(screen.queryByText(/private storage diagnostic/)).toBeNull();
  expect(screen.getByText(P.failed)).toBeVisible();
  expect(screen.getByText(hash)).toBeVisible();
  expect(screen.queryByPlaceholderText("0.00")).toBeNull();
  await user.click(done);
  await screen.findByPlaceholderText("0.00");
  expect(mock.acknowledge).toHaveBeenCalledTimes(2);
  expect(mock.deposit).not.toHaveBeenCalled();
  expect(mock.check).not.toHaveBeenCalled();
});
