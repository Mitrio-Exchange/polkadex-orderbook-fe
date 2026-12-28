import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { historyLink, HISTORY_TAB } from "@/lib/routes/history";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Link, MemoryRouter, Outlet, useLocation } from "react-router-dom";
import { App } from "./App";

vi.mock("@aksumite/react-providers", () => ({}));
vi.mock("@/pages/Legal", () => ({ Legal: () => null, Terms: () => null, Privacy: () => null, Risks: () => <h1>Risk reference</h1> }));
vi.mock("@/components/layout/Maintenance", () => ({ Maintenance: () => null }));
vi.mock("@/components/layout/AppShell", () => ({ AppShell: () => <main><Outlet /></main> }));
vi.mock("@/pages/Home", () => ({ Home: () => <h1>Home entry</h1> }));
vi.mock("@/pages/Markets", () => ({ Markets: () => <h1>Market directory</h1> }));
vi.mock("@/pages/Trade", () => ({ Trade: () => null }));
vi.mock("@/pages/Deposit", () => ({ Deposit: () => null }));
vi.mock("@/pages/Transfer", () => ({ Transfer: () => <h1>Transfer form</h1> }));
vi.mock("@/pages/Wallet", () => ({ Wallet: () => null }));
vi.mock("@/pages/TradingAccounts", () => ({ TradingAccounts: () => null }));
vi.mock("@/pages/History", () => ({ History: () => null }));
vi.mock("@/pages/Faucet", () => ({ Faucet: () => null }));
const Path = () => <output>{useLocation().pathname}</output>;

it("renders Home at the root while keeping the Markets directory at its own URL", () => {
  const home = render(<MemoryRouter initialEntries={["/"]}><App /><Path /></MemoryRouter>);
  expect(screen.getByRole("heading", { name: "Home entry" })).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent(/^\/$/);
  home.unmount();
  render(<MemoryRouter initialEntries={["/markets"]}><App /><Path /></MemoryRouter>);
  expect(screen.getByRole("heading", { name: "Market directory" })).toBeInTheDocument();
});

it("registers the risk document on the live exchange", async () => {
  render(<MemoryRouter initialEntries={["/risks"]}><App /></MemoryRouter>);
  expect(await screen.findByRole("heading", { name: "Risk reference" })).toBeVisible();
});

const networkConnection = vi.hoisted(() => vi.fn());
vi.mock("@orderbook/core/utils/orderbookService/venue/chain", async original => ({
  ...await original<typeof import("@orderbook/core/utils/orderbookService/venue/chain")>(), chainConnection: networkConnection,
}));
const network = "0x" + "11".repeat(32);
vi.mock("@/config/venue", async original => ({
  ...await original<typeof import("@/config/venue")>(), venueConfig: { ok: true, config: {
    genesisHash: "0x" + "11".repeat(32), venueId: 0, pallet: "VenueSettlement", rpcUrl: "wss://venue.invalid",
  } },
}));
const blockHash = "0x" + "ab".repeat(32);
const headHash = "0x" + "cd".repeat(32);
const transaction = "0x" + "ef".repeat(32);
const account = "0x" + "22".repeat(32);
const asHex = (value: string) => ({ toHex: () => value });
const recordPath = (kind: string, id: string) => `/wallet/activity/record/${network}/0/VenueSettlement/${kind}/4790/${id}`;

function networkFixture() {
  const deposit = { section: "venueSettlement", method: "Deposited", data: [
    account, { type: "Local", value: "7" }, "900719925474099300000001", "9007199254740993",
  ] };
  const claimed = { section: "venueSettlement", method: "WithdrawalClaimed", data: [
    "9007199254740993", "2", account, { type: "Native", value: "" }, "500000000",
  ] };
  const events = [deposit, claimed].map(event => ({ event, phase: { isApplyExtrinsic: true, asApplyExtrinsic: 0 } }));
  const block = { header: { hash: asHex(blockHash), number: "4790" }, extrinsics: [{ hash: asHex(transaction) }] };
  const at = { consts: { venueSettlement: { venueId: 0 } }, query: {
    timestamp: { now: async () => "1796446932000" }, system: { events: async () => events },
  } };
  const chain = { getFinalizedHead: async () => asHex(headHash), getHeader: async () => ({ hash: asHex(headHash), number: "4800" }),
    getBlockHash: vi.fn(async () => asHex(blockHash)), getBlock: vi.fn(async () => ({ block })) };
  const api = { isReady: Promise.resolve(), genesisHash: asHex(network), consts: at.consts, rpc: { chain }, at: vi.fn(async () => at) };
  networkConnection.mockReturnValue(api);
  return { api, at, chain, block, events };
}
function openRecord(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></QueryClientProvider>);
}

describe("network record links", () => {
  beforeEach(() => networkConnection.mockReset());

  it.each([
    ["deposit", "4790-0", "900719925474099300000001", "local:7"],
    ["withdrawal", "9007199254740993-2", "500000000", "native"],
  ])("opens the finalized %s event directly from a shared link", async (kind, id, units, asset) => {
    const { api } = networkFixture();
    openRecord(recordPath(kind, id));
    await act(() => vi.dynamicImportSettled());
    expect(await screen.findByRole("heading", { name: "Network record" })).toBeVisible();
    expect(await screen.findByText(blockHash)).toBeVisible();
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getByText("2026-12-05 05:02:12 UTC")).toBeVisible();
    expect(screen.getByText(units)).toBeVisible();
    expect(screen.getByText(asset)).toBeVisible();
    expect(screen.getByText(account)).toBeVisible();
    expect(screen.getByText(transaction)).toBeVisible();
    expect(screen.getByText("9007199254740993")).toBeVisible();
    expect(screen.getByRole("link", { name: "Back to transfers" })).toHaveAttribute("href", historyLink(kind === "deposit" ? HISTORY_TAB.deposits : HISTORY_TAB.withdrawals));
    expect(api.at).toHaveBeenCalledWith(blockHash);
  });
  const claim = (change: Record<string, string> = {}) => "?" + new URLSearchParams({ wallet: account, coin: "local:7", units: "900719925474099300000001", ...change });
  it("opens a deposit whose link names the wallet, coin and amount that the network holds", async () => {
    networkFixture();
    openRecord(recordPath("deposit", "4790-0") + claim());
    expect(await screen.findByText(blockHash)).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it.each([["wallet", "0x" + "33".repeat(32)], ["coin", "native"], ["units", "900719925474099300000000"]])("shows no record when the link names another %s", async (key, value) => {
    networkFixture();
    openRecord(recordPath("deposit", "4790-0") + claim({ [key]: value }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The network holds another wallet, coin or amount there. Do not rely on this link.");
    for (const shown of [blockHash, transaction, account]) expect(screen.queryByText(shown)).toBeNull();
  });
  it("checks the details again when a link to the same record names another wallet", async () => {
    networkFixture();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[recordPath("deposit", "4790-0") + claim()]}>
      <App /><Link to={recordPath("deposit", "4790-0") + claim({ wallet: "0x" + "33".repeat(32) })}>Other details</Link>
    </MemoryRouter></QueryClientProvider>);
    await screen.findByText(blockHash);
    fireEvent.click(screen.getByRole("link", { name: "Other details" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Do not rely on this link.");
    expect(screen.queryByText(blockHash)).toBeNull();
  });
  it("does not read the network for a link whose details cannot be read", async () => {
    networkFixture();
    openRecord(recordPath("deposit", "4790-0") + "?wallet=5Main");
    expect(await screen.findByRole("alert")).toHaveTextContent(/back to transfers/i);
    expect(networkConnection).not.toHaveBeenCalled();
  });
  it.each(["deposit", "withdrawal"])("directs a broken %s link back to the right transfer list", async kind => {
    openRecord(recordPath(kind, "bad"));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/back to transfers/i);
    expect(alert).not.toHaveTextContent(/check again/i);
    expect(screen.getByRole("link", { name: "Back to transfers" })).toHaveAttribute("href",
      historyLink(kind === "deposit" ? HISTORY_TAB.deposits : HISTORY_TAB.withdrawals));
    expect(screen.queryByRole("button", { name: "Check again" })).toBeNull();
    expect(networkConnection).not.toHaveBeenCalled();
  });

  it.each([["deposit", "4790-0"], ["withdrawal", "9007199254740993-2"]])(
    "explains how to check an unverified %s without repeating the transfer", async (kind, id) => {
      const { chain } = networkFixture();
      chain.getBlock.mockRejectedValueOnce(Error("private network detail"));
      openRecord(recordPath(kind, id));
      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(/check again/i);
      expect(alert).not.toHaveTextContent(/private network detail|send again|transfer again/i);
      expect(screen.queryByText(transaction)).toBeNull();
      expect(chain.getBlock).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole("button", { name: "Check again" }));
      expect(await screen.findByText(blockHash)).toBeVisible();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(chain.getBlock).toHaveBeenCalledTimes(2);
    });

  it("links a broken record warning to the return action and provides a full touch target", async () => {
    openRecord(recordPath("withdrawal", "bad"));
    const alert = await screen.findByRole("alert");
    const back = screen.getByRole("link", { name: "Back to transfers" });
    expect(back).toHaveAccessibleDescription(alert.textContent!);
    expect(back).toHaveClass("min-h-[44px]");
  });

  it("describes the retry and keeps keyboard focus on the verified record after success", async () => {
    const { chain } = networkFixture();
    chain.getBlock.mockRejectedValueOnce(Error("offline"));
    openRecord(recordPath("deposit", "4790-0"));
    const retry = await screen.findByRole("button", { name: "Check again" });
    expect(retry).toHaveAccessibleDescription(/could not check this transfer/i);
    expect(retry).toHaveClass("min-h-[44px]");
    retry.focus();
    fireEvent.click(retry, { detail: 0 });
    await screen.findByText(blockHash);
    expect(screen.getByRole("heading", { name: "Network record" })).toHaveFocus();
    expect(screen.getByRole("link", { name: "Back to transfers" })).not.toHaveAttribute("aria-describedby");
  });

  it("keeps the retry focused and prevents duplicate checks during a slow read", async () => {
    const { chain } = networkFixture();
    let reject!: (error: Error) => void;
    chain.getBlock.mockRejectedValueOnce(Error("offline")).mockImplementationOnce(() =>
      new Promise<never>((_, fail) => { reject = fail; }));
    openRecord(recordPath("deposit", "4790-0"));
    const retry = await screen.findByRole("button", { name: "Check again" });
    retry.focus();
    fireEvent.click(retry, { detail: 0 });
    await screen.findByText("Looking up this transfer...");
    expect(retry).toHaveFocus();
    expect(retry).toHaveAttribute("aria-disabled", "true");
    expect(retry).toHaveAccessibleDescription(/looking up this transfer/i);
    fireEvent.click(retry);
    expect(chain.getBlock).toHaveBeenCalledTimes(2);
    reject(Error("still offline"));
    await screen.findByRole("alert");
    expect(retry).toHaveFocus();
    expect(retry).not.toHaveAttribute("aria-disabled", "true");
    expect(retry).toHaveAccessibleDescription(/could not check this transfer/i);
  });

  it("does not carry a pending retry into another transfer record", async () => {
    const { chain } = networkFixture();
    chain.getBlock.mockRejectedValueOnce(Error("offline")).mockImplementation(() => new Promise<never>(() => {}));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[recordPath("deposit", "4790-0")]}>
      <App /><Link to={recordPath("withdrawal", "9007199254740993-2")}>Other record</Link>
    </MemoryRouter></QueryClientProvider>);
    const retry = await screen.findByRole("button", { name: "Check again" });
    retry.focus();
    fireEvent.click(retry);
    await screen.findByText("Looking up this transfer...");
    fireEvent.click(screen.getByRole("link", { name: "Other record" }));
    expect(screen.getByRole("link", { name: "Back to transfers" })).toHaveAttribute("href", historyLink(HISTORY_TAB.withdrawals));
    expect(screen.queryByRole("button", { name: "Check again" })).toBeNull();
    expect(screen.getByText("Looking up this transfer...")).toBeVisible();
  });

  it.each(["pointer", "tab away"])("does not move focus on success after %s", async mode => {
    const { chain } = networkFixture();
    chain.getBlock.mockRejectedValueOnce(Error("offline"));
    openRecord(recordPath("deposit", "4790-0"));
    const retry = await screen.findByRole("button", { name: "Check again" });
    retry.focus();
    fireEvent.click(retry, { detail: mode === "pointer" ? 1 : 0 });
    const back = screen.getByRole("link", { name: "Back to transfers" });
    if (mode === "tab away") back.focus();
    await screen.findByText(blockHash);
    expect(screen.getByRole("heading", { name: "Network record" })).not.toHaveFocus();
    if (mode === "tab away") expect(back).toHaveFocus();
  });

  it("does not announce a fresh failure as a pending check succeeds", async () => {
    const { chain, block } = networkFixture();
    let finish!: () => void;
    chain.getBlock.mockRejectedValueOnce(Error("offline")).mockImplementationOnce(() =>
      new Promise(resolve => { finish = () => resolve({ block }); }));
    openRecord(recordPath("deposit", "4790-0"));
    const retry = await screen.findByRole("button", { name: "Check again" });
    retry.focus();
    fireEvent.click(retry, { detail: 0 });
    const notice = await screen.findByText("Looking up this transfer...");
    const changes: MutationRecord[] = [];
    const observer = new MutationObserver(records => changes.push(...records));
    observer.observe(notice, { attributes: true, attributeFilter: ["role"] });
    try {
      fireEvent.click(retry, { detail: 1 });
      finish();
      await screen.findByText(blockHash);
      expect(changes).toHaveLength(0);
      expect(screen.getByRole("heading", { name: "Network record" })).toHaveFocus();
    } finally { observer.disconnect(); }
  });

  it.each(["network", "venue", "pallet", "height", "event", "oversize"])("rejects a mismatched or invalid %s link before connecting", async kind => {
    const path = recordPath("deposit", "4790-0");
    const invalid = { network: path.replace(network, headHash), venue: path.replace("/0/", "/1/"),
      pallet: path.replace("VenueSettlement", "AnotherVenue"), height: path.replace("/4790/", "/4789/"),
      event: path.replace("4790-0", "4790-01"), oversize: path.replace("4790-0", "4790-4294967296") }[kind]!;
    openRecord(invalid);
    expect(await screen.findByRole("alert")).toHaveTextContent("This link does not match a transfer on the configured network.");
    expect(networkConnection).not.toHaveBeenCalled();
  });
  it.each([
    ["venueSettlement", "claimWithdrawal", "The network paid these coins to the wallet shown."],
    ["venueSettlement", "claimWithdrawalUnsigned", "The network paid these coins to the wallet shown."],
    ["venueSettlement", "claimWithdrawalTo", "The network sent these coins to another exchange."],
    ["utility", "batchAll", "The network recorded this send. We do not know where the coins went."],
    ["venueSettlement", "submitSnapshot", "The network recorded this send. We do not know where the coins went."],
    ["otherPallet", "claimWithdrawal", "The network recorded this send. We do not know where the coins went."],
  ])("identifies the destination of a finalized collection from its own call (%s.%s)", async (section, method, expected) => {
    const { block, events } = networkFixture();
    events.shift();
    events.push({ event: { section: "system", method: "ExtrinsicSuccess", data: [] }, phase: events[0].phase });
    Object.assign(block.extrinsics[0], { method: { section, method } });
    openRecord(recordPath("withdrawal", "9007199254740993-2"));
    expect(await screen.findByText(blockHash)).toBeVisible();
    expect(screen.getByText(expected)).toBeVisible();
    expect(screen.getByText("Address on the send")).toBeVisible();
    expect(screen.getByText("500000000")).toBeVisible();
    expect(screen.getByText(account)).toBeVisible();
  });

  it.each(["absent result", "failed", "both results", "duplicate success", "other pallet result", "other phase", "other claim", "no method", "initialization", "zero"])(
    "withholds a wallet payment for ambiguous or empty collection evidence (%s)", async problem => {
      const { block, events } = networkFixture();
      events.shift();
      if (problem !== "no method") Object.assign(block.extrinsics[0], { method: { section: "venueSettlement", method: "claimWithdrawal" } });
      const phase = events[0].phase;
      if (problem !== "absent result" && problem !== "failed") events.push({ event: { section: "system",
        method: "ExtrinsicSuccess", data: [] }, phase: { ...phase, asApplyExtrinsic: problem === "other phase" ? 1 : 0 } });
      if (problem === "duplicate success") events.push(events[1]);
      if (problem === "other pallet result") events[1].event.section = "outside";
      if (problem === "failed" || problem === "both results") events.push({ event: { section: "system", method: "ExtrinsicFailed", data: [] }, phase });
      if (problem === "other claim") events.push({ event: { ...events[0].event, data: ["44", ...events[0].event.data.slice(1)] }, phase });
      if (problem === "initialization") Object.assign(phase, { isApplyExtrinsic: false, isInitialization: true });
      if (problem === "zero") events[0].event.data[4] = "0";
      openRecord(recordPath("withdrawal", "9007199254740993-2"));
      expect(await screen.findByText(blockHash)).toBeVisible();
      expect(screen.getByText(problem === "zero" ? "No coins were paid in this collection." :
        "The network recorded this send. We do not know where the coins went.")).toBeVisible();
      expect(screen.queryByText("The network paid these coins to the wallet shown.")).toBeNull();
    },
  );

  it("never borrows another transaction's wallet destination for a finalized collection", async () => {
    const { block, events } = networkFixture();
    Object.assign(block.extrinsics[0], { method: { section: "venueSettlement", method: "claimWithdrawal" } });
    block.extrinsics.push(Object.assign({ hash: asHex(headHash) }, { method: { section: "utility", method: "batch" } }));
    events[1].phase.asApplyExtrinsic = 1;
    events.push({ event: { section: "system", method: "ExtrinsicSuccess", data: [] }, phase: events[1].phase });
    openRecord(recordPath("withdrawal", "9007199254740993-2"));
    expect(await screen.findByText(blockHash)).toBeVisible();
    expect(screen.getByText("The network recorded this send. We do not know where the coins went.")).toBeVisible();
    expect(screen.queryByText("The network paid these coins to the wallet shown.")).toBeNull();
  });

  it.each(["unfinalized", "node network", "historical venue", "block hash", "event kind", "wrong leaf", "repeated leaf"])("withholds a transfer record for %s evidence", async problem => {
    const { api, at, block, chain, events } = networkFixture();
    if (problem === "unfinalized") chain.getHeader = async () => ({ hash: asHex(headHash), number: "4789" });
    if (problem === "node network") api.genesisHash = asHex(headHash);
    if (problem === "historical venue") api.at = vi.fn(async () => ({ ...at, consts: { venueSettlement: { venueId: 5 } } }));
    if (problem === "block hash") block.header.hash = asHex(headHash);
    if (problem === "event kind") events[0].event.method = "Foreign";
    if (problem === "wrong leaf") events[1].event.data[1] = "3";
    if (problem === "repeated leaf") events.push(events[1]);
    openRecord(problem.endsWith("leaf") ? recordPath("withdrawal", "9007199254740993-2") : recordPath("deposit", "4790-0"));
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not check this transfer on the network.");
    expect(screen.queryByText(account)).toBeNull();
    expect(screen.queryByText(transaction)).toBeNull();
  });
});

it("retries a temporarily unavailable block and handles a deposit outside a transaction", async () => {
  const { chain, events } = networkFixture();
  chain.getBlock.mockRejectedValueOnce(Error("archived data unavailable"));
  Object.assign(events[0].phase, { isApplyExtrinsic: false, isInitialization: true });
  openRecord(recordPath("deposit", "4790-0"));
  const retry = await screen.findByRole("button", { name: "Check again" });
  fireEvent.click(retry);
  expect(await screen.findByText(blockHash)).toBeVisible();
  expect(screen.queryByText(transaction)).toBeNull();
  expect(screen.getByText("900719925474099300000001")).toBeVisible();
  expect(chain.getBlock).toHaveBeenCalledTimes(2);
});

it("shows a retry when the browser is offline and the record cannot be read", async () => {
  const { chain } = networkFixture();
  chain.getBlock.mockRejectedValueOnce(Error("offline"));
  onlineManager.setOnline(false);
  try {
    openRecord(recordPath("deposit", "4790-0"));
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not check this transfer");
    expect(screen.getByRole("button", { name: "Check again" })).toBeEnabled();
  } finally { onlineManager.setOnline(true); }
});

it.each(["/wallet/send", "/wallet/withdraw", "/withdraw"])("opens the canonical send form from %s and keeps the selected coin", async path => {
  function Address() {
    const location = useLocation();
    return <output>{location.pathname}{location.search}</output>;
  }
  render(<MemoryRouter initialEntries={[`${path}?asset=local%3A42`]}><App /><Address /></MemoryRouter>);
  expect(await screen.findByRole("heading", { name: "Transfer form" })).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("/wallet/send?asset=local%3A42");
});
