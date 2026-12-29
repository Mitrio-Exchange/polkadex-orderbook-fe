import FileSaver from "file-saver";
import { HISTORY } from "@/copy/history";
import { act, fireEvent, render, renderHook, screen, within, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, focusManager, onlineManager } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import healthFixture from "@/lib/indexer/fixtures/health.json";
import outcomeVector from "@/venue/fixtures/outcomes-vectors.json";
import { hexToU8a } from "@polkadot/util";
import { FollowedOrderPanel } from "./FollowedOrderPanel";
import { useStopWaitingTrade } from "@orderbook/core/hooks/useStopWaitingTrade";
import { WaitingTrades } from "./WaitingTrades";
import { WAITING_TRADES as T } from "@/copy/waitingTrades";
import { STOP_TRADE as C } from "@/copy/stopTrade";
import { WaitingTradesError, type WaitingTrades as Snapshot } from "@/lib/trade/waitingTrades";
import { VenueError, refusal } from "@/venue/errors";
import { STOP_TRADE_TIMEOUT_MS } from "@/lib/trade/stopTrade";
import { CANCEL_RECOVERY as R } from "@/copy/cancelRecovery";

vi.mock("file-saver", () => ({ default: { saveAs: vi.fn() } }));
const mock = vi.hoisted(() => ({
  read: vi.fn(), readAnchor: vi.fn(), connect: vi.fn(), gate: vi.fn(), cancel: vi.fn(), attempts: vi.fn(),
  trader: { mainAddress: "wallet-a", tradeAddress: "key-a", pair: () => undefined },
  issue: null as null | "connect" | "missingKey" | "chooseKey",
  pending: null as null | (() => Promise<void>), defer: false,
}));
const config = vi.hoisted(() => ({ gatewayUrl: "https://node-a.test", genesisHash: "0xchain", venueId: 0, pallet: "VenueSettlement" }));
const index = vi.hoisted(() => ({ state: "ready", url: "/waiting-history-index" }));
vi.mock("@/config/indexer", () => ({ indexerSetting: index }));
vi.mock("@/config/venue", () => ({ venueConfig: { ok: true, config } }));
vi.mock("@orderbook/core/hooks/venueQueries", () => ({ useTrader: () => mock.trader }));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({ venueService: () => ({ tradeSnapshotAnchor: mock.readAnchor, account: (owner: unknown) => ({
  waitingTrades: (...args: unknown[]) => mock.read(owner, ...args), cancel: (...args: unknown[]) => mock.cancel(owner, ...args),
  cancelAttempts: () => mock.attempts(),
  acknowledgeCancelAttempt: async () => { mock.attempts.mockReturnValue([]); },
}) }) }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({ onToogleConnectExtension: mock.connect }) }));
vi.mock("@/lib/account/useSigningGate", () => ({ useSigningGate: () => ({ issue: mock.issue, unlockFor: null, onDismiss: vi.fn(),
  run: async (fn: () => Promise<void>) => { mock.gate(); if (mock.defer) mock.pending = fn; else await fn(); },
}) }));
vi.mock("@/components/account/UnlockModal", () => ({ UnlockModal: () => null }));
let client: QueryClient;
const sample = (): Snapshot => ({ seq: 30, checkedAt: Date.now(), complete: true, rows: [
  { id: 14, side: "sell", price: "1.5", remaining: "0.003", held: "0.003" },
  { id: 13, side: "buy", price: "1.5", remaining: "0.002", held: "0.003" },
] });
const tree = (marketId = "native-local:7", disabled = false) => <QueryClientProvider client={client}><MemoryRouter>
  <WaitingTrades marketId={marketId} base="PDEX" quote="USDT" disabled={disabled} />
</MemoryRouter></QueryClientProvider>;
const mount = () => { const view = render(tree()); fireEvent.click(screen.getByRole("button", { name: T.show })); return view; };
beforeEach(() => {
  client = new QueryClient(); mock.read.mockReset(); mock.gate.mockReset(); mock.connect.mockReset(); mock.cancel.mockReset();
  mock.issue = null; mock.pending = null; mock.defer = false;
  mock.attempts.mockReset().mockReturnValue([]);
  config.gatewayUrl = "https://node-a.test";
  mock.trader = { mainAddress: "wallet-a", tradeAddress: "key-a", pair: () => undefined };
});
afterEach(() => { client.clear(); vi.useRealTimers(); focusManager.setFocused(undefined); onlineManager.setOnline(true); });

describe("waiting trades inside Simple", () => {
  it.each([false, true])("returns to the waiting trades toggle after closing the last saved stop, expanded=%s", async expanded => {
    mock.attempts.mockReturnValue([{ id: "last", orderId: 13, state: "stopped", acknowledged: false }]);
    mock.read.mockResolvedValue(sample());
    if (expanded) mount();
    else render(tree());
    const close = await screen.findByRole("button", { name: R.done });
    close.focus();
    fireEvent.click(close);
    await waitFor(() => expect(close).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: expanded ? T.hide : T.show })).toHaveFocus();
    expect(mock.cancel).not.toHaveBeenCalled();
  });

  it("checks one past waiting trade from Simple against its signed file without resolving a lost stop receipt", async () => {
    const owner = "0xbcacc7d73823487111245b7de2fec81641560e082173a99ac184d4c510e3b403";
    const beforeGenesis = config.genesisHash;
    config.genesisHash = healthFixture.data._metadata.genesisHash;
    mock.trader.mainAddress = owner;
    const row = { id: "26", snapshotId: "47", account: owner, market: "native_local:1", side: "buy", type: "limit",
      price: "260", lots: "4", filledLots: "0", tsMs: "1700000028000", outcome: "cancelled", reason: "Cancelled", revoked: false };
    const anchor = { snapshotId: "47", blockNumber: "300", finalizedHeight: "4800", finalizedHash: "0x" + "ab".repeat(32),
      status: "accepted", governance: false, outcomesRoot: outcomeVector.outcomes_root, archiveUrl: "https://archive.example" };
    mock.readAnchor.mockReset().mockResolvedValue(anchor);
    mock.read.mockResolvedValue({ ...sample(), rows: [] });
    mock.attempts.mockReturnValue([{ id: "lost", orderId: 26, createdAt: 1000, state: "pending", reply: null, acknowledged: false }]);
    const rows = vi.fn(() => ({ data: { ...healthFixture.data, venueOrders: { nodes: [row], pageInfo: { hasNextPage: false, endCursor: "one" } } } }));
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url) === anchor.archiveUrl + "/snapshots/47/outcomes.scale") return new Response(Uint8Array.from(hexToU8a(outcomeVector.outcomes_scale)));
      const req = JSON.parse(String(init?.body));
      return new Response(JSON.stringify(req.query.includes("venueOrders") ? rows() : healthFixture));
    }));
    try {
      render(tree("native-local:1")); fireEvent.click(screen.getByRole("button", { name: T.show }));
      await screen.findByText(T.empty);
      expect(rows).not.toHaveBeenCalled();
      fireEvent.change(screen.getByLabelText("Order ID"), { target: { value: "26" } });
      fireEvent.click(screen.getByRole("button", { name: "Check past order" }));
      const result = await screen.findByRole("group", { name: "Past order 26" });
      expect(await within(result).findByText("This order matches the file.")).toBeVisible();
      expect(within(result).getAllByText("Cancelled").length).toBeGreaterThan(0);
      expect(within(result).getByText(anchor.finalizedHash)).toBeVisible();
      expect(screen.getByText(R.pending)).toBeVisible();
      expect(mock.gate).not.toHaveBeenCalled();
      expect(mock.cancel).not.toHaveBeenCalled();
    } finally { config.genesisHash = beforeGenesis; vi.unstubAllGlobals(); }
  });

  it("checks the public order index without a trading key or a private waiting-list read", async () => {
    const old = config.genesisHash;
    mock.trader.mainAddress = "0x" + "ab".repeat(32);
    config.genesisHash = healthFixture.data._metadata.genesisHash;
    mock.issue = "missingKey";
    const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
      const order = JSON.parse(String(init?.body)).query.includes("venueOrders");
      return new Response(JSON.stringify({ data: { ...healthFixture.data,
        ...(order && { venueOrders: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } } }) } }));
    });
    vi.stubGlobal("fetch", fetch);
    try {
      mount();
      expect(screen.getByText(T.keyHelp)).toBeVisible();
      fireEvent.change(screen.getByLabelText("Order ID"), { target: { value: "26" } });
      fireEvent.click(screen.getByRole("button", { name: "Check past order" }));
      await screen.findByText("The index has no match for this order. Check the order ID and pair, then try again.");
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(mock.read).not.toHaveBeenCalled();
      expect(mock.gate).not.toHaveBeenCalled();
    } finally { config.genesisHash = old; vi.unstubAllGlobals(); }
  });

  it("points a funding wallet without an index or trading key to wallet order files", () => {
    index.state = "none"; mock.issue = "missingKey";
    try {
      mount();
      expect(screen.getByText("No order index is set up. You can check a file in Order History.")).toBeVisible();
      expect(screen.getByRole("link", { name: `View ${HISTORY.orderList}` })).toHaveAttribute("href", "/wallet/activity?tab=orders");
      expect(screen.queryByRole("button", { name: "Check past order" })).toBeNull();
      expect(mock.read).not.toHaveBeenCalled();
    } finally { index.state = "ready"; }
  });

  it("follows a waiting order across reload and rechecks its signed outcome after the open row disappears", async () => {
    const beforeGenesis = config.genesisHash;
    const owner = "0x507f203af3d289ede60f603843b3fb0dd86468f96c8f719a268aa79818f4d23d";
    config.genesisHash = healthFixture.data._metadata.genesisHash; mock.trader.mainAddress = owner;
    const row = { ...sample().rows[0], id: 23 };
    mock.read.mockResolvedValue({ ...sample(), rows: [row] });
    const indexed = { id: "23", account: owner, market: "native_local:1", snapshotId: "47", side: "sell", type: "limit",
      price: "300", lots: "4", filledLots: "0", tsMs: "1700000025000", outcome: "closed", reason: "Expired", revoked: false };
    const anchor = { snapshotId: "47", blockNumber: "300", finalizedHeight: "500", finalizedHash: "0x" + "ab".repeat(32),
      status: "accepted", governance: false, outcomesRoot: outcomeVector.outcomes_root, archiveUrl: "https://archive.example" };
    mock.readAnchor.mockReset().mockResolvedValue(anchor);
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url) === anchor.archiveUrl + "/snapshots/47/outcomes.scale") return new Response(Uint8Array.from(hexToU8a(outcomeVector.outcomes_scale)));
      const order = JSON.parse(String(init?.body)).query.includes("venueOrders");
      return new Response(JSON.stringify({ data: { ...healthFixture.data,
        ...(order && { venueOrders: { nodes: [indexed], pageInfo: { hasNextPage: false, endCursor: "end" } } }) } }));
    });
    vi.stubGlobal("fetch", fetch);
    sessionStorage.clear();
    try {
      const first = render(tree("native-local:1"));
      fireEvent.click(screen.getByRole("button", { name: T.show }));
      const trade = within(await screen.findByRole("group", { name: "Trade 23" }));
      fireEvent.click(trade.getByRole("button", { name: "Follow order" }));
      expect(screen.getByLabelText("Order ID")).toHaveValue("23");
      expect(fetch).not.toHaveBeenCalled();
      first.unmount(); client.clear(); client = new QueryClient();
      mock.read.mockResolvedValue({ ...sample(), rows: [] });
      const second = render(tree("native-local:1")); fireEvent.click(screen.getByRole("button", { name: T.show }));
      await screen.findByText(T.empty);
      expect(screen.getByLabelText("Order ID")).toHaveValue("23");
      expect(screen.queryByText("Recorded outcome")).toBeNull();
      expect(fetch).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Check past order" }));
      expect(await screen.findByText("This order matches the file.")).toBeVisible();
      expect(screen.getByText("Expired")).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: "Forget order" }));
      second.unmount(); client.clear(); client = new QueryClient();
      render(tree("native-local:1")); fireEvent.click(screen.getByRole("button", { name: T.show }));
      expect(screen.getByLabelText("Order ID")).toHaveValue("");
      expect(screen.queryByText("Recorded outcome")).toBeNull();
      expect(mock.cancel).not.toHaveBeenCalled();
      expect(mock.gate).not.toHaveBeenCalled();
    } finally { sessionStorage.clear(); config.genesisHash = beforeGenesis; vi.unstubAllGlobals(); }
  });

  describe("the followed order in this tab", () => {
    const owner = "0x" + "ab".repeat(32);
    const genesis = healthFixture.data._metadata.genesisHash;
    const follow = async (id: number) => fireEvent.click(within(await screen.findByRole("group", { name: "Trade " + id }))
      .getByRole("button", { name: "Follow order" }));
    beforeEach(() => {
      sessionStorage.clear(); mock.trader.mainAddress = owner; config.genesisHash = genesis;
      mock.read.mockResolvedValue(sample());
    });
    afterEach(() => {
      vi.restoreAllMocks(); sessionStorage.clear(); config.genesisHash = "0xchain"; config.venueId = 0; config.pallet = "VenueSettlement";
    });

    describe("a portable order reference", () => {
      const record = { format: "orderbook-followed-order-v1", genesisHash: genesis, pallet: "VenueSettlement",
        venueId: 0, account: owner, market: "native_local:7", orderId: "14" };
      const open = () => fireEvent.click(screen.getByText("Order reference file"));
      const choose = (text: () => Promise<string>, size = 300) =>
        fireEvent.change(screen.getByLabelText("Choose order file"), { target: { files: [{ size, text }] } });
      const read = (blob: Blob) => new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsText(blob);
      });
      beforeEach(() => { vi.mocked(FileSaver.saveAs).mockReset(); });
      afterEach(() => { vi.unstubAllGlobals(); });

      it("describes the effect and the exact order being replaced before following", async () => {
        mount(); await follow(13); open();
        choose(async () => JSON.stringify(record));
        const apply = await screen.findByRole("button", { name: "Follow order 14" });
        expect(apply).toHaveAccessibleDescription(/sends no trade and stops no order.*stop following order 13/i);
        expect(screen.getByText("Followed order 13")).toBeVisible();
        expect(mock.cancel).not.toHaveBeenCalled();
      });

      it("explains following a first order without a replacement warning", async () => {
        mount(); open();
        choose(async () => JSON.stringify(record));
        const apply = await screen.findByRole("button", { name: "Follow order 14" });
        expect(apply).toHaveAccessibleDescription(/sends no trade and stops no order/i);
        expect(apply).not.toHaveAccessibleDescription(/stop following/i);
      });

      it("connects the privacy notice and any save failure only to the download", async () => {
        mount(); await follow(13); open();
        const save = screen.getByRole("button", { name: "Save order reference" });
        expect(save).toHaveAccessibleDescription(/wallet address and order ID/i);
        vi.mocked(FileSaver.saveAs).mockImplementationOnce(() => { throw Error("private"); });
        fireEvent.click(save);
        expect(save).toHaveAccessibleDescription(/wallet address and order ID.*keep a copy of the order ID/i);
        expect(screen.getByLabelText("Choose order file")).not.toHaveAccessibleDescription(/keep a copy/i);
        fireEvent.click(save);
        expect(save).not.toHaveAccessibleDescription(/keep a copy/i);
      });

      it("connects a rejected order file to the picker until a valid selection", async () => {
        mount(); await follow(13); open();
        const picker = screen.getByLabelText("Choose order file");
        choose(async () => "{");
        const error = await screen.findByRole("alert");
        expect(picker).toHaveAccessibleDescription(error.textContent!);
        expect(screen.getByRole("button", { name: "Save order reference" })).not.toHaveAccessibleDescription(/check the wallet/i);
        choose(async () => JSON.stringify(record));
        await screen.findByRole("button", { name: "Follow order 14" });
        expect(picker).not.toHaveAttribute("aria-describedby");
      });

      it("keeps independent save and picker recovery instructions until their own retry", async () => {
        mount(); await follow(13); open();
        const save = screen.getByRole("button", { name: "Save order reference" });
        const picker = screen.getByLabelText("Choose order file");
        vi.mocked(FileSaver.saveAs).mockImplementationOnce(() => { throw Error("disk"); });
        fireEvent.click(save);
        choose(async () => "{");
        await screen.findByText(/check the wallet, network and pair/i);
        expect(save).toHaveAccessibleDescription(/keep a copy of the order ID/i);
        expect(picker).toHaveAccessibleDescription(/check the wallet, network and pair/i);
        fireEvent.click(save);
        expect(save).not.toHaveAccessibleDescription(/keep a copy/i);
        expect(picker).toHaveAccessibleDescription(/check the wallet, network and pair/i);
      });

      it("carries only the scoped ID to a fresh tab and checks there without replaying a lost stop", async () => {
        const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
          const order = JSON.parse(String(init?.body)).query.includes("venueOrders");
          return new Response(JSON.stringify({ data: { ...healthFixture.data,
            ...(order && { venueOrders: { nodes: [], pageInfo: { endCursor: null, hasNextPage: false } } }) } }));
        });
        vi.stubGlobal("fetch", fetch);
        const source = mount();
        await follow(14);
        open();
        expect(screen.getByText(/file shows your wallet address/i)).toBeVisible();
        fireEvent.click(screen.getByRole("button", { name: "Save order reference" }));
        const [file, name] = vi.mocked(FileSaver.saveAs).mock.calls[0];
        expect(name).toBe("orderbook-order.json");
        const text = await read(file as Blob);
        expect(JSON.parse(text)).toStrictEqual(record);
        source.unmount(); sessionStorage.clear(); client.clear(); client = new QueryClient();

        mock.attempts.mockReturnValue([{ id: "lost", orderId: 14, createdAt: 1000, state: "pending", reply: null, acknowledged: false }]);
        mock.read.mockResolvedValue({ ...sample(), rows: [] });
        mount(); open();
        choose(async () => text);
        const apply = await screen.findByRole("button", { name: "Follow order 14" });
        expect(screen.getByLabelText("Order ID")).toHaveValue("");
        expect(sessionStorage.length).toBe(0);
        expect(fetch).not.toHaveBeenCalled();
        fireEvent.click(apply);
        expect(screen.getByLabelText("Order ID")).toHaveValue("14");
        expect(screen.getByText("Followed order 14")).toBeVisible();
        expect(screen.queryByText("Recorded outcome")).toBeNull();
        expect(fetch).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: "Check past order" }));
        expect(await screen.findByText(T.pastMissing)).toBeVisible();
        expect(screen.getByText(R.pending)).toBeVisible();
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(mock.cancel).not.toHaveBeenCalled();
        expect(mock.gate).not.toHaveBeenCalled();
      });

      it("requires a choice before replacing a follow and preserves all digits without a trading key", async () => {
        const view = mount(); await follow(13);
        mock.issue = "missingKey"; view.rerender(tree());
        open();
        const orderId = "18446744073709551615";
        choose(async () => JSON.stringify({ ...record, orderId }));
        const apply = await screen.findByRole("button", { name: "Follow order " + orderId });
        expect(screen.getByText("You will stop following order 13 in this tab.")).toBeVisible();
        expect(sessionStorage.getItem(sessionStorage.key(0)!)).toBe("13");
        expect(screen.getByLabelText("Order ID")).toHaveValue("13");
        fireEvent.click(apply);
        expect(sessionStorage.getItem(sessionStorage.key(0)!)).toBe(orderId);
        expect(screen.getByLabelText("Order ID")).toHaveValue(orderId);
        expect(apply).not.toBeInTheDocument();
        expect(mock.gate).not.toHaveBeenCalled();
      });

      it.each([
        ["wallet", { account: "0x" + "12".repeat(32) }], ["network", { genesisHash: "0x" + "cd".repeat(32) }],
        ["pallet", { pallet: "OtherVenue" }], ["venue", { venueId: 3 }], ["pair", { market: "native_local:8" }],
        ["format", { format: "orderbook-followed-order-v2" }], ["outcome", { outcome: "Expired" }],
        ["signed request", { signature: "private" }], ["numeric ID", { orderId: 14 }], ["zero", { orderId: "0" }],
        ["padded ID", { orderId: "014" }], ["overflow", { orderId: "18446744073709551616" }],
      ] as const)("rejects a mismatched or unsafe %s without changing the selected order", async (_field, patch) => {
        mount(); await follow(13); open();
        choose(async () => JSON.stringify({ ...record, ...patch }));
        expect(await screen.findByRole("alert")).toHaveTextContent(/file/i);
        expect(screen.queryByRole("button", { name: /^Follow order [0-9]/ })).toBeNull();
        expect(screen.getByLabelText("Order ID")).toHaveValue("13");
        expect(sessionStorage.getItem(sessionStorage.key(0)!)).toBe("13");
        expect(mock.gate).not.toHaveBeenCalled();
        expect(mock.cancel).not.toHaveBeenCalled();
      });

      it("keeps an imported number without an index and explains when a download fails", async () => {
        index.state = "none";
        try {
          render(<MemoryRouter><FollowedOrderPanel visible market={record.market} onForget={vi.fn()}>
            {() => null}
          </FollowedOrderPanel></MemoryRouter>);
          open();
          expect(screen.queryByRole("button", { name: "Save order reference" })).toBeNull();
          choose(async () => JSON.stringify(record));
          fireEvent.click(await screen.findByRole("button", { name: "Follow order 14" }));
          expect(screen.getByText("Order reference file")).toHaveFocus();
          expect(screen.getByText("Followed order 14")).toBeVisible();
          expect.soft(screen.getByText(T.reference.title)).toHaveClass("text-text", "underline");
          expect.soft(screen.getByRole("link", { name: T.history })).toHaveClass("text-text", "underline");
          expect(screen.getByRole("link", { name: T.history })).toHaveAttribute("href", "/wallet/activity?tab=orders");
          vi.mocked(FileSaver.saveAs).mockImplementationOnce(() => { throw Error("disk"); });
          fireEvent.click(screen.getByRole("button", { name: "Save order reference" }));
          expect(screen.getByRole("alert")).toHaveTextContent(/could not save.*file/i);
          expect(sessionStorage.getItem(sessionStorage.key(0)!)).toBe("14");
        } finally { index.state = "ready"; }
      });

      it("clears the preview when another live row is followed and discards a late file after a wallet switch", async () => {
        const view = mount(); open();
        choose(async () => JSON.stringify(record));
        const apply = await screen.findByRole("button", { name: "Follow order 14" });
        await follow(13);
        expect(apply).not.toBeInTheDocument();
        let finish!: (text: string) => void;
        choose(() => new Promise(resolve => { finish = resolve; }));
        mock.trader.mainAddress = "0x" + "cd".repeat(32);
        view.rerender(tree());
        open();
        await act(async () => finish(JSON.stringify(record)));
        expect(screen.queryByRole("button", { name: "Follow order 14" })).toBeNull();
        expect(screen.getByLabelText("Order ID")).toHaveValue("");
        expect(sessionStorage.length).toBe(1);
      });

      it("drops an unconfirmed order when the file section closes, including a read still in progress", async () => {
        mount(); open();
        choose(async () => JSON.stringify(record));
        const apply = await screen.findByRole("button", { name: "Follow order 14" });
        open();
        await waitFor(() => expect(apply).not.toBeInTheDocument());
        open();
        let finish!: (text: string) => void;
        choose(() => new Promise(resolve => { finish = resolve; }));
        const loading = await screen.findByText("Reading your file...");
        open();
        await waitFor(() => expect(loading).not.toBeInTheDocument());
        await act(async () => finish(JSON.stringify(record)));
        open();
        expect(screen.queryByRole("button", { name: "Follow order 14" })).toBeNull();
        expect(sessionStorage.length).toBe(0);
      });

      it("reads a pre-update tab key and leaves a manual lookup intact until the user confirms", async () => {
        const key = "orderbook.followed-order.v1:" + JSON.stringify([genesis, "VenueSettlement", 0, owner, record.market]);
        sessionStorage.setItem(key, "13");
        mount(); open();
        expect(screen.getByText("Followed order 13")).toBeVisible();
        fireEvent.change(screen.getByLabelText("Order ID"), { target: { value: "7" } });
        choose(async () => JSON.stringify(record));
        const apply = await screen.findByRole("button", { name: "Follow order 14" });
        expect(screen.getByLabelText("Order ID")).toHaveValue("7");
        expect(screen.getByText("This changes only the ID you follow. It sends no trade and stops no order.")).toBeVisible();
        fireEvent.click(apply);
        expect(screen.getByLabelText("Order ID")).toHaveValue("14");
        expect(sessionStorage.getItem(key)).toBe("14");
        expect(mock.cancel).not.toHaveBeenCalled();
      });

      it("clears a preview on malformed input and lets the same file be picked again", async () => {
        mount(); open();
        const input = screen.getByLabelText("Choose order file") as HTMLInputElement;
        Object.defineProperty(input, "value", { writable: true, value: "order.json" });
        choose(async () => JSON.stringify(record));
        const apply = await screen.findByRole("button", { name: "Follow order 14" });
        expect(input.value).toBe("");
        choose(async () => "{");
        expect(apply).not.toBeInTheDocument();
        expect(await screen.findByRole("alert")).toHaveTextContent(/file/i);
        choose(async () => JSON.stringify(record));
        expect(await screen.findByRole("button", { name: "Follow order 14" })).toBeVisible();
        expect(screen.queryByRole("alert")).toBeNull();
      });

      it("drops an old read after another choice and never offers a stale ID for an unreadable file", async () => {
        mount(); open();
        let complete!: (text: string) => void;
        choose(() => new Promise(resolve => { complete = resolve; }));
        choose(async () => JSON.stringify(record));
        const apply = await screen.findByRole("button", { name: "Follow order 14" });
        await act(async () => complete(JSON.stringify({ ...record, orderId: "13" })));
        expect(apply).toHaveAccessibleName("Follow order 14");
        const large = vi.fn();
        choose(large, 1_000_000);
        expect(large).not.toHaveBeenCalled();
        expect(apply).not.toBeInTheDocument();
        expect(await screen.findByRole("alert")).toHaveTextContent(/file/i);
        choose(async () => { throw Error("disk"); });
        expect(await screen.findByRole("alert")).toHaveTextContent(/file/i);
        expect(screen.queryByRole("button", { name: /^Follow order [0-9]/ })).toBeNull();
        expect(sessionStorage.length).toBe(0);
      });
    });

    it("saves only the selected ID in tab storage and can use it again after an unrelated manual lookup", async () => {
      const view = mount(); await follow(14); await follow(13);
      expect(sessionStorage.length).toBe(1);
      expect(sessionStorage.getItem(sessionStorage.key(0)!)).toBe("13");
      expect(screen.getByText("Follow one order per pair in this tab.")).toBeVisible();
      fireEvent.change(screen.getByLabelText("Order ID"), { target: { value: "7" } });
      expect(sessionStorage.getItem(sessionStorage.key(0)!)).toBe("13");
      fireEvent.click(screen.getByRole("button", { name: "Use order 13" }));
      expect(screen.getByLabelText("Order ID")).toHaveValue("13");
      view.unmount();
    });

    it.each(["wallet", "market", "chain", "venue", "pallet"])("isolates a followed order when the %s changes", async scope => {
      const view = mount(); await follow(14);
      const swap = (away: boolean) => {
        if (scope === "wallet") mock.trader.mainAddress = away ? "0x" + "cd".repeat(32) : owner;
        if (scope === "chain") config.genesisHash = away ? "0x" + "12".repeat(32) : genesis;
        if (scope === "venue") config.venueId = away ? 2 : 0;
        if (scope === "pallet") config.pallet = away ? "OtherVenue" : "VenueSettlement";
        view.rerender(tree(scope === "market" && away ? "native-local:9" : "native-local:7"));
      };
      swap(true); expect(screen.getByLabelText("Order ID")).toHaveValue("");
      expect(screen.queryByRole("button", { name: "Forget order" })).toBeNull();
      swap(false); expect(screen.getByLabelText("Order ID")).toHaveValue("14");
    });

    it("preserves the followed ID and public file route when no index or device key is available", async () => {
      const view = mount(); await follow(14);
      index.state = "none"; mock.issue = "missingKey";
      try {
        view.rerender(tree());
        expect(screen.getByText("Followed order 14")).toBeVisible();
        expect(screen.getByRole("link", { name: T.history })).toHaveAttribute("href", "/wallet/activity?tab=orders");
        fireEvent.click(screen.getByRole("button", { name: "Forget order" }));
        expect(screen.queryByText("Followed order 14")).toBeNull();
        expect(sessionStorage.length).toBe(0);
      } finally { index.state = "ready"; }
    });

    it("rejects a damaged saved ID on reload and leaves manual checking available", async () => {
      const view = mount(); await follow(14); view.unmount();
      sessionStorage.setItem(sessionStorage.key(0)!, "014");
      mount();
      expect(screen.getByLabelText("Order ID")).toHaveValue("");
      expect(screen.getByText(/could not read the saved order ID/i)).toHaveTextContent(/enter.*order ID.*check past order/i);
      fireEvent.change(screen.getByLabelText("Order ID"), { target: { value: "14" } });
      expect(screen.getByRole("button", { name: "Check past order" })).toBeEnabled();
    });

    it("points to the available file route when storage and manual lookup are unavailable", () => {
      const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw Error("private storage error"); });
      index.state = "none";
      try {
        mount();
        const notice = screen.getByText(/could not read the saved order ID/i);
        expect(notice).toHaveTextContent(/file/i);
        expect(notice).toHaveTextContent(T.history);
        expect(notice).not.toHaveTextContent(/private storage error|check past order|enter.*order ID/i);
        expect(screen.queryByLabelText("Order ID")).toBeNull();
        expect(screen.getByRole("link", { name: T.history })).toHaveAttribute("href", "/wallet/activity?tab=orders");
        expect(mock.cancel).not.toHaveBeenCalled();
      } finally {
        read.mockRestore();
        index.state = "ready";
      }
    });

    it("can forget damaged storage without clearing another manual order ID", async () => {
      const view = mount(); await follow(14); view.unmount();
      sessionStorage.setItem(sessionStorage.key(0)!, "bad");
      mount(); fireEvent.change(screen.getByLabelText("Order ID"), { target: { value: "13" } });
      fireEvent.click(screen.getByRole("button", { name: "Forget order" }));
      expect(sessionStorage.length).toBe(0);
      expect(screen.getByLabelText("Order ID")).toHaveValue("13");
      expect(screen.queryByText(/could not read the saved order ID/i)).toBeNull();
    });

    it("forgetting a followed order preserves another manual result and the separate stop journal", async () => {
      mock.attempts.mockReturnValue([{ id: "lost", orderId: 77, createdAt: 1000, state: "pending", reply: null, acknowledged: false }]);
      const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
        const order = JSON.parse(String(init?.body)).query.includes("venueOrders");
        return new Response(JSON.stringify({ data: { ...healthFixture.data,
          ...(order && { venueOrders: { nodes: [], pageInfo: { endCursor: null, hasNextPage: false } } }) } }));
      });
      vi.stubGlobal("fetch", fetch);
      try {
        mount(); await follow(14);
        fireEvent.change(screen.getByLabelText("Order ID"), { target: { value: "13" } });
        fireEvent.click(screen.getByRole("button", { name: "Check past order" }));
        await screen.findByText(T.pastMissing);
        fireEvent.click(screen.getByRole("button", { name: "Forget order" }));
        expect(screen.getByLabelText("Order ID")).toHaveValue("13");
        expect(screen.getByText(T.pastMissing)).toBeVisible();
        expect(screen.getByText(R.pending)).toBeVisible();
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(mock.cancel).not.toHaveBeenCalled();
      } finally { vi.unstubAllGlobals(); }
    });

    it("returns keyboard focus to waiting trades after forgetting an order", async () => {
      mount(); await follow(14);
      const remove = screen.getByRole("button", { name: T.forget });
      remove.focus();
      fireEvent.click(remove);
      expect(screen.getByRole("button", { name: T.hide })).toHaveFocus();
    });

    it("keeps an order usable when saving fails and retries a failed removal", async () => {
      mount(); await follow(14);
      const save = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
      await follow(13);
      expect(screen.getByLabelText("Order ID")).toHaveValue("13");
      expect(screen.getByText("This ID could not be saved. Keep a copy before you reload.")).toBeVisible();
      save.mockRestore();
      await follow(13);
      const forget = vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => { throw new Error("blocked"); });
      const retry = screen.getByRole("button", { name: T.forget });
      retry.focus();
      fireEvent.click(retry);
      expect(retry).toHaveFocus();
      expect(screen.getByText("Could not forget this order. Try again.")).toBeVisible();
      expect(screen.getByLabelText("Order ID")).toHaveValue("13");
      forget.mockRestore();
      fireEvent.click(screen.getByRole("button", { name: "Forget order" }));
      expect(screen.getByLabelText("Order ID")).toHaveValue("");
      expect(sessionStorage.length).toBe(0);
    });
  });

  it("shows saved requests before opening the list and blocks repeating an unknown stop", async () => {
    mock.attempts.mockReturnValue([{ id: "attempt", orderId: 13, createdAt: 1000, state: "pending", reply: null, acknowledged: false }]);
    mock.read.mockResolvedValue(sample()); render(tree());
    expect(await screen.findByText(R.pending)).toBeVisible(); expect(mock.read).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: T.show }));
    const stop = await screen.findAllByRole("button", { name: C.stop });
    expect(stop[0]).toBeEnabled(); expect(stop[1]).toBeDisabled();
  });
  it("retains the receipt sequence floor after closing and reopening the panel", async () => {
    mock.attempts.mockReturnValue([{ id: "attempt", orderId: 13, createdAt: 1000, state: "stopped", acknowledged: true,
      reply: { seq: 32, logged: true, rejected: null, outcome: [{ closed: 13, reason: "Cancelled" }] } }]);
    mock.read.mockResolvedValue(sample()); mount();
    expect(await screen.findByText(T.stale)).toBeVisible();
    expect(screen.queryByRole("button", { name: C.stop })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: T.hide })); fireEvent.click(screen.getByRole("button", { name: T.show }));
    expect(await screen.findByText(T.stale)).toBeVisible();
  });
  const reviewStop = async () => {
    const row = await screen.findByRole("group", { name: T.trade("13") });
    fireEvent.click(within(row).getByRole("button", { name: C.stop }));
    return within(screen.getByRole("dialog", { name: C.title }));
  };
  it("returns from a stop review without signing and keeps the list available", async () => {
    mock.read.mockResolvedValue(sample()); mount(); const review = await reviewStop();
    expect(screen.getByRole("button", { name: T.hide })).toBeDisabled();
    fireEvent.click(review.getByRole("button", { name: C.back }));
    expect(screen.queryByRole("dialog", { name: C.title })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: T.hide })).toBeEnabled();
    expect(mock.gate).not.toHaveBeenCalled(); expect(mock.cancel).not.toHaveBeenCalled();
  });
  it.each([
    [false, "unsent", C.savedReadFailed],
    [true, "unknown", C.savedUnknown],
  ] as const)("keeps one stop attempt when journal reads fail with dispatch %s", async (sent, result, storageMessage) => {
    mock.cancel.mockImplementation(async (_owner, _id, control) => {
      if (sent) control.beforeSend();
      throw new VenueError({ kind: "config", reason: "cancel_storage", message: "private" });
    });
    const hook = renderHook(() => useStopWaitingTrade(13, () => true));
    await act(async () => { await hook.result.current.send(); await hook.result.current.send(); });
    expect(hook.result.current.stage).toEqual({ at: "result", result, storageMessage });
    expect(mock.cancel).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["invalid", false, R.storage, /did not send.*storage/i],
    ["invalid", false, R.full, /full.*close known results/i],
    ["config", false, R.readFailed, /did not send.*read saved requests again/i],
    ["config", true, R.readFailed, /could not tell.*saved stop requests/i],
    ["config", true, R.changed, /could not tell.*saved stop requests/i],
    ["network", true, R.storageAfterSend, /could not tell.*saved stop requests/i],
  ] as const)("explains %s stop storage errors with dispatch %s (%s)", async (kind, sent, message, guidance) => {
    mock.read.mockResolvedValue(sample());
    mock.cancel.mockImplementation(async (_owner, _id, control) => {
      control.beforeSign();
      if (sent) control.beforeSend();
      throw new VenueError({ kind, reason: message === R.changed ? "cancel_changed" : "cancel_storage", message });
    });
    mount(); const review = await reviewStop();
    fireEvent.click(review.getByRole("button", { name: C.confirm }));
    const status = await review.findByText(guidance);
    if (sent) expect(status).not.toHaveTextContent(/did not send/i);
    if (kind === "config" && !sent) expect(status).toHaveTextContent(/reload.*read saved requests again/i);
    expect(review.queryByText(C.source)).toBeNull();
    expect(review.queryByRole("button", { name: C.confirm })).toBeNull();
    expect(mock.cancel).toHaveBeenCalledTimes(1);
  });

  it("describes the exact trade and risk before a keyboard user confirms a stop", async () => {
    mock.read.mockResolvedValue(sample()); mount(); const review = await reviewStop();
    const confirm = review.getByRole("button", { name: C.confirm });
    confirm.focus();
    expect(confirm).toHaveAccessibleDescription(
      /Buy PDEX.*Trade 13.*Still waiting.*0\.002 PDEX.*Price per coin.*1\.5 USDT.*Funds held.*0\.003 USDT.*Coins already bought.*Some may trade/i,
    );
    expect(mock.gate).not.toHaveBeenCalled();
  });
  it("uses the large touch target for each stop action", async () => {
    mock.read.mockResolvedValue(sample()); mount();
    for (const stop of await screen.findAllByRole("button", { name: C.stop })) {
      expect(stop).toHaveClass("waiting-trade-action");
    }
    const review = await reviewStop();
    for (const action of review.getAllByRole("button")) expect(action).toHaveClass("waiting-trade-action");
  });
  it("describes why a missing trade may have left and how to check", async () => {
    mock.read.mockResolvedValue(sample());
    mock.cancel.mockImplementation(async (_owner, _id, control) => {
      control.beforeSign(); control.beforeSend(); throw new VenueError({ kind: "no_such_order", message: "missing" });
    });
    mount(); const review = await reviewStop();
    fireEvent.click(review.getByRole("button", { name: C.confirm }));
    const done = await review.findByRole("button", { name: C.done });
    expect(done).toHaveAccessibleDescription(/Trade 13.*could not find.*may have traded.*Check your trades.*report from the exchange/i);
    expect(done).toHaveClass("waiting-trade-action");
  });
  it.each([
    ["shows how much had traded before the stop", { original: "0.003", filled: "0.001" }],
    ["does not invent an amount that was not read", null],
  ])("%s", async (_name, progress) => {
    const snapshot = sample();
    mock.read.mockResolvedValue({ ...snapshot, rows: snapshot.rows.map(row => ({ ...row, progress })) });
    mock.cancel.mockImplementation(async (_owner, id, control) => {
      control.beforeSign(); control.beforeSend();
      return { seq: 40, logged: true, rejected: null, outcome: [{ closed: Number(id), reason: "Cancelled" }] };
    });
    mount(); const review = await reviewStop();
    fireEvent.click(review.getByRole("button", { name: C.confirm }));
    await review.findByText(C.stopped);
    if (progress) expect(review.getByText(C.tradedBefore("0.001 PDEX", "0.003 PDEX"))).toBeVisible();
    else expect(review.queryByText(/last check before the stop/i)).not.toBeInTheDocument();
  });
  it("keeps the stop review scrollable for enlarged text", async () => {
    mock.read.mockResolvedValue(sample()); mount(); await reviewStop();
    expect(screen.getByRole("dialog", { name: C.title })).toHaveClass("max-h-[100dvh]", "overflow-y-auto");
  });
  it("associates the uncertain outcome with the return button after keyboard confirmation", async () => {
    mock.read.mockResolvedValue(sample());
    mock.cancel.mockImplementation(async (_owner, _id, control) => {
      control.beforeSign(); control.beforeSend(); throw new VenueError({ kind: "network", message: "offline" });
    });
    mount(); const review = await reviewStop();
    const confirm = review.getByRole("button", { name: C.confirm });
    confirm.focus(); fireEvent.click(confirm, { detail: 0 });
    const done = await review.findByRole("button", { name: C.done });
    expect(done).toHaveAccessibleDescription(/Trade 13.*We could not tell if the trade stopped.*Check your trades before trying again/i);
    expect(mock.cancel).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["cancel_coordination", "private", /browser.*across tabs/i],
    ["cancel_pending", R.otherTab, /another tab.*wait/i],
    ["cancel_pending", "private", /saved stop requests.*before/i],
    ["cancel_stopped", "private", /saved stop receipt.*check/i],
    ["cancel_changed", "private", /changed.*read/i],
  ] as const)("explains a local %s block (%s) before sending", async (reason, message, remedy) => {
    mock.read.mockResolvedValue(sample());
    mock.cancel.mockRejectedValue(new VenueError({ kind: "invalid", reason, message }));
    mount(); const review = await reviewStop();
    fireEvent.click(review.getByRole("button", { name: C.confirm }));
    const done = await review.findByRole("button", { name: C.done });
    expect(done).toHaveAccessibleDescription(remedy);
    expect(done).not.toHaveAccessibleDescription(/private|report from the exchange/i);
    expect(review.queryByRole("button", { name: C.confirm })).toBeNull();
  });
  it("describes a contradictory stop response as unknown after confirmation", async () => {
    mock.read.mockResolvedValue(sample());
    mock.cancel.mockImplementation(async (_owner, _id, control) => {
      control.beforeSend();
      throw refusal(409, { reason: "bad_nonce", error: "the withdrawal is refused" }, "DELETE /v1/orders/13");
    });
    mount();
    const review = await reviewStop();
    fireEvent.click(review.getByRole("button", { name: C.confirm }));
    const done = await review.findByRole("button", { name: C.done });
    expect(done).toHaveAccessibleDescription(/could not tell if the trade stopped/i);
    expect(mock.cancel).toHaveBeenCalledTimes(1);
  });
  it.each([false, true])("only identifies a stop refusal after dispatch %s", async sent => {
    mock.cancel.mockImplementation(async (_owner, _id, control) => {
      if (sent) control.beforeSend();
      throw new VenueError({ kind: "rate_limited", status: 429, message: "private" });
    });
    const hook = renderHook(() => useStopWaitingTrade(13, () => true));
    await act(async () => { await hook.result.current.send(); await hook.result.current.send(); });
    expect(hook.result.current.stage).toEqual(sent
      ? { at: "result", result: "refused", refusalMessage: expect.stringMatching(/wait.*check/i) }
      : { at: "result", result: "unsent" });
    expect(mock.cancel).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["scope_expired", /time limit has ended/i, /check its access/i],
    ["wrong_account", /wrong wallet/i, /check your chosen wallet/i],
    ["awaiting_recovery", /paused|recover/i, /check.*when|when.*check/i],
    ["rate_limited", /busy|too many|asked us to wait/i, /wait.*check|check.*later/i],
    ["venue_stopped", /exchange.*stopped|trading.*paused/i, /check.*when|when.*check/i],
  ] as const)("gives a specific next step after a %s refusal", async (kind, reason, remedy) => {
    mock.read.mockResolvedValue(sample());
    mock.cancel.mockImplementation(async (_owner, _id, control) => {
      control.beforeSign(); control.beforeSend(); throw new VenueError({ kind, message: "raw backend words" });
    });
    mount(); const review = await reviewStop();
    fireEvent.click(review.getByRole("button", { name: C.confirm }));
    await review.findByRole("button", { name: C.done });
    const status = review.getByRole("status");
    expect(status).toHaveTextContent(reason);
    expect(status).toHaveTextContent(remedy);
    expect(status).not.toHaveTextContent(/check this device|raw backend words/i);
    expect(review.getByText(C.source)).toBeVisible();
    expect(mock.cancel).toHaveBeenCalledTimes(1);
    expect(review.queryByRole("button", { name: C.confirm })).toBeNull();
  });
  it.each([false, true])("does not call a network failure an exchange report with dispatch %s", async sent => {
    mock.read.mockResolvedValue(sample());
    mock.cancel.mockImplementation(async (_owner, _id, control) => {
      control.beforeSign();
      if (sent) control.beforeSend();
      throw new VenueError({ kind: "network", message: "offline" });
    });
    mount(); const review = await reviewStop();
    fireEvent.click(review.getByRole("button", { name: C.confirm }));
    expect(await review.findByText(sent ? C.unknown : C.unsent)).toBeVisible();
    expect(review.queryByText(C.source)).toBeNull();
    expect(review.getByRole("button", { name: C.done })).not.toHaveAccessibleDescription(/report from the exchange/i);
    expect(mock.cancel).toHaveBeenCalledTimes(1);
  });
  it.each(["invalid", "locked", "config"] as const)("does not treat local %s after dispatch as a reply", async kind => {
    mock.read.mockResolvedValue(sample());
    mock.cancel.mockImplementation(async (_owner, _id, control) => {
      control.beforeSend(); throw new VenueError({ kind, message: "private", reason: "ProxyExpired" });
    });
    mount(); const review = await reviewStop();
    fireEvent.click(review.getByRole("button", { name: C.confirm }));
    await review.findByRole("button", { name: C.done });
    expect(review.getByRole("status")).toHaveTextContent(C.unknown);
    expect(review.queryByText(C.source)).toBeNull();
  });
  it.each([
    ["ProxyExpired", /time limit has ended.*check its access/i],
    ["NotOrderOwner", /another wallet.*check/i],
    ["OrderNotFound", /could not find.*waiting trade/i],
  ] as const)("explains a logged %s stop refusal", async (reason, remedy) => {
    mock.read.mockResolvedValue(sample());
    mock.cancel.mockImplementation(async (_owner, _id, control) => {
      control.beforeSend(); throw new VenueError({ kind: "rejected", status: 202, reason, message: "private" });
    });
    mount(); const review = await reviewStop();
    fireEvent.click(review.getByRole("button", { name: C.confirm }));
    const done = await review.findByRole("button", { name: C.done });
    expect(done).toHaveAccessibleDescription(remedy);
    expect(review.getByText(C.source)).toBeVisible();
  });
  it.each(["no_such_order", "bad_request", "network", "malformed"] as const)("shows %s honestly without resending", async kind => {
    mock.read.mockResolvedValue(sample());
    mock.cancel.mockImplementation(async (_owner, _id, control) => {
      control.beforeSign(); control.beforeSend(); throw new VenueError({ kind, message: "raw backend words" });
    });
    mount(); const review = await reviewStop();
    fireEvent.click(review.getByRole("button", { name: C.confirm }));
    const text = kind === "no_such_order" ? C.missing : ["network", "malformed"].includes(kind) ? C.unknown : C.refused;
    expect(await screen.findByText(text)).toBeVisible();
    expect(mock.cancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(C.stopped)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: C.confirm })).not.toBeInTheDocument();
  });
  it("does not accept a logged reply about another order as a successful stop", async () => {
    mock.read.mockResolvedValue(sample());
    mock.cancel.mockImplementation(async (_owner, _id, control) => {
      control.beforeSign(); control.beforeSend();
      return { seq: 32, logged: true, rejected: null, outcome: [{ closed: 14, reason: "Cancelled" }] };
    });
    mount(); const review = await reviewStop(); fireEvent.click(review.getByRole("button", { name: C.confirm }));
    expect(await screen.findByText(C.unknown)).toBeVisible();
    expect(screen.queryByText(C.stopped)).not.toBeInTheDocument();
  });
  it.each(["wallet", "key", "market", "node", "missingKey"])("discards a held stop after a %s change", async changed => {
    mock.read.mockResolvedValue(sample()); const view = mount(); const review = await reviewStop();
    mock.defer = true; fireEvent.click(review.getByRole("button", { name: C.confirm })); const held = mock.pending!;
    expect(mock.cancel).not.toHaveBeenCalled();
    if (changed === "wallet") mock.trader = { ...mock.trader, mainAddress: "wallet-b" };
    if (changed === "key") mock.trader = { ...mock.trader, tradeAddress: "key-b" };
    if (changed === "node") config.gatewayUrl = "https://node-b.test";
    if (changed === "missingKey") mock.issue = "missingKey";
    view.rerender(tree(changed === "market" ? "native-local:8" : "native-local:7"));
    await act(async () => held());
    expect(mock.cancel).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: C.title })).not.toBeInTheDocument();
  });
  it("rechecks a held stop after a read shows the row gone, without claiming cancellation", async () => {
    mock.read.mockResolvedValue(sample()); mount(); const review = await reviewStop();
    mock.defer = true; fireEvent.click(review.getByRole("button", { name: C.confirm })); const held = mock.pending!;
    await act(async () => { client.setQueriesData({ queryKey: ["venue", "waitingTrades"] }, { ...sample(), rows: [] }); });
    expect(await review.findByText(C.changed)).toBeVisible();
    await act(async () => held());
    expect(await screen.findByText(C.unsent)).toBeVisible(); expect(mock.cancel).not.toHaveBeenCalled();
    expect(screen.queryByText(C.stopped)).not.toBeInTheDocument();
  });
  const updateWaiting = async (changes: Partial<Snapshot["rows"][number]>) => {
    const next = sample();
    next.seq++;
    Object.assign(next.rows[1], changes);
    await act(async () => {
      client.setQueriesData({ queryKey: ["venue", "waitingTrades"] }, next);
      await new Promise(resolve => setTimeout(resolve, 0));
    });
  };
  it.each([{ remaining: "0.001" }, { held: "0.002999999999999999999" }, { price: "1.6" }, { side: "sell" as const }])(
    "requires a new review when the same order changes %o", async changes => {
      mock.read.mockResolvedValue(sample());
      mount();
      const review = await reviewStop();
      await updateWaiting(changes);
      expect(review.getByRole("button", { name: C.confirm })).toBeDisabled();
      expect(review.getByText(C.changed)).toBeVisible();
      expect(mock.cancel).not.toHaveBeenCalled();
    });
  it.each(["beforeSign", "beforeSend"] as const)("blocks a partial fill observed at %s", async boundary => {
    mock.read.mockResolvedValue(sample());
    let resume!: () => void;
    const broadcast = vi.fn();
    mock.cancel.mockImplementation(async (_owner, _id, control) => {
      if (boundary === "beforeSend") control.beforeSign();
      await new Promise<void>(resolve => { resume = resolve; });
      control[boundary]();
      broadcast();
      return { seq: 32, logged: true, rejected: null, outcome: [{ closed: 13, reason: "Cancelled" }] };
    });
    mount();
    const review = await reviewStop();
    fireEvent.click(review.getByRole("button", { name: C.confirm }));
    await updateWaiting({ remaining: "0.001" });
    await act(async () => resume());
    expect(broadcast).not.toHaveBeenCalled();
    expect(review.getByText(C.unsent)).toBeVisible();
  });
  it("keeps the review usable across a fresh read of the same trade details", async () => {
    mock.read.mockResolvedValue(sample());
    mount();
    const review = await reviewStop();
    await updateWaiting({});
    expect(review.getByRole("button", { name: C.confirm })).toBeEnabled();
  });
  it.each([false, true])("bounds a stuck stop with sent=%s, without late sends or result changes", async sent => {
    vi.useFakeTimers(); focusManager.setFocused(false); mock.read.mockResolvedValue(sample());
    let release!: () => void;
    mock.cancel.mockImplementation(async (_owner, _id, control) => {
      control.beforeSign(); if (sent) control.beforeSend();
      await new Promise<void>(resolve => { release = resolve; });
      if (!sent) control.beforeSend();
      return { seq: 32, logged: true, rejected: null, outcome: [{ closed: 13, reason: "Cancelled" }] };
    });
    mount(); await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    fireEvent.click(within(screen.getByRole("group", { name: T.trade("13") })).getByRole("button", { name: C.stop }));
    const confirm = screen.getByRole("button", { name: C.confirm });
    fireEvent.click(confirm); fireEvent.click(confirm);
    expect(screen.getByText(C.sending)).toBeVisible();
    await act(async () => { await vi.advanceTimersByTimeAsync(STOP_TRADE_TIMEOUT_MS); });
    expect(screen.getByText(sent ? C.unknown : C.unsent)).toBeVisible();
    const signal = mock.cancel.mock.calls[0][2].signal;
    expect(signal.aborted).toBe(true); expect(mock.cancel).toHaveBeenCalledTimes(1);
    await act(async () => release());
    expect(screen.queryByText(C.stopped)).not.toBeInTheDocument();
    expect(screen.getByText(sent ? C.unknown : C.unsent)).toBeVisible();
  });
  it.each([false, true])("checks whether the page is still present before a delayed send, unmount=%s", async leave => {
    mock.read.mockResolvedValue(sample());
    let release!: () => void; const broadcast = vi.fn();
    mock.cancel.mockImplementation(async (_owner, _id, control) => {
      await new Promise<void>(resolve => { release = resolve; });
      control.beforeSign(); control.beforeSend(); broadcast();
      return { seq: 32, logged: true, rejected: null, outcome: [{ closed: 13, reason: "Cancelled" }] };
    });
    const view = mount(); const review = await reviewStop();
    fireEvent.click(review.getByRole("button", { name: C.confirm }));
    expect(screen.getByText(C.sending)).toBeVisible();
    const signal = mock.cancel.mock.calls[0][2].signal;
    if (leave) view.unmount();
    await act(async () => release());
    expect(broadcast).toHaveBeenCalledTimes(leave ? 0 : 1);
    expect(signal.aborted).toBe(leave);
    if (!leave) expect(await screen.findByText(C.stopped)).toBeVisible();
  });
  it("reviews the exact waiting trade, then reports only its confirmed cancellation", async () => {
    mock.read.mockResolvedValue(sample());
    mock.cancel.mockImplementation(async (_owner, _id, control) => {
      control.beforeSign(); control.beforeSend();
      return { seq: 32, logged: true, rejected: null, outcome: [{ closed: 13, reason: "Cancelled" }] };
    });
    mount();
    const row = await screen.findByRole("group", { name: T.trade("13") });
    fireEvent.click(within(row).getByRole("button", { name: C.stop }));
    const review = within(screen.getByRole("dialog", { name: C.title }));
    expect(review.getByText("0.002 PDEX")).toBeVisible();
    expect(review.getByText("0.003 USDT")).toBeVisible();
    expect(review.getByText("1.5 USDT")).toBeVisible();
    expect(review.getByText(C.race)).toBeVisible();
    expect(mock.cancel).not.toHaveBeenCalled(); expect(mock.gate).not.toHaveBeenCalled();
    fireEvent.click(review.getByRole("button", { name: C.confirm }));
    expect(await screen.findByText(C.stopped)).toBeVisible();
    expect(review.queryByText("0.002 PDEX")).not.toBeInTheDocument();
    expect(review.queryByText("0.003 USDT")).not.toBeInTheDocument();
    expect(mock.cancel).toHaveBeenCalledTimes(1);
    expect(mock.cancel.mock.calls[0].slice(0, 2)).toEqual([mock.trader, "13"]);
    expect(screen.getByText(C.balance)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: C.done }));
    // A node still serving sequence 30 cannot undo the cancellation at 32.
    expect(await screen.findByText(T.stale)).toBeVisible();
    expect(screen.queryByRole("group", { name: T.trade("13") })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("group", { name: T.title })).toHaveFocus());
    mock.read.mockResolvedValue({ ...sample(), seq: 32, rows: [] });
    fireEvent.click(screen.getByRole("button", { name: T.refresh }));
    expect(await screen.findByText(T.empty)).toBeVisible();
  });
  it("reads only after opening, shows exact remaining/held coins and the existing cancel route", async () => {
    mock.read.mockResolvedValue(sample()); render(tree()); expect(mock.read).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: T.show }));
    expect(await screen.findByText(T.buy("PDEX"))).toBeInTheDocument();
    const buy = screen.getByRole("group", { name: T.trade("13") });
    expect(within(buy).getByText("0.002 PDEX")).toBeInTheDocument();
    expect(within(buy).getByText("0.003 USDT")).toBeInTheDocument();
    const sell = screen.getByRole("group", { name: T.trade("14") });
    expect(within(sell).getAllByText("0.003 PDEX")).toHaveLength(2);
    expect(screen.getByText(T.source)).toBeInTheDocument();
    expect(screen.getByText(T.missing)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: T.manage })).toHaveAttribute("href", "/wallet/activity?tab=open");
    expect.soft(screen.getByRole("link", { name: T.manage })).toHaveClass("text-text", "underline");
    expect(screen.getByText(T.draft)).toBeInTheDocument(); expect(mock.gate).not.toHaveBeenCalled();
  });
  it("has distinct loading, failed and complete-empty states, with explicit retry", async () => {
    let fail!: (error: Error) => void; mock.read.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; })); mount();
    expect(screen.getByText(T.loading)).toBeInTheDocument();
    await act(async () => fail(new WaitingTradesError("failed")));
    expect(await screen.findByText(T.failed)).toBeInTheDocument(); expect(screen.queryByText(T.empty)).not.toBeInTheDocument();
    mock.read.mockResolvedValue({ ...sample(), rows: [] }); fireEvent.click(screen.getByRole("button", { name: T.refresh }));
    expect(await screen.findByText(T.empty)).toBeInTheDocument(); expect(screen.queryByText(T.failed)).not.toBeInTheDocument();
  });
  it("does not call a partial empty pair filter an empty wallet", async () => {
    mock.read.mockResolvedValue({ ...sample(), complete: false, rows: [] }); mount();
    expect(await screen.findByText(T.partial)).toBeInTheDocument();
    expect(screen.getByText(T.partialEmpty)).toBeInTheDocument(); expect(screen.queryByText(T.empty)).not.toBeInTheDocument();
  });
  it("hides old rows after a failed refresh and restores them after a successful check", async () => {
    mock.read.mockResolvedValue(sample()); mount(); await screen.findByRole("group", { name: T.trade("13") });
    mock.read.mockRejectedValue(new WaitingTradesError("failed")); fireEvent.click(screen.getByRole("button", { name: T.refresh }));
    await screen.findByText(T.failed); expect(screen.queryByRole("group", { name: T.trade("13") })).not.toBeInTheDocument();
    mock.read.mockResolvedValue(sample()); fireEvent.click(screen.getByRole("button", { name: T.refresh }));
    expect(await screen.findByRole("group", { name: T.trade("13") })).toBeInTheDocument();
  });
  it("requires an explicit unlock action and resumes only the read", async () => {
    mock.read.mockRejectedValueOnce(new WaitingTradesError("locked")); mount();
    await screen.findByText(T.locked); expect(mock.gate).not.toHaveBeenCalled();
    mock.read.mockResolvedValue(sample()); fireEvent.click(screen.getByRole("button", { name: T.unlock }));
    expect(await screen.findByRole("group", { name: T.trade("13") })).toBeInTheDocument(); expect(mock.gate).toHaveBeenCalledTimes(1);
  });
  it("does not read without a wallet or local key and offers the correct next step", () => {
    mock.issue = "connect"; const view = mount(); expect(screen.getByText(T.connectHelp)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: T.connect })); expect(mock.connect).toHaveBeenCalledWith(true);
    mock.issue = "missingKey"; view.rerender(tree()); expect(screen.getByText(T.keyHelp)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: T.device })).toHaveAttribute("href", "/wallet/accounts");
    expect(mock.read).not.toHaveBeenCalled();
  });
  it("aborts on close and ignores an unlock callback held before closing", async () => {
    mock.read.mockRejectedValue(new WaitingTradesError("locked")); mount(); await screen.findByText(T.locked);
    mock.defer = true; fireEvent.click(screen.getByRole("button", { name: T.unlock }));
    const held = mock.pending!;
    fireEvent.click(screen.getByRole("button", { name: T.hide })); await act(async () => held());
    expect(mock.read).toHaveBeenCalledTimes(1);
    mock.read.mockReturnValue(new Promise(() => {})); fireEvent.click(screen.getByRole("button", { name: T.show }));
    const signal = mock.read.mock.calls[1][2]; fireEvent.click(screen.getByRole("button", { name: T.hide }));
    expect(signal.aborted).toBe(true);
  });
  it("cancels the old wallet's read and does not display a late result for the new wallet", async () => {
    let finish!: (data: Snapshot) => void; mock.read.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const view = mount(); const old = mock.read.mock.calls[0][2];
    mock.trader = { ...mock.trader, mainAddress: "wallet-b", tradeAddress: "key-b" };
    mock.read.mockResolvedValue({ ...sample(), rows: [] }); view.rerender(tree());
    expect(old.aborted).toBe(true); await screen.findByText(T.empty);
    await act(async () => finish(sample())); expect(screen.queryByRole("group", { name: T.trade("13") })).not.toBeInTheDocument();
  });
  it.each(["wallet", "pair"])("does not resume a held read for an old %s", async (changed) => {
    mock.read.mockRejectedValue(new WaitingTradesError("locked")); const view = mount(); await screen.findByText(T.locked);
    mock.defer = true; fireEvent.click(screen.getByRole("button", { name: T.unlock })); const held = mock.pending!;
    mock.read.mockResolvedValue({ ...sample(), rows: [] });
    if (changed === "wallet") mock.trader = { ...mock.trader, mainAddress: "wallet-b", tradeAddress: "key-b" };
    view.rerender(tree(changed === "pair" ? "native-local:8" : "native-local:7")); await screen.findByText(T.empty);
    const calls = mock.read.mock.calls.length; await act(async () => held()); expect(mock.read).toHaveBeenCalledTimes(calls);
  });
  it("does not show a different node's cached rows for the same wallet and pair", async () => {
    mock.read.mockResolvedValue(sample()); const view = mount(); await screen.findByRole("group", { name: T.trade("13") });
    config.gatewayUrl = "https://node-b.test"; mock.read.mockReturnValue(new Promise(() => {})); view.rerender(tree());
    expect(screen.getByText(T.loading)).toBeInTheDocument(); expect(screen.queryByRole("group", { name: T.trade("13") })).not.toBeInTheDocument();
  });
  it("cancels the active read when the device key disappears", () => {
    mock.read.mockReturnValue(new Promise(() => {})); const view = mount(); const signal = mock.read.mock.calls[0][2];
    mock.issue = "missingKey"; view.rerender(tree());
    expect(signal.aborted).toBe(true); expect(screen.getByText(T.keyHelp)).toBeInTheDocument();
    expect(mock.read).toHaveBeenCalledTimes(1);
  });
  it("pauses reads during trade review and resumes from a fresh request afterwards", async () => {
    mock.read.mockReturnValueOnce(new Promise(() => {})); const view = mount(); const signal = mock.read.mock.calls[0][2];
    view.rerender(tree("native-local:7", true)); expect(signal.aborted).toBe(true);
    expect(screen.getByRole("button", { name: T.hide })).toBeDisabled();
    mock.read.mockResolvedValue(sample()); view.rerender(tree());
    expect(await screen.findByRole("group", { name: T.trade("13") })).toBeInTheDocument();
  });
  it("expires hidden data and refreshes on focus without polling in the background", async () => {
    vi.useFakeTimers(); focusManager.setFocused(false); mock.read.mockImplementation(async () => sample());
    const view = mount(); await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(screen.getByRole("group", { name: T.trade("13") })).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(screen.getByText(T.stale)).toBeInTheDocument(); expect(screen.queryByRole("group", { name: T.trade("13") })).not.toBeInTheDocument();
    expect(mock.read).toHaveBeenCalledTimes(1);
    await act(async () => { focusManager.setFocused(true); await vi.advanceTimersByTimeAsync(1); });
    expect(screen.getByRole("group", { name: T.trade("13") })).toBeInTheDocument(); view.unmount();
  });
  it.each(["locked", "access"] as const)("polls while open and stops on %s until the user asks", async (reason) => {
    vi.useFakeTimers(); focusManager.setFocused(true); mock.read.mockImplementation(async () => sample());
    const view = mount(); await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    mock.read.mockRejectedValue(new WaitingTradesError(reason));
    await act(async () => { await vi.advanceTimersByTimeAsync(15_001); });
    expect(screen.getByText(T[reason])).toBeInTheDocument(); expect(mock.read).toHaveBeenCalledTimes(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); focusManager.setFocused(false); focusManager.setFocused(true); await vi.advanceTimersByTimeAsync(1); });
    expect(mock.read).toHaveBeenCalledTimes(2); view.unmount();
  });
  it("slows polling after a node rate limit", async () => {
    vi.useFakeTimers(); focusManager.setFocused(true); mock.read.mockRejectedValue(new WaitingTradesError("busy"));
    const view = mount(); await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(screen.getByText(T.busy)).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); }); expect(mock.read).toHaveBeenCalledTimes(1);
    mock.read.mockImplementation(async () => sample());
    await act(async () => { await vi.advanceTimersByTimeAsync(30_001); });
    expect(mock.read).toHaveBeenCalledTimes(2); expect(screen.getByRole("group", { name: T.trade("13") })).toBeInTheDocument();
    view.unmount();
  });
  it("connects wallet help to the connect action without reading", () => {
    mock.issue = "connect"; mount();
    const connect = screen.getByRole("button", { name: T.connect });
    expect(connect).toHaveAccessibleDescription(T.connectHelp);
    expect(connect).toHaveClass("waiting-trade-action");
    expect(mock.read).not.toHaveBeenCalled();
  });
  it("describes device and draft consequences after a failed access check", async () => {
    mock.read.mockRejectedValue(new WaitingTradesError("access")); mount();
    await screen.findByText(T.access);
    const device = screen.getByRole("link", { name: T.device });
    expect(device).toHaveAccessibleDescription(T.access + " " + T.draft);
    expect(device).toHaveClass("waiting-trade-action");
    expect(screen.getByRole("link", { name: T.history })).toHaveAccessibleDescription(T.draft);
  });
  it("keeps an unlock retry focusable without opening another gate during the read", async () => {
    let finish!: (value: Snapshot) => void;
    mock.read.mockRejectedValueOnce(new WaitingTradesError("locked"))
      .mockReturnValueOnce(new Promise<Snapshot>(resolve => { finish = resolve; }));
    mount();
    const unlock = await screen.findByRole("button", { name: T.unlock });
    unlock.focus(); fireEvent.click(unlock);
    const checking = await screen.findByRole("button", { name: T.checking });
    expect(checking).toHaveAttribute("aria-disabled", "true");
    expect(checking).toBeEnabled();
    fireEvent.click(checking);
    expect(mock.gate).toHaveBeenCalledTimes(1);
    expect(mock.read).toHaveBeenCalledTimes(2);
    await act(async () => finish(sample()));
    expect(await screen.findByRole("button", { name: T.refresh })).toHaveFocus();
  });
  it("moves keyboard focus to the first newly shown trade when Show more disappears", async () => {
    mock.read.mockResolvedValue({ ...sample(), rows: Array.from({ length: 12 }, (_, i) => ({ ...sample().rows[0], id: 12 - i })) });
    mount();
    const more = await screen.findByRole("button", { name: T.more });
    more.focus(); fireEvent.click(more, { detail: 0 });
    expect(screen.queryByRole("button", { name: T.more })).toBeNull();
    expect(screen.getByRole("group", { name: T.trade("2") })).toHaveFocus();
    expect(mock.gate).not.toHaveBeenCalled();
    expect(mock.cancel).not.toHaveBeenCalled();
  });
  it("warns about draft loss on the manage link before leaving the waiting list", async () => {
    mock.read.mockResolvedValue(sample()); mount();
    await screen.findByRole("group", { name: T.trade("13") });
    expect(screen.getByRole("link", { name: T.manage })).toHaveAccessibleDescription(T.draft);
    expect(screen.getByRole("button", { name: T.refresh })).not.toHaveAccessibleDescription(T.draft);
  });
  it("explains why device access is needed and warns about the draft on the link", () => {
    mock.issue = "missingKey"; mount();
    expect(screen.getByRole("link", { name: T.device })).toHaveAccessibleDescription(T.keyHelp + " " + T.draft);
    expect(mock.read).not.toHaveBeenCalled();
  });
  it("connects the retry control to the failure and clears it after a successful read", async () => {
    mock.read.mockRejectedValueOnce(new WaitingTradesError("failed")); mount();
    await screen.findByText(T.failed);
    const retry = screen.getByRole("button", { name: T.refresh });
    expect(retry).toHaveAccessibleDescription(T.failed);
    mock.read.mockResolvedValue(sample()); fireEvent.click(retry);
    await screen.findByRole("group", { name: T.trade("13") });
    expect(retry).not.toHaveAccessibleDescription(T.failed);
  });
  it("reports offline failure and lets the user show more of a bounded list", async () => {
    onlineManager.setOnline(false); mock.read.mockRejectedValueOnce(new WaitingTradesError("failed")); mount();
    await screen.findByText(T.failed);
    mock.read.mockResolvedValue({ ...sample(), rows: Array.from({ length: 12 }, (_, i) => ({ ...sample().rows[0], id: 12 - i })) });
    fireEvent.click(screen.getByRole("button", { name: T.refresh })); await screen.findByRole("group", { name: T.trade("12") });
    const rows = () => within(screen.getByRole("group", { name: T.title })).getAllByRole("group");
    expect(rows()).toHaveLength(10); expect(screen.queryByRole("group", { name: T.trade("1") })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: T.more })); expect(rows()).toHaveLength(12);
    expect(screen.getByRole("group", { name: T.trade("1") })).toBeInTheDocument();
    expect(client.getQueryCache().findAll({ queryKey: ["venue", "waitingTrades"] })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: T.hide }));
    await waitFor(() => expect(client.getQueryCache().findAll({ queryKey: ["venue", "waitingTrades"] })).toHaveLength(0));
  });
});

it("shows original and filled base quantities, including zero, and explains missing history", async () => {
  const snapshot = sample();
  mock.read.mockResolvedValue({ ...snapshot, rows: [
    { ...snapshot.rows[0], progress: { original: "0.003", filled: "0" } }, snapshot.rows[1],
  ] });
  mount();
  const sell = within(await screen.findByRole("group", { name: T.trade("14") }));
  expect(sell.getByText("Amount at start").nextElementSibling).toHaveTextContent("0.003 PDEX");
  expect(sell.getByText("Amount traded").nextElementSibling).toHaveTextContent("0 PDEX");
  const buy = within(screen.getByRole("group", { name: T.trade("13") }));
  expect(buy.getByText("We could not check the amount at the start or how much has traded.")).toBeVisible();
  expect(buy.getByText("0.003 USDT")).toBeVisible();
});
