import { useState } from "react";
import { HISTORY } from "@/copy/history";
import { TERMINAL } from "@/copy/terminal";
import { QUERY_KEYS } from "@orderbook/core/constants";
import { hexToU8a } from "@polkadot/util";
import { blake2AsHex } from "@polkadot/util-crypto";
import { compact, concat, u128 } from "@/venue/scale";
import { format } from "date-fns";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Provider as MarketsContext, initialState as noMarkets } from "@orderbook/core/providers/public/orderbookServiceProvider/context";
import { Provider as SessionContext } from "@orderbook/core/providers/user/sessionProvider/context";
import { useOrderHistory as readOrders } from "@orderbook/core/hooks/useOrderHistory";
import { useTradeHistory as readTrades } from "@orderbook/core/hooks/useTradeHistory";
import { useOpenOrders as readOpenOrders } from "@orderbook/core/hooks/useOpenOrders";
import { useTransactions as readTransfers } from "@orderbook/core/hooks/useTransactions";
import { useOpenOrders, useOrderHistory, useTradeHistory, useTransactions } from "@orderbook/core/hooks";
import { act, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { UNKNOWN_FIGURE } from "@/lib/trading/tickerDisplay";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import type { IndexerSetting } from "@/config/indexer";
import healthFixture from "@/lib/indexer/fixtures/health.json";
import outcomeVector from "@/venue/fixtures/outcomes-vectors.json";
import fillsFixture from "@/lib/indexer/fixtures/myTrades.page1.json";
import ordersFixture from "@/lib/indexer/fixtures/myOrders.json";
import depositFixture from "@/lib/indexer/fixtures/myDeposits.json";
import withdrawalFixture from "@/lib/indexer/fixtures/myWithdrawals.json";
import { withdrawnSnapshotKey } from "@/components/wallet/collectedSends";
import { readHealth } from "@/lib/indexer/rows";
import { History, OrderHistory, TradeHistory } from "./History";
import { toMarket, toPastOrder, toUserTrade } from "@orderbook/core/utils/orderbookService/venue/mapping";
import { SIMPLE_TRADE as T } from "@/copy/simpleTrade";
import { ORDER_STATUS } from "@/copy/orderStatus";
import { COLLECT } from "@/copy/collect";
import { TERMS } from "@/copy/terms";
import { TRANSFER_STATUS } from "@/copy/transferStatus";
import { HISTORY_TAB, HISTORY_TABS, historyLink } from "@/lib/routes/history";
import { NOTIFICATIONS } from "@orderbook/core/constants/notifications";
vi.mock("@/components/trading/OrderRecovery", () => ({ OrderRecovery: ({ onEmpty }: { onEmpty?: () => void }) =>
  <button data-testid="trade-recovery" onClick={onEmpty}>Dismiss saved trade</button> }));

/*
 * The Activity page's five tabs: each says why its list is empty, and shows its rows once the list
 * is ready. They never did: each tab returned its <ListState/> element, which is never null, and
 * that element renders nothing once the list is ready.
 */

// Rows in the shapes the venue service gives (types.ts Order and Trade): an order's size is
// `quantity`, a trade's `qty`, and a market order has no price.
const MARKET = { id: "native-local:7", name: "Unit/VQ", basePrecision: 3, quotePrecision: 3 };
const ROWS = {
  openOrders: [{ orderId: "61", market: MARKET, side: "Bid", price: 0.5, quantity: "0.002", filledQuantity: "0", status: "OPEN" }],
  orderHistory: [
    { orderId: "60", market: MARKET, side: "Ask", price: 0.75, quantity: "0.003", filledQuantity: "0.003", status: "FILLED" },
    { orderId: "59", market: MARKET, side: "Bid", price: Number.NaN, type: "MARKET", quantity: "0.01", filledQuantity: "0.01", status: "CLOSED" },
  ],
  trades: [{ market: MARKET, side: "Bid", price: 0.8, qty: 0.004 }],
  deposits: [{ asset: { ticker: "VQ" }, amount: 1.5, status: "CONFIRMED" }],
  allWithdrawals: [
    { asset: { ticker: "VQ" }, amount: 0.25, status: "READY: fast lane, paid at once", snapshot_id: 38, index: 0 },
  ],
};
const EMPTY = { openOrders: [], orderHistory: [], trades: [], deposits: [], allWithdrawals: [] };
let lists: Record<keyof typeof ROWS, unknown[]> = ROWS;

const transferReads = {
  depositCheckedAt: undefined as number | undefined, withdrawCheckedAt: undefined as number | undefined,
  isDepositLoading: false, isWithdrawLoading: false, isDepositError: false, isWithdrawError: false };

vi.mock("@orderbook/core/hooks", () => ({
  useOpenOrders: vi.fn(() => ({ openOrders: lists.openOrders, isLoading: false, isError: false })),
  useOrderHistory: vi.fn(() => ({ orderHistory: lists.orderHistory, isLoading: false, isError: false })),
  useTradeHistory: vi.fn(() => ({ trades: lists.trades, isLoading: false, isError: false })),
  useTransactions: vi.fn(() => ({
    deposits: lists.deposits,
    allWithdrawals: lists.allWithdrawals,
    loading: transferReads.isDepositLoading || transferReads.isWithdrawLoading,
    ...transferReads,
  })),
}));

// The cancel button has its own tests; here it only has to receive the row's order.
vi.mock("@/components/trading/CancelOrderButton", () => ({
  CancelOrderButton: ({ order }: { order: { orderId: string } }) => <button>Cancel order {order.orderId}</button>,
}));

// Its wallet extension assets do not load under jsdom, and no tab here reaches a wallet.
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({ wallet: null }) }));
const readTradeAnchor = vi.hoisted(() => vi.fn());
const findTradeRecords = vi.hoisted(() => vi.fn());
const readBlockTime = vi.hoisted(() => vi.fn(async (): Promise<number | null> => null));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({
  venueService: () => ({ tradeSnapshotAnchor: readTradeAnchor, tradeSnapshotPage: findTradeRecords, blockTimeMs: readBlockTime, account: () => ({
    trades: async () => lists.trades, orders: async () => ({ history: lists.orderHistory, open: lists.openOrders }),
    deposits: async () => lists.deposits, withdrawals: async () => lists.allWithdrawals,
  }) }),
}));

const wallet = vi.hoisted(() => ({ main: "5Main", trade: "5Trade" }));
vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress: wallet.main, tradeAddress: wallet.trade } }),
}));

vi.mock("@orderbook/core/providers/public/settings", () => ({
  useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }),
}));

const collectReview = vi.hoisted(() => ({ quote: vi.fn(), submit: vi.fn() }));
vi.mock("@orderbook/core/providers/user/withdrawsProvider", () => ({
  useWithdrawsProvider: () => ({ onQuoteClaimFee: collectReview.quote, onFetchClaimWithdraw: collectReview.submit, claimsInLoading: [] }),
}));

vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({
  useConnectWalletProvider: () => ({ selectedWallet: { address: "5Main" } }),
}));

const open = async (tab: string) => {
  const view = render(
    <MemoryRouter>
      <History />
    </MemoryRouter>
  );
  const group = tab === "Open Orders" ? "Waiting" : ["Deposits", "Withdrawals"].includes(tab) ? "Transfers" : "Trades";
  await userEvent.click(screen.getByRole("link", { name: group }));
  const list = tab === "Deposits" ? "Funds added" : tab === "Withdrawals" ? "Sends to wallet" : tab;
  if (group !== "Waiting") await userEvent.click(screen.getByRole("link", { name: list }));
  return view;
};
const text = () => document.body.textContent ?? "";

beforeEach(() => {
  lists = ROWS;
  Object.assign(transferReads, { depositCheckedAt: undefined, withdrawCheckedAt: undefined, isDepositLoading: false, isWithdrawLoading: false, isDepositError: false, isWithdrawError: false });
});

describe("each Activity tab shows its rows once the list is ready", () => {
  it.each(HISTORY_TABS)("returns from saved trade dismissal to the current %s list", async tab => {
    render(<MemoryRouter initialEntries={[historyLink(tab)]}><History /></MemoryRouter>);
    const user = userEvent.setup();
    screen.getByTestId("trade-recovery").focus();
    await user.keyboard("{Enter}");
    const nav = screen.getByRole("navigation", { name: tab === HISTORY_TAB.open ? "History sections" : "History lists" });
    expect(within(nav).getByRole("link", { current: "page" })).toHaveFocus();
    for (const link of within(nav).getAllByRole("link")) {
      expect(link).toHaveClass("min-h-[44px]", "min-w-[44px]");
    }
  });

  it("opens order history from an uncertain trade and warns that missing rows are not a result", () => {
    render(<MemoryRouter initialEntries={["/wallet/activity?tab=orders&check=trade"]}><History /></MemoryRouter>);
    expect(text()).toContain("FILLED");
    expect(screen.getByTestId("trade-recovery")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(T.checkHistory);
    expect(screen.queryByRole("button", { name: "Cancel order 61" })).not.toBeInTheDocument();
  });
  it("open orders, each with its cancel and its size", async () => {
    await open("Open Orders");
    expect(screen.getByRole("button", { name: "Cancel order 61" })).toBeInTheDocument();
    expect(text()).toContain("Unit/VQ");
    expect(text()).toContain("0.500");
    expect(text()).toContain("0.002");
    expect(text()).not.toContain("No open orders");
  });

  it("order history, each order's size, and a market order's price as unknown", async () => {
    await open("Order History");
    expect(text()).toContain("Unit/VQ");
    expect(text()).toContain("Sell");
    expect(text()).toContain("FILLED");
    expect(text()).toContain("0.003");
    expect(text()).toContain("0.010");
    expect(text()).toMatch(new RegExp(`Buy\\s*${UNKNOWN_FIGURE}\\s*0\\.010`));
    expect(text()).not.toContain("No order history");
  });

  it("trade history", async () => {
    await open("Trade History");
    expect(text()).toContain("Unit/VQ");
    expect(text()).toContain("0.004");
    expect(text()).not.toContain("No trades yet");
  });

  it("deposits", async () => {
    await open("Deposits");
    // The status in words (sprint 10), never the service's own word.
    expect(text()).toContain(TRANSFER_STATUS.added);
    expect(text()).not.toContain("CONFIRMED");
    expect(text()).toContain("1.5");
    expect(text()).not.toContain("No recent deposits");
  });

  it("withdrawals, with the card that says the network is sending the ready ones (ruling 74)", async () => {
    await open("Withdrawals");
    expect(text()).toContain(TRANSFER_STATUS.ready);
    expect(text()).not.toContain("READY");
    expect(text()).not.toContain("fast lane");
    expect(screen.getByRole("heading", { name: TERMS.history })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Activity" })).toBeNull();
    expect(text()).toContain(COLLECT.readyOne);
    // Collecting by hand is the fallback, so the button says it is the user's choice.
    expect(screen.getByRole("button", { name: COLLECT.collectYourself })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: TERMS.collect })).toBeNull();
    expect(screen.queryByRole("button", { name: "Claim" })).toBeNull();
    expect(text()).not.toContain("No withdrawals");
  });
});

describe("each Activity tab says why it is empty", () => {
  it("names the empty list, tab by tab", async () => {
    lists = EMPTY;
    const said: Record<string, string | RegExp> = {
      "Open Orders": "No orders are waiting.",
      "Order History": /^No recent orders (on|from) 20/,
      "Trade History": /^No recent trades (on|from) 20/,
      Withdrawals: "No sends in the latest list from the exchange.",
    };
    for (const [tab, empty] of Object.entries(said)) {
      const view = await open(tab);
      expect(screen.getByText(empty)).toBeVisible();
      view.unmount();
    }
  });

  // The pallet logs an account's deposits only until the next snapshot (venue api.md §11), so an
  // empty deposits list says they are recent ones, and where the older ones are.
  it("says no recent deposits and that older ones are on chain, never no deposits", async () => {
    lists = EMPTY;
    await open("Deposits");
    expect(screen.getByText("No recent moves from your wallet to the exchange. The network keeps older records.")).toBeInTheDocument();
    expect(text()).not.toMatch(/No deposits/);
  });
});

/*
 * Review 2026-11-18, 3.1 C3: notifications linked to tabs this page does not
 * have, so they opened the first tab. Every link into the page now comes from
 * lib/routes/history.ts, the same keys the page reads.
 */
describe("links into Activity open the tab they name", () => {
  const at = (href: string) =>
    render(<MemoryRouter initialEntries={[href]}><History /></MemoryRouter>);

  it("an order-history link opens order history, not open orders", () => {
    at(historyLink(HISTORY_TAB.orders));
    expect(text()).toContain("FILLED");
    expect(screen.queryByRole("button", { name: "Cancel order 61" })).toBeNull();
  });

  it("an open-orders link opens open orders", () => {
    // Positive twin: the cancel button IS found on the tab that has it.
    at(historyLink(HISTORY_TAB.open));
    expect(screen.getByRole("button", { name: "Cancel order 61" })).toBeInTheDocument();
  });

  it("every link a notification carries opens a real tab", () => {
    for (const n of [
      NOTIFICATIONS.placeOrder("Bid", "LIMIT", "1", "Unit", "VQ"),
      NOTIFICATIONS.filledOrder({ ...ROWS.orderHistory[0], quantity: "1", filledQuantity: "1", type: "LIMIT", market: { baseAsset: { ticker: "Unit" }, quoteAsset: { ticker: "VQ" } } } as never),
    ]) {
      const tab = new URLSearchParams(n.href?.split("?")[1]).get("tab");
      expect(HISTORY_TABS).toContain(tab);
    }
  });
});

describe("an order with no status", () => {
  it("is shown as not known, never as OPEN", async () => {
    lists = { ...ROWS, openOrders: [{ ...ROWS.openOrders[0], status: undefined }], orderHistory: [{ ...ROWS.orderHistory[0], status: undefined }] };
    const view = await open("Open Orders");
    expect(screen.getByText(ORDER_STATUS.unknown)).toBeInTheDocument();
    expect(text()).not.toContain("OPEN");
    view.unmount();
    await open("Order History");
    expect(screen.getByText(ORDER_STATUS.unknown)).toBeInTheDocument();
  });

  it("shows the status that was sent", async () => {
    // Positive twin: the same text query finds OPEN when the gateway sent it.
    await open("Open Orders");
    expect(text()).toContain("OPEN");
    expect(screen.queryByText(ORDER_STATUS.unknown)).toBeNull();
  });
});

/*
 * Review 2026-11-18, 3.4 U1, on screen: num() turned a missing price into "0",
 * so a row claimed a price nobody sent.
 */
describe("a row with a missing price", () => {
  const priceCell = () => {
    const row = screen.getByRole("button", { name: "Cancel order 61" }).closest("div.grid") as HTMLElement;
    return within(row).getAllByText(/./).filter((el) => el.classList.contains("mono"))[0];
  };

  it("shows the unknown figure, not 0", async () => {
    lists = { ...ROWS, openOrders: [{ ...ROWS.openOrders[0], price: undefined }] };
    await open("Open Orders");
    expect(priceCell()).toHaveTextContent(UNKNOWN_FIGURE);
    expect(priceCell()).not.toHaveTextContent(/^0$/);
  });

  it("shows the price when there is one", async () => {
    // Positive twin: the same cell holds the real figure.
    await open("Open Orders");
    expect(priceCell()).toHaveTextContent("0.5");
  });
});

/*
 * Sprint 10 (story R1, venue PR #33 ruling 82): a dispute on an earlier
 * snapshot holds the slow lane, and the venue service writes "DISPUTED: the
 * slow lane waits for a dispute on an earlier snapshot". History said statuses
 * as they came; it now says them through lib/wallet/transferStatus.ts.
 */
it.each([["Trades", true], ["Order History", false], ["Withdrawals", false]])("says on the trades list only that the newest trades are confirmed a little later (%s)", async (tab, shown) => {
  await open(tab);
  expect(screen.queryAllByText(HISTORY.newestTrades)).toHaveLength(shown ? 1 : 0);
  // A time would be a promise: it depends on when the network accepts the next record.
  expect(HISTORY.newestTrades).not.toMatch(/\d|minute|hour/);
});

describe("a withdrawal's status, in words", () => {
  const HELD = "DISPUTED: the slow lane waits for a dispute on an earlier snapshot";
  const withdrawal = (status: unknown, snapshot_id = 40) => ({ asset: { ticker: "VQ" }, amount: 0.25, status, snapshot_id, index: 0 });

  it("says a dispute hold plainly and offers no Collect for it", async () => {
    lists = { ...ROWS, allWithdrawals: [withdrawal(HELD)] };
    await open("Withdrawals");
    // The row and the panel each say it: two places, the same deck sentence.
    expect(TRANSFER_STATUS.held).toBe(COLLECT.held);
    expect(screen.getAllByText(COLLECT.held)).toHaveLength(2);
    expect(text()).not.toContain(COLLECT.wait);
    expect(text()).not.toContain(COLLECT.someHeld);
    expect(text()).not.toContain("DISPUTED");
    expect(text()).not.toContain("snapshot");
    expect(screen.queryByRole("button", { name: COLLECT.collectYourself })).toBeNull();
    // A held send may be revoked: it is never told the network is sending it.
    expect(text()).not.toContain(COLLECT.readyOne);
    expect(text()).not.toContain(TRANSFER_STATUS.ready);
  });

  it("offers Collect for the ready send beside a held one", async () => {
    // Positive twin: the same query finds the button for the send a lane pays.
    lists = { ...ROWS, allWithdrawals: [withdrawal(HELD), ROWS.allWithdrawals[0]] };
    await open("Withdrawals");
    expect(screen.getAllByRole("button", { name: COLLECT.collectYourself })).toHaveLength(1);
    expect(text()).toContain(TRANSFER_STATUS.held);
    expect(text()).toContain(TRANSFER_STATUS.ready);
  });

  it("with some sends held and some only not ready, says both, and the held line only on the held row", async () => {
    lists = { ...ROWS, allWithdrawals: [withdrawal(HELD), withdrawal("WAITING: for the slow lane", 41)] };
    await open("Withdrawals");
    expect(text()).toContain(COLLECT.wait);
    expect(text()).toContain(COLLECT.someHeld);
    expect(screen.getAllByText(COLLECT.held)).toHaveLength(1);
    expect(text()).toContain(TRANSFER_STATUS.notReady);
  });

  it("says about how long a send still waits, and that it can take longer, for the longest wait shown", async () => {
    const waiting = "WAITING: slow lane opens at block 1300 (now 1100)";
    lists = { ...ROWS, allWithdrawals: [{ ...withdrawal(waiting), opensInMs: 2_400_000 }, { ...withdrawal(waiting, 41), opensInMs: 600_000 }] };
    await open("Withdrawals");
    expect(text()).toContain(COLLECT.waitTime("about 40 minutes"));
    expect(text()).not.toContain("about 10 minutes");
  });

  it("gives no time when one of the waits is unknown", async () => {
    const waiting = "WAITING: slow lane opens at block 1300 (now 1100)";
    lists = { ...ROWS, allWithdrawals: [{ ...withdrawal(waiting), opensInMs: 2_400_000 }, withdrawal("PENDING: waiting for the next snapshot", 41)] };
    await open("Withdrawals");
    expect(text()).toContain(COLLECT.wait);
    expect(text()).not.toContain("Some sends wait");
  });

  it("says the not-ready panel's usual line when nothing is held", async () => {
    // Twin of the held line: a send waiting for its lane is not called held.
    lists = { ...ROWS, allWithdrawals: [withdrawal("WAITING: slow lane opens at block 1300 (now 1100)")] };
    await open("Withdrawals");
    expect(text()).toContain(COLLECT.wait);
    expect(text()).not.toContain(COLLECT.held);
    expect(text()).toContain(TRANSFER_STATUS.notReady);
    expect(text()).not.toContain("block 1300");
    // Verifiers pay only while a lane is open: a waiting send is not told it is on its way.
    expect(text()).not.toContain(COLLECT.readyOne);
    expect(text()).not.toContain(TRANSFER_STATUS.ready);
  });

  it.each(["Deposits", "Withdrawals"] as const)("offers a balance check only for failed transfers in %s", async tab => {
    const failed = "FAILED: internal detail";
    lists = { ...ROWS,
      deposits: [failed, "UNRECOGNIZED"].map(status => ({ ...ROWS.deposits[0], status })),
      allWithdrawals: [withdrawal(failed), withdrawal("UNRECOGNIZED", 41)],
    };
    await open(tab);
    const refusal = screen.getByText(TRANSFER_STATUS.failed);
    expect(refusal).toHaveTextContent(/did not go through/i);
    expect(refusal).toHaveTextContent(/check your balance in Funds/i);
    expect(screen.getByText(TRANSFER_STATUS.unknown)).not.toHaveTextContent(/check your balance/i);
    expect(text()).not.toContain("internal detail");
    expect(screen.queryByRole("button", { name: COLLECT.collectYourself })).toBeNull();
  });

  it("says an unknown or missing status as not known, never as a value", async () => {
    lists = { ...ROWS, allWithdrawals: [withdrawal("SOMETHING_NEW: a reason"), withdrawal(undefined, 41)] };
    await open("Withdrawals");
    expect(screen.getAllByText(TRANSFER_STATUS.unknown)).toHaveLength(2);
    expect(text()).not.toContain("SOMETHING_NEW");
    expect(text()).not.toContain("a reason");
  });
});

describe("History access with no trading key selected", () => {
  const prompt = "Choose a key on this device to read this list.";

  beforeEach(() => {
    wallet.trade = "";
    lists = EMPTY;
    vi.mocked(useOpenOrders).mockImplementation(readOpenOrders);
    vi.mocked(useOrderHistory).mockImplementation(readOrders);
    vi.mocked(useTradeHistory).mockImplementation(readTrades);
    vi.mocked(useTransactions).mockImplementation(readTransfers);
  });

  afterEach(() => {
    wallet.main = "5Main";
    wallet.trade = "5Trade";
    vi.mocked(useOpenOrders).mockReset();
    vi.mocked(useOrderHistory).mockReset();
    vi.mocked(useTradeHistory).mockReset();
    vi.mocked(useTransactions).mockReset();
  });

  it.each([
    ["open", "No orders are waiting."],
    ["orders", /^No recent orders (on|from) 20/],
    ["trades", /^No recent trades (on|from) 20/],
    ["withdrawals", "No sends in the latest list from the exchange."],
  ])("opens device setup from %s and reads the list once a key is selected", async (tab, empty) => {
    const client = new QueryClient();
    const page = () => <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/wallet/activity?tab=${tab}`]}><History /></MemoryRouter>
    </QueryClientProvider>;
    const view = render(page());
    try {
      expect(screen.queryByText(empty)).toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.getByText(prompt)).toBeVisible();
      expect.soft(screen.getByRole("link", { name: "This device" })).toHaveClass("text-text", "underline", "trade-focus");
      expect.soft(screen.getByRole("link", { name: "This device" })).toHaveClass("inline-flex", "max-w-full", "min-h-11");
      expect(screen.getByRole("link", { name: "This device" })).toHaveAttribute("href", "/wallet/accounts");
      expect(screen.queryByText("Last read from the exchange")).toBeNull();
      wallet.trade = "5Trade";
      view.rerender(page());
      expect(await screen.findByText(empty)).toBeVisible();
      expect(screen.queryByText(prompt)).toBeNull();
    } finally {
      view.unmount();
      client.clear();
    }
  });

  it("reads funds added with the funding wallet alone", async () => {
    lists = { ...EMPTY, deposits: ROWS.deposits };
    const client = new QueryClient();
    const view = render(<QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/wallet/activity?tab=deposits"]}><History /></MemoryRouter>
    </QueryClientProvider>);
    try {
      expect(await screen.findByText("VQ")).toBeVisible();
      expect(screen.queryByText(prompt)).toBeNull();
    } finally {
      view.unmount();
      client.clear();
    }
  });

  it.each([["orders", OrderHistory], ["trades", TradeHistory]] as const)("distinguishes a missing key from a signed-out wallet in the embedded %s panel", (_name, Panel) => {
    const client = new QueryClient();
    const panel = () => <QueryClientProvider client={client}><MemoryRouter><Panel /></MemoryRouter></QueryClientProvider>;
    const view = render(panel());
    try {
      expect(screen.getByRole("link", { name: "This device" })).toHaveAttribute("href", "/wallet/accounts");
      wallet.main = "";
      view.rerender(panel());
      expect(screen.getByText("Connect a wallet to see this.")).toBeVisible();
      expect(screen.queryByText(prompt)).toBeNull();
    } finally {
      view.unmount();
      client.clear();
    }
  });
});

it("names History in the signed-out prompt", () => {
  wallet.main = "";
  try {
    render(<MemoryRouter><History /></MemoryRouter>);
    expect(screen.getByText("Connect your wallet to see your trades in History.")).toBeVisible();
  } finally {
    wallet.main = "5Main";
  }
});

describe("snapshot evidence for recent gateway history", () => {
  const label = "Network record not checked";
  it.each(["Order History", "Trade History"])("labels every %s row", async (tab) => {
    await open(tab);
    const markets = screen.getAllByText("Unit/VQ");
    expect(markets).toHaveLength(tab === "Trade History" ? ROWS.trades.length : ROWS.orderHistory.length);
    for (const market of markets) {
      expect(within(market.closest("div.grid") as HTMLElement).getByText(label)).toBeVisible();
    }
  });

  it.each(["Order History", "Trade History"])("exports snapshot evidence for each %s row", async (tab) => {
    const rows = tab === "Trade History" ? ROWS.trades : ROWS.orderHistory;
    await open(tab);
    const [header, ...lines] = await downloadHistoryCsv();
    expect(header.split(",").pop()).toBe("Network record");
    expect(lines.map((line) => line.split(",").pop())).toEqual(rows.map(() => label));
  });
});

async function downloadHistoryCsv(label = "Export CSV") {
  const capture = vi.fn();
  const original = URL.createObjectURL;
  const revoke = URL.revokeObjectURL;
  URL.createObjectURL = (blob: Blob) => { capture(blob); return "blob:history"; };
  URL.revokeObjectURL = vi.fn();
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  try {
    await userEvent.click(screen.getByRole("button", { name: label }));
    const csv = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(capture.mock.calls[0][0]);
    });
    return csv.split("\r\n");
  } finally {
    URL.createObjectURL = original;
    URL.revokeObjectURL = revoke;
    click.mockRestore();
  }
}

async function expectIndexTransferDetails(list: string, account: string, day: Date) {
  const [header, row, ...extra] = await downloadHistoryCsv("Save index read details");
  expect(extra).toEqual([]);
  const fields = header.split(",");
  const cell = (label: string) => {
    expect(fields).toContain(label);
    return row.split(",")[fields.indexOf(label)];
  };
  const from = new Date(day); from.setHours(0, 0, 0, 0);
  const through = new Date(day); through.setHours(23, 59, 59, 999);
  const read = screen.getByText("Last read from the index").nextElementSibling!.getAttribute("datetime");
  expect(read).toBeTruthy();
  expect(["Transfer list", "Wallet for this file", "Network genesis hash", "Range start (UTC)", "Range end (UTC)"].map(cell))
    .toEqual([list, account, healthFixture.data._metadata.genesisHash, from.toISOString(), through.toISOString()]);
  expect(["Index matches", "Matching transfers", "Last read (UTC)", "Index last read (UTC)", "Index height",
    "Index target height", "Index height gap"].map(cell)).toEqual(["0", "", "", read, "4840", "4842", "2"]);
  expect(cell("Rows shown")).toContain("The full count is unknown.");
  expect(fields).not.toContain("Amount");
}

async function expectRecentTransferDetails(list: string, account: string, mode: string, day: Date,
  time: number, earlier: Date, later: Date) {
  const [head, line, ...rest] = await downloadHistoryCsv("Save recent read details");
  expect(rest).toHaveLength(0);
  const fields = head.split(",");
  const cell = (key: string) => {
    expect(fields).toContain(key);
    return line.split(",")[fields.indexOf(key)];
  };
  const from = new Date(day); from.setHours(0, 0, 0, 0);
  const through = new Date(day); through.setHours(23, 59, 59, 999);
  expect([cell("Transfer list"), cell("Wallet for this file"), cell("Network genesis hash")])
    .toEqual([list, account, healthFixture.data._metadata.genesisHash]);
  expect([cell("Range start (UTC)"), cell("Range end (UTC)"), cell("Last read (UTC)")])
    .toEqual([from.toISOString(), through.toISOString(), new Date(time).toISOString()]);
  expect([cell("Recent matches"), cell("Matching transfers"), cell("Index last read (UTC)"), cell("Index height")])
    .toEqual(["0", "", "", ""]);
  expect([cell("Earliest record read (UTC)"), cell("Latest record read (UTC)")]).toEqual([earlier.toISOString(), later.toISOString()]);
  expect(cell("Rows shown")).toContain("The full count is unknown.");
  expect(cell("Rows shown")).toContain("Some records had no date and were left out of this range.");
  expect(cell("Rows shown")).toContain(mode === "unset" ? "No index read." : "The index read failed.");
  expect(fields).not.toContain("Amount");
}

const dateCases = [
  ["Open Orders", "openOrders"], ["Order History", "orderHistory"], ["Trade History", "trades"],
  ["Deposits", "deposits"], ["Withdrawals", "allWithdrawals"],
] as const;
const eventTime = "2026-12-09T23:59:58.123Z";
function withDates(key: keyof typeof ROWS) {
  const row = ROWS[key][0];
  lists = { ...ROWS, [key]: [
    { ...row, timestamp: new Date(eventTime) },
    { ...row, orderId: "101", index: 1, timestamp: new Date(NaN) },
    { ...row, orderId: "102", index: 2 },
  ] };
}
it.each(dateCases)("shows the source time in UTC and identifies undated rows in %s", async (tab, key) => {
  withDates(key);
  await open(tab);
  expect(screen.getByText("2026-12-09 23:59:58 UTC")).toHaveAttribute("datetime", eventTime);
  expect(screen.getAllByText("Date not known")).toHaveLength(2);
});
it.each(dateCases)("exports exact UTC dates and leaves unknown dates blank in %s", async (tab, key) => {
  withDates(key);
  await open(tab);
  const [header, ...rows] = await downloadHistoryCsv();
  const column = header.split(",").indexOf("Date (UTC)");
  expect(column).toBeGreaterThanOrEqual(0);
  expect(rows.map(row => row.split(",")[column])).toEqual([eventTime, "", ""]);
});

const coverageCases = [
  ["Open Orders", "Orders still on the book."],
  ["Order History", "Recent orders from the exchange. Some past orders may be left out."],
  ["Trade History", "Recent trades from the exchange. Older trades may be missing."],
  ["Deposits", "Funds added since the last time the network saved its state."],
  ["Withdrawals", "Pending sends and sends in the latest list from the exchange."],
] as const;
it.each(coverageCases)("explains the source of an empty %s list", async (tab, coverage) => {
  lists = EMPTY;
  await open(tab);
  expect(screen.getByText(coverage)).toBeVisible();
});
it.each(coverageCases)("includes the visible source description in each %s CSV row", async (tab, coverage) => {
  await open(tab);
  expect(screen.getByText(coverage)).toBeVisible();
  const [header, ...rows] = await downloadHistoryCsv();
  const column = header.split(",").indexOf("Rows shown");
  expect(column).toBeGreaterThanOrEqual(0);
  for (const row of rows) expect(row.split(",")[column]).toBe(coverage);
});
it.each([["Deposits", "deposits"], ["Withdrawals", "allWithdrawals"]] as const)(
  "preserves exact transfer amounts on screen and in the %s CSV", async (tab, key) => {
    const exact = ["9007199254740993.000000000001", "0.000000000001", "0"];
    const row = ROWS[key][0];
    lists = { ...ROWS, [key]: [
      ...exact.map((amountText, index) => ({ ...row, index, amountText, amount: Number(amountText) })),
      { ...row, index: 3, amountText: "broken", amount: 7 },
      { ...row, index: 4, amount: 1.5 },
    ] };
    await open(tab);
    for (const value of ["9,007,199,254,740,993.000000000001", exact[1], "0", UNKNOWN_FIGURE, "1.5"]) {
      expect(screen.getAllByText(value).length).toBeGreaterThan(0);
    }
    const [header, ...rows] = await downloadHistoryCsv();
    const column = header.split(",").indexOf("Amount");
    expect(rows.map(row => row.split(",")[column])).toEqual([...exact, "", "1.5"]);
  });

it("exports each trade's exact proceeds and leaves unavailable amounts blank", async () => {
  const trade = ROWS.trades[0];
  lists = { ...ROWS, trades: [
    { ...trade, received: { coin: "VQ", gross: "9007199254740993.000001", fee: "0.000001", net: "9007199254740993" } },
    { ...trade, received: { coin: "Unit", gross: "0.002", fee: "0", net: "0.002" } },
    { ...trade, received: { coin: "Unit", gross: "0.002", fee: "0.003", net: null } },
    { ...trade, fee: 0, quote_qty: "0.002" },
  ] };
  await open("Trade History");
  const [header, ...lines] = await downloadHistoryCsv();
  const columns = ["Coin received", "Before fee", "Trade fee", "After fee"].map(name => header.split(",").indexOf(name));
  expect(columns.every(i => i >= 0)).toBe(true);
  expect(lines.map(line => columns.map(i => line.split(",")[i]))).toEqual([
    ["VQ", "9007199254740993.000001", "0.000001", "9007199254740993"],
    ["Unit", "0.002", "0", "0.002"], ["Unit", "0.002", "0.003", ""], ["", "", "", ""],
  ]);
});

it.each([
  ["orders", "orderHistory", false], ["orders", "orderHistory", true],
  ["trades", "trades", false], ["trades", "trades", true],
] as const)(
  "applies both local calendar boundaries in %s (%s, undated rows %s)", async (tab, key, undated) => {
    const instant = Date.parse("2026-12-09T08:13:25.456Z");
    const clock = vi.spyOn(Date, "now").mockReturnValue(instant);
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const client = new QueryClient();
    vi.mocked(useOrderHistory).mockImplementation(readOrders);
    vi.mocked(useTradeHistory).mockImplementation(readTrades);
    const from = new Date(2026, 2, 8);
    const to = new Date(2026, 2, 8, 23, 59, 59, 999);
    const times = [from.getTime() - 1, from.getTime(), to.getTime(), to.getTime() + 1];
    if (undated) times.push(NaN);
    const notice = "Records without a date are at the end. They may be from other dates.";
    lists = { ...ROWS, [key]: times.map((ms, i) => ({ ...ROWS[key][0], timestamp: new Date(ms), market: { ...MARKET, name: `Pair ${i}` } })).reverse() };
    function Session() {
      const [range, setRange] = useState({ dateFrom: new Date(2026, 0, 1), dateTo: new Date(2026, 11, 31, 23, 59, 59, 999) });
      return <SessionContext value={{ ...range, dispatchUserSessionData: setRange }}><History /></SessionContext>;
    }
    const view = render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[`/wallet/activity?tab=${tab}`]}><Session /></MemoryRouter></QueryClientProvider>);
    try {
      expect(await screen.findByText("Pair 0")).toBeVisible();
      expect(screen.getByText("Last read from the exchange")).toBeVisible();
      expect(screen.getByText("2026-12-09 08:13:25 UTC")).toHaveAttribute("datetime", new Date(instant).toISOString());
      expect(screen.getByText("Less than a minute ago")).toBeVisible();
      clock.mockReturnValue(instant + 120_000);
      act(() => vi.advanceTimersByTime(120_000));
      expect(screen.getByText("2 min ago")).toBeVisible();
      const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
      const apply = screen.getByRole("button", { name: "Apply dates" });
      change("From (local date)", "2026-03-09");
      change("Through (local date)", "2026-03-08");
      expect(apply).toBeDisabled();
      change("From (local date)", "");
      expect(apply).toBeDisabled();
      change("From (local date)", "2026-03-08");
      expect(screen.getByText("Pair 3")).toBeVisible();
      await userEvent.click(apply);
      await waitFor(() => expect(screen.queryByText("Pair 0")).toBeNull());
      expect(await screen.findByText("Pair 1")).toBeVisible();
      expect(screen.getByText("Pair 2")).toBeVisible();
      expect(screen.queryByText("Pair 3")).toBeNull();
      const [header, ...rows] = await downloadHistoryCsv();
      expect(screen.queryByText(notice) !== null).toBe(undated);
      expect(screen.queryAllByText("Pair 4")).toHaveLength(undated ? 1 : 0);
      expect(screen.getAllByText(/^Pair \d$/).map(cell => cell.textContent)).toEqual(undated ? ["Pair 2", "Pair 1", "Pair 4"] : ["Pair 2", "Pair 1"]);
      const labels = ["Earliest record read (UTC)", "Latest record read (UTC)"];
      const observed = [new Date(times[0]).toISOString(), new Date(times[3]).toISOString()];
      const observedOnScreen = () => labels.map(label => screen.getByText(label).querySelector("time")?.dateTime);
      expect(observedOnScreen()).toEqual(observed);
      const dateColumns = labels.map(label => header.split(",").indexOf(label));
      expect(rows.map(row => dateColumns.map(i => row.split(",")[i]))).toEqual(rows.map(() => observed));
      expect(rows).toHaveLength(undated ? 3 : 2);
      const coverageColumn = header.split(",").indexOf("Rows shown");
      expect(rows.map(row => row.split(",")[coverageColumn].includes(notice))).toEqual(rows.map(() => undated));
      const readColumn = header.split(",").indexOf("Last read (UTC)");
      expect(rows.map(row => row.split(",")[readColumn])).toEqual(rows.map(() => new Date(instant + 120_000).toISOString()));
      const columns = ["Range start (UTC)", "Range end (UTC)"].map(name => header.split(",").indexOf(name));
      expect(rows.map(row => columns.map(i => row.split(",")[i]))).toEqual(rows.map(() => [from.toISOString(), to.toISOString()]));
      change("From (local date)", "2026-03-10");
      change("Through (local date)", "2026-03-10");
      await userEvent.click(screen.getByRole("button", { name: "Apply dates" }));
      // The empty list names its dates, and a record without a date is still there.
      if (undated) expect(await screen.findByText("Pair 4")).toBeVisible();
      else await screen.findByText(tab === "orders" ? "No recent orders on 2026-03-10." : "No recent trades on 2026-03-10.");
      expect(screen.queryByText(notice) !== null).toBe(undated);
      expect(observedOnScreen()).toEqual(observed);
      expect(screen.getByLabelText("From (local date)")).toBeVisible();
      expect(screen.getByText("2026-12-09 08:15:25 UTC")).toBeVisible();
      expect(screen.queryAllByRole("button", { name: "Export CSV" })).toHaveLength(undated ? 1 : 0);
    } finally {
      view.unmount();
      client.clear();
      vi.useRealTimers();
      clock.mockRestore();
      vi.mocked(useOrderHistory).mockReset();
      vi.mocked(useTradeHistory).mockReset();
    }
  });

it("exports both executed amounts with their coins and preserves older trade rows", async () => {
  const trade = ROWS.trades[0];
  const market = { ...MARKET, baseAsset: { ticker: "Unit" }, quoteAsset: { ticker: "VQ" } };
  lists = { ...ROWS, trades: [
    { ...trade, market, base_qty: "9007199254740993.000000000001", quote_qty: "9007199254740993.000002" },
    { ...trade, market, side: "Ask", base_qty: "0", quote_qty: "0" },
    { ...trade, base_qty: "broken", quote_qty: "broken" },
    trade,
  ] };
  await open("Trade History");
  const [header, ...lines] = await downloadHistoryCsv();
  const columns = ["Amount", "Base coin", "Quote total", "Quote coin"].map(name => header.split(",").indexOf(name));
  expect(lines.map(line => columns.map(i => line.split(",")[i]))).toEqual([
    ["9007199254740993.000000000001", "Unit", "9007199254740993.000002", "VQ"],
    ["0", "Unit", "0", "VQ"], ["", "", "", ""], ["0.004", "", "", ""],
  ]);
});

it("exports recorded order fills separately from requested amounts, with IDs and coin units", async () => {
  const order = ROWS.orderHistory[0];
  const market = { ...MARKET, baseAsset: { ticker: "Unit" }, quoteAsset: { ticker: "VQ" } };
  lists = { ...ROWS, orderHistory: [
    { ...order, market, orderId: "90071992547409931", quantity: "9007199254740993.000000000002", filledQuantity: "9007199254740993.000000000001" },
    { ...order, market, orderId: "61", filledQuantity: "0" },
    { ...order, orderId: undefined, filledQuantity: undefined },
    { ...order, orderId: "63", filledQuantity: "unknown" },
  ] };
  await open("Order History");
  const [header, ...rows] = await downloadHistoryCsv();
  const columns = ["Order ID", "Amount", "Amount traded", "Base coin", "Quote coin"].map(name => header.split(",").indexOf(name));
  expect(rows.map(row => columns.map(i => row.split(",")[i]))).toEqual([
    ["90071992547409931", "9007199254740993.000000000002", "9007199254740993.000000000001", "Unit", "VQ"],
    ["61", "0.003", "0", "Unit", "VQ"], ["", "0.003", "", "", ""], ["63", "0.003", "", "", ""],
  ]);
});

it.each([
  ["Deposits", "isWithdrawLoading", "isDepositError"],
  ["Withdrawals", "isDepositLoading", "isWithdrawError"],
] as const)("shows the %s result while the other transfer read is pending", async (tab, pending, failed) => {
  transferReads[pending] = true;
  const view = await open(tab);
  expect(screen.getByRole("button", { name: "Export CSV" })).toBeVisible();
  view.unmount();
  lists = EMPTY;
  transferReads[failed] = true;
  await open(tab);
  expect(screen.getByText("Could not load. Check your connection and try again.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Export CSV" })).toBeNull();
});

it.each([
  ["open", "Waiting", null], ["orders", "Trades", "Order History"], ["trades", "Trades", "Trade History"],
  ["deposits", "Transfers", "Funds added"], ["withdrawals", "Transfers", "Sends to wallet"],
] as const)("opens the right History group and list for the existing %s URL", async (tab, group, list) => {
  render(<MemoryRouter initialEntries={[`/wallet/activity?tab=${tab}&check=trade`]}><History /></MemoryRouter>);
  const groups = screen.getByRole("navigation", { name: "History sections" });
  expect(within(groups).getAllByRole("link").map(link => link.textContent)).toEqual(["Trades", "Transfers", "Waiting"]);
  const current = within(groups).getByRole("link", { name: group, current: "page" });
  await userEvent.click(current);
  if (list) expect(screen.getByRole("link", { name: list, current: "page" })).toBeVisible();
  else expect(screen.queryByRole("navigation", { name: "History lists" })).toBeNull();
  const next = group === "Transfers" ? "Trades" : "Transfers";
  await userEvent.click(within(groups).getByRole("link", { name: next }));
  expect(screen.getByRole("link", { name: next === "Trades" ? "Trade History" : "Funds added", current: "page" })).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent(T.checkHistory);
});

let historySource: IndexerSetting = { state: "none" };
vi.mock("@/config/indexer", () => ({ get indexerSetting() { return historySource; } }));

vi.mock("@/config/venue", async importOriginal => {
  const actual = await importOriginal<typeof import("@/config/venue")>();
  return { ...actual, venueConfig: { ok: true, config: { ...(actual.venueConfig.ok && actual.venueConfig.config), genesisHash: healthFixture.data._metadata.genesisHash } } };
});

describe("older history source lag", () => {
  it("says in time how far the source and the page are behind", async () => {
    readBlockTime.mockResolvedValue(12_000);
    historySource = { state: "ready", url: "/history-index" };
    const metadata = { ...healthFixture.data._metadata, lastProcessedHeight: "4840", targetHeight: "4860" };
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => new Response(JSON.stringify({ data: { _metadata: metadata,
      ...(JSON.parse(init.body).query.includes("venueDeposits") && { venueDeposits: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } } }) } }))));
    wallet.main = depositFixture.data.venueDeposits.nodes[0].account;
    const client = new QueryClient();
    const view = render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/wallet/activity?tab=deposits"]}><History /></MemoryRouter></QueryClientProvider>);
    try {
      expect(await screen.findByText("The source of older records is about 4 minutes behind.")).toBeVisible();
      await userEvent.click(screen.getByRole("button", { name: "Read older records" }));
      expect(await screen.findByText("The index was about 4 minutes behind.")).toBeVisible();
    } finally {
      view.unmount(); client.clear(); wallet.main = "5Main"; historySource = { state: "none" }; vi.unstubAllGlobals();
      readBlockTime.mockResolvedValue(null);
    }
  });
  it.each(HISTORY_TABS)("says on the %s list whether older history is set up", tab => {
    render(<MemoryRouter initialEntries={[historyLink(tab)]}><History /></MemoryRouter>);
    // The waiting list is whole without it.
    expect(screen.queryAllByText(HISTORY.noSource)).toHaveLength(tab === HISTORY_TAB.open ? 0 : 1);
  });
  it.each([
    ["matching network", "ready", healthFixture.data._metadata.genesisHash, "1", "9007199254740994", "The history source is 9007199254740993 behind its target height."],
    ["ahead of target", "ready", healthFixture.data._metadata.genesisHash, "105", "104", "History source has reached its target height."],
    ["wrong network", "ready", "0x" + "ab".repeat(32), "1", "20", "Could not check the history source for this network."],
    ["unknown network", "ready", null, "1", "20", "Could not check the history source for this network."],
    ["bad response", "ready", null, "bad", "20", "Could not check the history source for this network."],
    ["invalid setting", "invalid", null, "0", "0", "Could not check the history source for this network."],
    ["no setting", "none", null, "0", "0", null],
  ] as const)("handles %s without changing gateway coverage", async (_name, state, genesisHash, lastProcessedHeight, targetHeight, message) => {
    historySource = state === "ready" ? { state, url: "/history-index" } : state === "invalid" ? { state, problem: "invalid" } : { state };
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ data: { _metadata: { genesisHash, lastProcessedHeight, targetHeight } } })));
    vi.stubGlobal("fetch", fetcher);
    const client = new QueryClient();
    const view = render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/wallet/activity?tab=trades"]}><History /></MemoryRouter></QueryClientProvider>);
    try {
      if (message) expect(await screen.findByText(message)).toBeVisible();
      expect(screen.getByText("Recent trades from the exchange. Older trades may be missing.")).toBeVisible();
      if (state === "ready") expect(fetcher).toHaveBeenCalledWith("/history-index", expect.objectContaining({ body: expect.stringContaining("_metadata"), credentials: "omit" }));
      else expect(fetcher).not.toHaveBeenCalled();
    } finally {
      view.unmount();
      client.clear();
      historySource = { state: "none" };
      vi.unstubAllGlobals();
    }
  });
});

it.each([["Order History", "orderHistory"], ["Trade History", "trades"]] as const)(
  "preserves decimal prices and leaves unavailable prices blank in the %s CSV", async (tab, key) => {
    const row = ROWS[key][0];
    const exact = "9007199254740993123.456";
    lists = { ...ROWS, [key]: [
      { ...row, priceText: exact, price: Number(exact) },
      { ...row, priceText: null, price: 9 },
      { ...row, priceText: "broken", price: 9 },
      { ...row, price: 0.00000001 },
      { ...row, price: NaN },
    ] };
    await open(tab);
    const [header, ...rows] = await downloadHistoryCsv();
    const column = header.split(",").indexOf("Price");
    expect(rows.map(line => line.split(",")[column])).toEqual([exact, "", "", "0.00000001", ""]);
  });

it("labels and exports the indexed send reference only for identifiable withdrawal leaves", async () => {
  const row = { ...ROWS.allWithdrawals[0], status: "CLAIMED" };
  lists = { ...ROWS, allWithdrawals: [
    { ...row, snapshot_id: 38, index: 0 },
    { ...row, snapshot_id: 39, index: 0 },
    { ...row, snapshot_id: 38, index: 1 },
    { ...row, snapshot_id: undefined, index: undefined, status: "PENDING", stid: 55 },
    { ...row, snapshot_id: Number.MAX_SAFE_INTEGER + 1, index: 7 },
    { ...row, snapshot_id: 38, index: -1 },
  ] };
  await open("Withdrawals");
  const [header, ...rows] = await downloadHistoryCsv();
  const column = header.split(",").indexOf("Send reference");
  expect(rows.map(line => line.split(",")[column])).toEqual(["38-0", "39-0", "38-1", "", "", ""]);
  expect(screen.getAllByText(/^Send reference /).map(el => el.textContent)).toEqual([
    "Send reference 38-0", "Send reference 39-0", "Send reference 38-1",
  ]);
});

it("keeps the send reference out of the funds-added list and export", async () => {
  lists = { ...ROWS, deposits: [{ ...ROWS.deposits[0], snapshot_id: 38, index: 0 }] };
  await open("Deposits");
  const [header] = await downloadHistoryCsv();
  expect(header.split(",")).not.toContain("Send reference");
  expect(screen.queryByText(/^Send reference /)).toBeNull();
});

it.each([["Order History", "orderHistory"], ["Trade History", "trades"]] as const)(
  "renders the venue's decimal price for each %s row", async (tab, key) => {
    const row = ROWS[key][0];
    const prices = [
      { priceText: "9007199254740993.000001", price: 9007199254740992 },
      { priceText: null, price: 8 },
      { priceText: "damaged", price: 8 },
      { priceText: "0", price: 8 },
      { price: 1.25 },
    ];
    lists = { ...ROWS, [key]: prices.map(price => ({ ...row, ...price })) };
    await open(tab);
    const cells = screen.getAllByText("Unit/VQ").map(market =>
      market.closest("div.grid")?.querySelector(".mono")?.textContent);
    expect(cells).toEqual(["9,007,199,254,740,993.000001", UNKNOWN_FIGURE, UNKNOWN_FIGURE, "0.000", "1.250"]);
  });

it("shows and exports the deposit log reference from its exact digits", async () => {
  const row = { ...ROWS.deposits[0], stid: 12 };
  const nonces = ["9007199254740993", "0", undefined, "-1", 15, "01"];
  lists = { ...ROWS, deposits: nonces.map(ingressNonce => ({ ...row, ingressNonce })) };
  await open("Deposits");
  const [header, ...rows] = await downloadHistoryCsv();
  const column = header.split(",").indexOf("Funds added reference");
  expect(rows.map(line => line.split(",")[column])).toEqual(["9007199254740993", "0", "", "", "", ""]);
  expect(screen.getAllByText(/^Funds added reference /).map(el => el.textContent)).toEqual([
    "Funds added reference 9007199254740993", "Funds added reference 0",
  ]);
});

it("shows the recorded executed amount for each trade, including sub-lot digits", async () => {
  const trade = ROWS.trades[0];
  const market = { ...MARKET, basePrecision: 2, quotePrecision: 4 };
  lists = { ...ROWS, trades: [
    { ...trade, market, base_qty: "9007199254740993.000000000001", qty: 9007199254740992 },
    { ...trade, market, base_qty: "0", qty: 9 },
    { ...trade, market, base_qty: "broken", qty: 9 },
    { ...trade, market, base_qty: null, qty: 9 },
    { ...trade, market, qty: 1.5 },
    { ...trade, market, qty: Number.NaN },
  ] };
  await open("Trade History");
  const amounts = screen.getAllByText("Unit/VQ").map(pair =>
    pair.closest("div.grid")?.lastElementChild?.textContent);
  expect(amounts).toEqual([
    "9,007,199,254,740,993.000000000001", "0.00", UNKNOWN_FIGURE, UNKNOWN_FIGURE, "1.50", UNKNOWN_FIGURE,
  ]);
});

it("shows and exports only valid finalized deposit log block hashes with their rows", async () => {
  const label = "Network record for this read";
  const hash = "0x" + "ab".repeat(32);
  lists = { ...ROWS, deposits: [hash, undefined, "0x123"].map(logReadBlock => ({ ...ROWS.deposits[0], logReadBlock })) };
  await open("Deposits");
  expect(screen.getByText(`${label} ${hash}`)).toBeVisible();
  expect(screen.getAllByText(/^Network record for this read/)).toHaveLength(1);
  expect(screen.getAllByText("Date not known")).toHaveLength(3);
  const [header, ...rows] = await downloadHistoryCsv();
  const cols = header.split(",");
  expect(cols).toContain(label);
  expect(rows.map(row => row.split(",")[cols.indexOf(label)])).toEqual([hash, "", ""]);
  expect(rows.map(row => row.split(",")[cols.indexOf("Date (UTC)")])).toEqual(["", "", ""]);
});

it("keeps deposit log block evidence out of withdrawals", async () => {
  const hash = "0x" + "ab".repeat(32);
  lists = { ...ROWS, allWithdrawals: [{ ...ROWS.allWithdrawals[0], logReadBlock: hash }] };
  await open("Withdrawals");
  expect(screen.queryByText(hash, { exact: false })).toBeNull();
  const [header, row] = await downloadHistoryCsv();
  expect(header.split(",")).not.toContain("Network record for this read");
  expect(row).not.toContain(hash);
});

describe("transfer date ranges", () => {
  const from = "From (local date)";
  const through = "Through (local date)";
  const omitted = "Some records had no date and were left out of this range.";
  const noMatch = "No records in this read match these dates.";
  const day = new Date(2026, 2, 8);
  const end = new Date(2026, 2, 8, 23, 59, 59, 999);
  const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const apply = () => screen.getByRole("button", { name: "Apply dates" });
  const clear = () => screen.getByRole("button", { name: "Show all dates" });

  it.each(["Deposits", "Withdrawals"])("gives the amount before fees in the %s file, and says that no fee is known", async tab => {
    await open(tab);
    const [heading, row] = await downloadHistoryCsv();
    expect(["Before fee", "Fee", "After fee", "Amount note"].map(name => row.split(",")[heading.split(",").indexOf(name)]))
      .toEqual([tab === "Deposits" ? "1.5" : "0.25", "", "", HISTORY.transferFeeNote]);
  });
  it.each([
    ["Deposits", "deposits"], ["Withdrawals", "allWithdrawals"],
  ] as const)("filters and exports %s only after applying local dates", async (tab, key) => {
    const times = [new Date(day.getTime() - 1), day, end, new Date(end.getTime() + 1), new Date(NaN), undefined];
    lists = { ...ROWS, [key]: times.map((timestamp, i) => ({
      ...ROWS[key][0], asset: { ticker: `Coin${i}` }, timestamp, status: "CONFIRMED",
    })) };
    await open(tab);
    expect(screen.getByLabelText(from)).toHaveValue("");
    expect(apply()).toBeDisabled();
    expect(screen.getAllByText(/^Coin\d$/)).toHaveLength(6);
    const columns = ["Range start (UTC)", "Range end (UTC)"];
    const [allHeader, ...allRows] = await downloadHistoryCsv();
    const values = (header: string, row: string, names: string[]) =>
      names.map(name => row.split(",")[header.split(",").indexOf(name)]);
    expect(allRows.map(row => values(allHeader, row, columns))).toEqual(Array(6).fill(["", ""]));
    change(from, "2026-03-09");
    change(through, "2026-03-08");
    expect(apply()).toBeDisabled();
    change(from, "2026-03-08");
    expect(screen.getByText("Coin4")).toBeVisible();
    await userEvent.click(apply());
    expect(screen.getAllByText(/^Coin\d$/)).toHaveLength(2);
    expect(screen.getByText("Coin1")).toBeVisible();
    expect(screen.getByText("Coin2")).toBeVisible();
    expect(screen.getByText(omitted)).toBeVisible();
    const [header, ...rows] = await downloadHistoryCsv();
    expect(rows.map(row => values(header, row, ["Asset", "Date (UTC)", ...columns]))).toEqual([
      ["Coin1", day.toISOString(), day.toISOString(), end.toISOString()],
      ["Coin2", end.toISOString(), day.toISOString(), end.toISOString()],
    ]);
    expect(rows.every(row => values(header, row, ["Rows shown"])[0].includes(omitted))).toBe(true);
    change(from, "2027-01-01");
    change(through, "2027-01-01");
    await userEvent.click(apply());
    expect(screen.getByText(noMatch)).toBeVisible();
    expect(screen.getByText(omitted)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Export CSV" })).toBeNull();
    await userEvent.click(clear());
    expect(screen.getByLabelText(from)).toHaveValue("");
    expect(screen.getAllByText(/^Coin\d$/)).toHaveLength(6);
    expect(screen.queryByText(omitted)).toBeNull();
    const [resetHeader, ...resetRows] = await downloadHistoryCsv();
    expect(resetRows.map(row => values(resetHeader, row, columns))).toEqual(Array(6).fill(["", ""]));
  });

  it("shares applied dates across transfer lists and keeps collection available outside the range", async () => {
    lists = { ...ROWS, deposits: [{ ...ROWS.deposits[0], timestamp: day }],
      allWithdrawals: [{ ...ROWS.allWithdrawals[0], timestamp: new Date(day.getTime() - 1) }] };
    await open("Deposits");
    change(from, "2026-03-08");
    change(through, "2026-03-08");
    await userEvent.click(apply());
    expect(screen.queryByText(omitted)).toBeNull();
    const [header, row] = await downloadHistoryCsv();
    expect(row.split(",")[header.split(",").indexOf("Rows shown")]).toBe("Funds added since the last time the network saved its state.");
    await userEvent.click(screen.getByRole("link", { name: "Sends to wallet" }));
    expect(screen.getByLabelText(from)).toHaveValue("2026-03-08");
    expect(screen.getByText(noMatch)).toBeVisible();
    expect(screen.queryByText(omitted)).toBeNull();
    expect(screen.getByRole("button", { name: COLLECT.collectYourself })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Export CSV" })).toBeNull();
  });

  it("keeps transfer dates independent of the order and trade range", async () => {
    function Session() {
      const [range, setRange] = useState({ dateFrom: new Date(2026, 0, 1), dateTo: new Date(2026, 0, 31) });
      return <SessionContext value={{ ...range, dispatchUserSessionData: setRange }}><History /></SessionContext>;
    }
    render(<MemoryRouter initialEntries={["/wallet/activity?tab=deposits"]}><Session /></MemoryRouter>);
    expect(screen.getByLabelText(from)).toHaveValue("");
    change(from, "2026-03-08");
    change(through, "2026-03-08");
    await userEvent.click(apply());
    await userEvent.click(screen.getByRole("link", { name: "Trades" }));
    expect(screen.getByLabelText(from)).toHaveValue("2026-01-01");
    expect(screen.getByLabelText(through)).toHaveValue("2026-01-31");
    await userEvent.click(screen.getByRole("link", { name: "Transfers" }));
    expect(screen.getByLabelText(from)).toHaveValue("2026-03-08");
  });

  it("keeps a failed transfer read visible with an applied date range", async () => {
    transferReads.isDepositError = true;
    lists = EMPTY;
    await open("Deposits");
    change(from, "2026-03-08");
    change(through, "2026-03-08");
    await userEvent.click(apply());
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load.");
    expect(screen.queryByText(noMatch)).toBeNull();
    expect(screen.queryByRole("button", { name: "Export CSV" })).toBeNull();
  });
});

describe("transfer source read times", () => {
  const depositRead = "2026-12-09T04:00:10.456Z";
  const sendRead = "2026-12-09T04:02:10.789Z";
  const label = "Last read of this list";
  const cases = [
    ["Deposits", "deposits", depositRead, "3 min ago", "isDepositError", "isDepositLoading"],
    ["Withdrawals", "allWithdrawals", sendRead, "1 min ago", "isWithdrawError", "isWithdrawLoading"],
  ] as const;

  beforeEach(() => {
    transferReads.depositCheckedAt = Date.parse(depositRead);
    transferReads.withdrawCheckedAt = Date.parse(sendRead);
  });

  it.each(cases)("shows and exports the successful %s read separately from event dates", async (tab, key, read, age) => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-09T04:03:30Z"));
    try {
      withDates(key);
      await open(tab);
      expect(screen.getByText(label)).toBeVisible();
      expect(screen.getByText(age)).toBeVisible();
      expect(screen.getByText(read.slice(0, 19).replace("T", " ") + " UTC")).toHaveAttribute("datetime", read);
      const [header, ...rows] = await downloadHistoryCsv();
      const columns = header.split(",");
      expect(rows.map(row => row.split(",")[columns.indexOf("Last read (UTC)")])).toEqual([read, read, read]);
      expect(rows.map(row => row.split(",")[columns.indexOf("Date (UTC)")])).toEqual([eventTime, "", ""]);
    } finally { clock.mockRestore(); }
  });

  it.each(cases)("shows a successful empty %s read and hides cached time on error or loading", async (tab, _key, _read, _age, error, loading) => {
    lists = EMPTY;
    const view = await open(tab);
    expect(screen.getByText(label)).toBeVisible();
    view.unmount();
    transferReads[error] = true;
    const failed = await open(tab);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load.");
    expect(screen.queryByText(label)).toBeNull();
    failed.unmount();
    transferReads[error] = false;
    transferReads[loading] = true;
    await open(tab);
    expect(screen.queryByText(label)).toBeNull();
  });

  it("leaves the read time blank for older cached transfer rows", async () => {
    transferReads.depositCheckedAt = undefined;
    await open("Deposits");
    expect(screen.queryByText(label)).toBeNull();
    const [header, row] = await downloadHistoryCsv();
    expect(row.split(",")[header.split(",").indexOf("Last read (UTC)")]).toBe("");
  });
});

describe("waiting orders on screen and in CSV", () => {
  const row = ROWS.openOrders[0];
  const market = { ...MARKET, baseAsset: { ticker: "Unit" }, quoteAsset: { ticker: "VQ" } };
  const price = "9007199254740993.000001";
  const remaining = "9007199254740993.000000000001";
  beforeEach(() => {
    lists = { ...ROWS, openOrders: [
      { ...row, market, price: Number(price), priceText: price, quantity: "9007199254740995", filledQuantity: "0", remainingQuantity: remaining, timestamp: new Date(eventTime) },
      { ...row, market, orderId: "62", side: "Ask", price: 1.25, quantity: "9007199254740995.000000000001", filledQuantity: "9007199254740995" },
      { ...row, market, orderId: "63", side: undefined, status: undefined, priceText: "broken", remainingQuantity: "broken" },
      { ...row, market, orderId: "64", priceText: null, quantity: "1", filledQuantity: "2" },
      { ...row, market, orderId: "65", filledQuantity: undefined },
    ] };
  });

  it("keeps an explicit zero distinct from missing details on a waiting order", async () => {
    lists = { ...ROWS, openOrders: [{ ...row, market, priceText: null, remainingQuantity: "0" }] };
    await open("Open Orders");
    const cells = screen.getByRole("button", { name: "Cancel order 61" }).closest("div.grid")!.querySelectorAll(".mono");
    expect(cells[0]).toHaveTextContent(UNKNOWN_FIGURE);
    expect(cells[1]).toHaveTextContent(/^0(\.0+)?$/);
  });

  it("shows the exact resting price and size, preserving the precision of older partial fills", async () => {
    await open("Open Orders");
    expect(screen.getByText("Still waiting")).toBeVisible();
    const cells = (id: string) => Array.from(screen.getByRole("button", { name: "Cancel order " + id })
      .closest("div.grid")!.querySelectorAll(".mono"), cell => cell.textContent);
    expect(cells("61")).toEqual(["9,007,199,254,740,993.000001", "9,007,199,254,740,993.000000000001"]);
    expect(cells("62")).toEqual(["1.250", "0.000000000001"]);
    expect(cells("63")).toEqual([UNKNOWN_FIGURE, UNKNOWN_FIGURE]);
    expect(cells("64")).toEqual([UNKNOWN_FIGURE, UNKNOWN_FIGURE]);
    expect(cells("65")).toEqual(["0.500", UNKNOWN_FIGURE]);
  });

  it("exports only current waiting rows with their references, coin units, and exact values", async () => {
    await open("Open Orders");
    const [heading, ...rows] = await downloadHistoryCsv();
    const columns = heading.replace(/^\uFEFF/, "").split(",");
    const fields = ["Order ID", "Pair", "Side", "Price", "Still waiting", "Base coin", "Quote coin", "Status", "Date (UTC)", "Rows shown"];
    expect([TERMINAL.pair, HISTORY.side, HISTORY.tradePrice, HISTORY.orderStatus]).toEqual([fields[1], fields[2], fields[3], fields[7]]);
    expect(columns).toEqual(expect.arrayContaining(fields));
    expect(rows.map(row => fields.map(field => row.split(",")[columns.indexOf(field)]))).toEqual([
      ["61", "Unit/VQ", "Buy", price, remaining, "Unit", "VQ", "OPEN", eventTime, "Orders still on the book."],
      ["62", "Unit/VQ", "Sell", "1.25", "0.000000000001", "Unit", "VQ", "OPEN", "", "Orders still on the book."],
      ["63", "Unit/VQ", "", "", "", "Unit", "VQ", ORDER_STATUS.unknown, "", "Orders still on the book."],
      ["64", "Unit/VQ", "Buy", "", "", "Unit", "VQ", "OPEN", "", "Orders still on the book."],
      ["65", "Unit/VQ", "Buy", "0.5", "", "Unit", "VQ", "OPEN", "", "Orders still on the book."],
    ]);
  });

  it("shows when the list was read, and says in the file that a waiting order has no fee yet", async () => {
    const time = Date.parse("2026-12-09T08:13:25.456Z");
    vi.mocked(useOpenOrders).mockReturnValue({ openOrders: lists.openOrders, isLoading: false, isError: false, checkedAt: time } as unknown as ReturnType<typeof useOpenOrders>);
    try {
      render(<MemoryRouter initialEntries={["/wallet/activity?tab=open"]}><History /></MemoryRouter>);
      expect(screen.getByText("Last read from the exchange")).toBeVisible();
      expect(screen.getByText("2026-12-09 08:13:25 UTC")).toBeVisible();
      const [heading, row] = await downloadHistoryCsv();
      expect(["Last read (UTC)", "Before fee", "Fee", "After fee", "Amount note"].map(name => row.split(",")[heading.split(",").indexOf(name)]))
        .toEqual([new Date(time).toISOString(), "", "", "", HISTORY.waitingFeeNote]);
    } finally { vi.mocked(useOpenOrders).mockReset().mockImplementation(() => ({ openOrders: lists.openOrders, isLoading: false, isError: false }) as unknown as ReturnType<typeof useOpenOrders>); }
  });
  it.each(["empty", "loading", "failed"])("hides the waiting export when the list is %s", state => {
    vi.mocked(useOpenOrders).mockReturnValueOnce({
      openOrders: state === "empty" ? [] : [row], isLoading: state === "loading", isError: state === "failed",
    } as ReturnType<typeof useOpenOrders>);
    render(<MemoryRouter initialEntries={["/wallet/activity?tab=open"]}><History /></MemoryRouter>);
    expect(screen.queryByRole("button", { name: "Export CSV" })).toBeNull();
    if (state === "failed") expect(screen.getByRole("alert")).toBeVisible();
  });
});

describe("collection evidence in Sends to wallet", () => {
  const source = withdrawalFixture.data.venueWithdrawals.nodes[0];
  const collected = { ...ROWS.allWithdrawals[0], status: "CLAIMED", snapshot_id: 12, index: 0,
    asset: { ticker: "Coin", id: source.asset, decimal: 6 }, amountText: "9007199254740993.000001", amount: 1 };
  const history = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const start = () => render(<QueryClientProvider client={history}><MemoryRouter initialEntries={["/wallet/activity?tab=withdrawals"]}><History /></MemoryRouter></QueryClientProvider>);
  const button = () => screen.getByRole("button", { name: "Check collection record" });
  beforeEach(() => {
    historySource = { state: "ready", url: "/history-index" };
    wallet.main = source.account;
    lists = { ...ROWS, allWithdrawals: [collected, { ...collected, index: 1, status: "PENDING" },
      { ...collected, index: undefined }, { ...collected, index: 2, amountText: undefined },
      { ...collected, index: 3, amountText: "0.0000001" }, { ...collected, index: 4, asset: { id: source.asset, ticker: "Coin" } }] };
  });
  afterEach(() => {
    history.clear();
    wallet.main = "5Main";
    wallet.trade = "5Trade";
    historySource = { state: "none" };
    vi.unstubAllGlobals();
  });
  function serve(results: unknown[]) {
    const accountQueries = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      const { query, variables } = JSON.parse(init.body);
      if (!query.includes("venueWithdrawals")) return new Response(JSON.stringify(healthFixture));
      accountQueries(variables);
      return new Response(JSON.stringify(results.shift()));
    }));
    return accountQueries;
  }
  it("links a checked collection to its network record using the actual block and withdrawal reference", async () => {
    serve([{ data: { ...healthFixture.data, venueWithdrawals: { ...withdrawalFixture.data.venueWithdrawals,
      nodes: [{ ...source, amount: "9007199254740993000001" }] } } }]);
    start();
    expect(screen.queryByRole("link", { name: "View network record" })).toBeNull();
    await userEvent.click(button());
    const link = await screen.findByRole("link", { name: "View network record" });
    expect(link).toHaveAttribute("href", `/wallet/activity/record/${healthFixture.data._metadata.genesisHash}/0/VenueSettlement/withdrawal/4826/12-0`);
    expect.soft(link).toHaveClass("text-text", "underline", "trade-focus");
  });
  it("checks only the chosen collected row and displays its dated collection record with exact units", async () => {
    const calls = serve([{ data: { ...healthFixture.data, venueWithdrawals: { ...withdrawalFixture.data.venueWithdrawals,
      nodes: [{ ...source, amount: "9007199254740993000001" }] } } }]);
    const view = start();
    expect(button()).toBeVisible();
    expect(calls).not.toHaveBeenCalled();
    await userEvent.click(button());
    const date = await screen.findByText("2026-11-18 10:01:24 UTC");
    expect(date).toHaveAttribute("datetime", "2026-11-18T10:01:24.000Z");
    expect(screen.getByText("Collected at")).toBeVisible();
    expect(screen.getByText("Network height 4826")).toBeVisible();
    expect(screen.getByText(source.extrinsicHash)).toBeVisible();
    expect(calls.mock.calls).toEqual([[{ account: source.account, snapshotId: "12", index: 0 }]]);
    expect(screen.getAllByText(/^Send reference 12-0$/)).toHaveLength(1);
    wallet.main = "0x" + "11".repeat(32);
    view.rerender(<QueryClientProvider client={history}><MemoryRouter><History /></MemoryRouter></QueryClientProvider>);
    expect(screen.queryByText(source.extrinsicHash)).toBeNull();
  });
  it("shows indexed evidence on a single checked send and returns to the observed status when the lookup fails", async () => {
    lists = { ...ROWS, allWithdrawals: [collected] };
    serve([collectionResult, { errors: [{ message: "gone" }] }]);
    start();
    await userEvent.click(button());
    const indexed = "We found a record. Open it to check where the coins went.";
    expect(await screen.findByText(indexed)).toBeVisible();
    const [header, row] = await downloadHistoryCsv();
    expect(row.split(",")[header.split(",").indexOf("Status")]).toBe(indexed);
    await userEvent.click(button());
    expect(await screen.findByText("Could not check this record. Try again.")).toBeVisible();
    expect(screen.queryByText(indexed)).toBeNull();
    expect(screen.getByText("A collection was seen. The wallet payment still needs a check.")).toBeVisible();
  });

  it("keeps the collected row through an empty lookup and a failed retry", async () => {
    serve([{ data: { ...healthFixture.data, venueWithdrawals: { nodes: [], pageInfo: { endCursor: null, hasNextPage: false } } } },
      { errors: [{ message: "offline" }] }]);
    start();
    await userEvent.click(button());
    expect(await screen.findByText("No matching record in this read.")).toBeVisible();
    await userEvent.click(button());
    expect(await screen.findByText("Could not check this record. Try again.")).toBeVisible();
    expect(screen.queryByText("No matching record in this read.")).toBeNull();
    expect(screen.getByText("Send reference 12-0")).toBeVisible();
  });
  const collectionTime = "2026-11-18T10:01:24.000Z";
  const collectionResult = { data: { ...healthFixture.data, venueWithdrawals: { ...withdrawalFixture.data.venueWithdrawals,
    nodes: [{ ...source, amount: "9007199254740993000001" }] } } };

  async function exportedDates() {
    const [header, ...rows] = await downloadHistoryCsv();
    const columns = header.split(",");
    return rows.map(row => ["Send reference", "Date (UTC)", "Collected at (UTC)"].map(name => row.split(",")[columns.indexOf(name)]));
  }

  async function applyDay(instant: Date) {
    const day = format(instant, "yyyy-MM-dd");
    for (const label of ["From (local date)", "Through (local date)"]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: day } });
    }
    await userEvent.click(screen.getByRole("button", { name: "Apply dates" }));
  }

  it("uses a checked date for undated sends in newest-first order, date ranges and CSV", async () => {
    const older = { ...collected, index: 1, status: "PENDING", timestamp: new Date("2026-11-15T10:00:00Z") };
    lists = { ...ROWS, allWithdrawals: [older, collected] };
    const calls = serve([collectionResult]);
    start();
    await userEvent.click(button());
    await screen.findByText("Collected at");
    expect(screen.queryByText("Date not known")).toBeNull();
    expect(screen.getAllByText(/^Send reference 12-/).map(el => el.textContent)).toEqual(["Send reference 12-0", "Send reference 12-1"]);
    expect(await exportedDates()).toEqual([["12-0", collectionTime, collectionTime], ["12-1", older.timestamp.toISOString(), ""]]);
    await applyDay(new Date(collectionTime));
    expect(screen.getByText("Send reference 12-0")).toBeVisible();
    expect(screen.queryByText("Some records had no date and were left out of this range.")).toBeNull();
    expect(await exportedDates()).toEqual([["12-0", collectionTime, collectionTime]]);
    await applyDay(older.timestamp);
    expect(screen.queryByText("Send reference 12-0")).toBeNull();
    expect(await exportedDates()).toEqual([["12-1", older.timestamp.toISOString(), ""]]);
    await applyDay(new Date(collectionTime));
    expect(screen.getByText("Send reference 12-0")).toBeVisible();
    expect(calls).toHaveBeenCalledTimes(1);
  });

  it("keeps the original send date when a separate collection date is known", async () => {
    const timestamp = new Date("2026-11-16T10:00:00Z");
    lists = { ...ROWS, allWithdrawals: [{ ...collected, timestamp }] };
    serve([collectionResult]);
    start();
    await userEvent.click(button());
    await screen.findByText("Collected at");
    await applyDay(timestamp);
    expect(await exportedDates()).toEqual([["12-0", timestamp.toISOString(), collectionTime]]);
    await applyDay(new Date(collectionTime));
    expect(screen.getByText("No records in this read match these dates.")).toBeVisible();
  });

  it("clears the date after a failed recheck and isolates it across funding wallets", async () => {
    lists = { ...ROWS, allWithdrawals: [collected] };
    serve([collectionResult, { errors: [{ message: "unavailable" }] }, collectionResult]);
    const view = start();
    await userEvent.click(button());
    await screen.findByText("Collected at");
    await userEvent.click(button());
    await screen.findByText("Could not check this record. Try again.");
    expect(await exportedDates()).toEqual([["12-0", "", ""]]);
    expect(screen.getByText("Date not known")).toBeVisible();
    await userEvent.click(button());
    await screen.findByText("Collected at");
    wallet.main = "0x" + "22".repeat(32);
    view.rerender(<QueryClientProvider client={history}><MemoryRouter><History /></MemoryRouter></QueryClientProvider>);
    expect(await exportedDates()).toEqual([["12-0", "", ""]]);
  });

  it("keeps the same check button when the checked row moves above a dated send", async () => {
    lists = { ...ROWS, allWithdrawals: [{ ...collected, index: 1, status: "PENDING", timestamp: new Date("2020-01-01") }, collected] };
    serve([collectionResult]);
    start();
    const action = button();
    await userEvent.click(action);
    await screen.findByText("Collected at");
    expect(button()).toBe(action);
  });

  it("treats a damaged send date as unknown until a collection date is verified", async () => {
    lists = { ...ROWS, allWithdrawals: [{ ...collected, timestamp: "broken" }] };
    serve([collectionResult]);
    start();
    expect(screen.getByText("Date not known")).toBeVisible();
    await userEvent.click(button());
    await screen.findByText("Collected at");
    expect(await exportedDates()).toEqual([["12-0", collectionTime, collectionTime]]);
  });

  it("loads older collected sends and combines an exact overlap with the recent list once", async () => {
    const pending = { ...collected, index: 1, status: "PENDING" };
    lists = { ...ROWS, allWithdrawals: [pending, collected] };
    const older = { ...source, id: "10-0", snapshotId: "10", blockNumber: "4500",
      timestamp: "2026-11-15T10:00:00Z", amount: "120000001" };
    const accountReads = serve([{ data: { ...healthFixture.data, venueWithdrawals: {
      nodes: [{ ...source, amount: "9007199254740993000001" }, older],
      pageInfo: { endCursor: "last", hasNextPage: false },
    } } }]);
    start();
    expect(accountReads).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Load collected sends" }));
    expect(await screen.findByText("Send reference 10-0")).toBeVisible();
    expect(screen.getAllByText("Send reference 12-0")).toHaveLength(1);
    expect(screen.getByText("Send reference 12-1")).toBeVisible();
    expect(await exportedDates()).toEqual([
      ["12-0", collectionTime, collectionTime],
      ["10-0", "2026-11-15T10:00:00.000Z", "2026-11-15T10:00:00.000Z"],
      ["12-1", "", ""],
    ]);
    const [header, ...records] = await downloadHistoryCsv();
    const index = header.split(",").indexOf("Amount");
    expect(records[1].split(",")[index]).toBe("120.000001");
  });

  const loadCollections = () => screen.getByRole("button", { name: "Load collected sends" });
  const pageOf = (nodes: unknown[], endCursor: string | null, hasNextPage = false) => ({
    data: { ...healthFixture.data, venueWithdrawals: { nodes, pageInfo: { endCursor, hasNextPage } } },
  });
  const combinedCoverage = "Recent sends and collected sends read so far.";

  it("reads older records with an empty gateway list and keeps unknown coins in exact smallest units", async () => {
    lists = { ...ROWS, allWithdrawals: [] };
    const id = "9007199254740993-0";
    serve([pageOf([{ ...source, id, snapshotId: "9007199254740993", amount: "9007199254740993000001" }], "last")]);
    start();
    await userEvent.click(loadCollections());
    expect(await screen.findByText("Send reference " + id)).toBeVisible();
    expect(screen.getByText("9007199254740993000001 smallest units")).toBeVisible();
    expect(screen.getByText("Network height 4826")).toBeVisible();
    expect(screen.getByText(source.extrinsicHash)).toBeVisible();
    const [header, row] = await downloadHistoryCsv();
    const fields = header.replace(/^\uFEFF/, "").split(",");
    expect(["Asset","Amount","Amount in the coin's smallest units","Rows shown","Last read (UTC)"].map(name => row.split(",")[fields.indexOf(name)]))
      .toEqual([source.asset, "", "9007199254740993000001", combinedCoverage, ""]);
  });

  it("keeps the gateway error visible beside independently recovered collection records", async () => {
    transferReads.isWithdrawError = true;
    serve([pageOf([source], "last")]);
    start();
    await userEvent.click(loadCollections());
    expect(await screen.findByText("Send reference 12-0")).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load.");
  });

  it("keeps previous pages visible when reading more fails and retries the same cursor", async () => {
    lists = { ...ROWS, allWithdrawals: [] };
    const second = { ...source, id: "13-1", snapshotId: "13", index: 1, blockNumber: "4820" };
    const calls = serve([pageOf([source], "first", true), { errors: [{ message: "unavailable" }] }, pageOf([second], "last")]);
    start();
    await userEvent.click(loadCollections());
    expect(await screen.findByText("There are more sends to read.")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Load more collected sends" }));
    expect(await screen.findByText("Could not read these sends. Try again.")).toBeVisible();
    expect(screen.getByText("Send reference 12-0")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Load more collected sends" }));
    expect(await screen.findByText("Send reference 13-1")).toBeVisible();
    expect(calls.mock.calls.map(([vars]) => vars.after)).toEqual([null, "first", "first"]);
  });

  it("keeps a mismatched overlap unverified and shows why the records could not be combined", async () => {
    lists = { ...ROWS, allWithdrawals: [collected] };
    serve([pageOf([source], "last")]);
    start();
    await userEvent.click(loadCollections());
    expect(await screen.findByText("The send records do not match.")).toBeVisible();
    expect(screen.getAllByText("Send reference 12-0")).toHaveLength(1);
    expect(await exportedDates()).toEqual([["12-0", "", ""]]);
  });

  it("keeps an empty history read distinct from a failure and drops the result on wallet change", async () => {
    lists = { ...ROWS, allWithdrawals: [collected] };
    serve([pageOf([], null)]);
    const view = start();
    await userEvent.click(loadCollections());
    expect(await screen.findByText("No collection records in this read.")).toBeVisible();
    wallet.main = "0x" + "22".repeat(32);
    view.rerender(<QueryClientProvider client={history}><MemoryRouter><History /></MemoryRouter></QueryClientProvider>);
    expect(screen.queryByText("No collection records in this read.")).toBeNull();
  });
  it("keeps wallet receipt unconfirmed in History and CSV for a live marker or an indexed collection", async () => {
    lists = { ...ROWS, allWithdrawals: [collected] };
    serve([collectionResult]);
    start();
    const observed = "A collection was seen. The wallet payment still needs a check.";
    const indexed = "We found a record. Open it to check where the coins went.";
    expect(screen.getByText(observed)).toBeVisible();
    expect(screen.queryByRole("button", { name: COLLECT.collectYourself })).toBeNull();
    let [header, row] = await downloadHistoryCsv();
    expect(row.split(",")[header.split(",").indexOf("Status")]).toBe(observed);
    await userEvent.click(loadCollections());
    await screen.findByText("Network height 4826");
    expect(screen.getByText(indexed)).toBeVisible();
    expect(screen.getByRole("link", { name: "View network record" })).toBeVisible();
    [header, row] = await downloadHistoryCsv();
    expect(row.split(",")[header.split(",").indexOf("Status")]).toBe(indexed);
    expect(screen.queryByText("Your coins are in your wallet.")).toBeNull();
  });

  it("removes a confirmed collected leaf from the claim action", async () => {
    lists = { ...ROWS, allWithdrawals: [{ ...collected, status: "READY" }] };
    serve([collectionResult]);
    start();
    expect(screen.getByRole("button", { name: COLLECT.collectYourself })).toBeVisible();
    await userEvent.click(loadCollections());
    await screen.findByText("Network height 4826");
    expect(screen.queryByRole("button", { name: COLLECT.collectYourself })).toBeNull();
    expect(await exportedDates()).toEqual([["12-0", collectionTime, collectionTime]]);
  });
  it("can read collected sends with just the funding wallet and reports the limited coverage in CSV", async () => {
    wallet.trade = "";
    serve([pageOf([source], "last")]);
    try {
      start();
      expect(screen.getByRole("link", { name: "This device" })).toBeVisible();
      await userEvent.click(loadCollections());
      expect(await screen.findByText("Network height 4826")).toBeVisible();
      const [header, row] = await downloadHistoryCsv();
      expect(row.split(",")[header.split(",").indexOf("Rows shown")]).toBe("Collected sends read so far. Could not read the recent sends.");
    } finally { wallet.trade = "5Trade"; }
  });

  it("keeps both recent entries unverified when their send reference is ambiguous", async () => {
    lists = { ...ROWS, allWithdrawals: [collected, { ...collected, amountText: "2" }] };
    serve([collectionResult]);
    start();
    await userEvent.click(loadCollections());
    expect(await screen.findByText("The send records do not match.")).toBeVisible();
    expect(await exportedDates()).toEqual([["12-0", "", ""], ["12-0", "", ""]]);
  });

  it("records a failed first attempt in the export of the recent list", async () => {
    lists = { ...ROWS, allWithdrawals: [collected] };
    serve([{ errors: [{ message: "offline" }] }]);
    start();
    await userEvent.click(loadCollections());
    await screen.findByText("Could not read these sends. Try again.");
    const [header, row] = await downloadHistoryCsv();
    expect(row.split(",")[header.split(",").indexOf("Rows shown")]).toContain("Could not read these sends. Try again.");
    expect(screen.queryByText("No collection records in this read.")).toBeNull();
  });

  it("refuses an overlap when coin scales conflict across the source rows", async () => {
    lists = { ...ROWS, allWithdrawals: [ { ...collected, amountText: "120", asset: { ...collected.asset, decimal: 8 } },
      { ...collected, index: 1, status: "PENDING", amountText: "2" }] };
    serve([pageOf([source], "last")]);
    start();
    await userEvent.click(loadCollections());
    await screen.findByText(combinedCoverage);
    expect(screen.getByText("The send records do not match.")).toBeVisible();
    expect(screen.queryByText("Network height 4826")).toBeNull();
  });

  it("stops on a previously used cursor across three pages and retains the two good pages", async () => {
    lists = { ...ROWS, allWithdrawals: [] };
    const event = (n: number) => ({ ...source, id: n + "-0", snapshotId: String(n), blockNumber: String(4800 + n) });
    serve([pageOf([event(12)], "a", true), pageOf([event(11)], "b", true), pageOf([event(10)], "a")]);
    start();
    await userEvent.click(loadCollections());
    await screen.findByText("Send reference 12-0");
    const more = () => screen.getByRole("button", { name: "Load more collected sends" });
    await userEvent.click(more());
    await screen.findByText("Send reference 11-0");
    await userEvent.click(more());
    expect(await screen.findByText("Could not read these sends. Try again.")).toBeVisible();
    expect(screen.queryByText("Send reference 10-0")).toBeNull();
    expect(screen.getByText("Send reference 12-0")).toBeVisible();
  });

  it("rejects a matching amount for a different coin", async () => {
    lists = { ...ROWS, allWithdrawals: [{ ...collected, amountText: "120" }] };
    serve([pageOf([{ ...source, asset: "local:2" }], "last")]);
    start();
    await userEvent.click(loadCollections());
    await screen.findByText(combinedCoverage);
    expect(screen.getByText("The send records do not match.")).toBeVisible();
    expect(screen.queryByText("Network height 4826")).toBeNull();
  });

  it("withholds conflicting collection records that repeat a leaf ID in the source", async () => {
    lists = { ...ROWS, allWithdrawals: [] };
    serve([pageOf([source, { ...source, amount: "99" }], "last")]);
    start();
    await userEvent.click(loadCollections());
    await screen.findByText(combinedCoverage);
    expect(screen.getByText("The send records do not match.")).toBeVisible();
    expect(screen.queryByText("Send reference 12-0")).toBeNull();
  });

  it("reads all collection pages for the applied dates and exports the matching rows with coverage", async () => {
    lists = { ...ROWS, allWithdrawals: [] };
    const event = (n: number, timestamp: string) => ({ ...source, id: n + "-0", snapshotId: String(n),
      blockNumber: String(4800 + n), timestamp });
    const onDay = event(11, collectionTime);
    const accountReads = serve([
      pageOf([event(12, "2026-12-01T10:00:00Z")], "p1", true),
      pageOf([onDay], "p2", true),
      pageOf([event(10, "2026-11-01T10:00:00Z")], "p3"),
    ]);
    start();
    await applyDay(new Date(collectionTime));
    expect(accountReads).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Read all collected sends for these dates" }));
    expect(await screen.findByText("All collection pages from this source were read.")).toBeVisible();
    expect(await exportedDates()).toEqual([["11-0", collectionTime, collectionTime]]);
    const [header, row] = await downloadHistoryCsv();
    expect(row.split(",")[header.split(",").indexOf("Rows shown")]).toContain("All collection pages from this source were read.");
    expect(accountReads.mock.calls.map(([args]) => args.after)).toEqual([null, "p1", "p2"]);
  });

  it("shows and exports the age and height gap for the chosen dates", async () => {
    lists = { ...ROWS, allWithdrawals: [] };
    const last = pageOf([source], "last");
    serve([{ data: { ...last.data, _metadata: { ...healthFixture.data._metadata,
      lastProcessedHeight: "9007199254740993", targetHeight: "9007199254740998" } } }]);
    start();
    await applyDay(new Date(collectionTime));
    await userEvent.click(screen.getByRole("button", { name: "Read all collected sends for these dates" }));
    await screen.findByText("All collection pages from this source were read.");
    expect(screen.getByText("The index was 5 behind its target height.")).toBeVisible();
    const label = screen.getByText("Last read from the index");
    expect(label.parentElement).toHaveTextContent("Less than a minute ago");
    const indexTime = label.nextElementSibling?.getAttribute("datetime");
    expect(indexTime).toMatch(/^\d{4}-/);
    const [header, row] = await downloadHistoryCsv();
    const fields = header.split(",");
    expect(["Index last read (UTC)", "Index height", "Index target height", "Index height gap", "Last read (UTC)"]
      .map(label => row.split(",")[fields.indexOf(label)])).toEqual([indexTime, "9007199254740993", "9007199254740998", "5", ""]);
  });

  const allPages = () => screen.getByRole("button", { name: "Read all collected sends for these dates" });
  const readComplete = "All collection pages from this source were read.";
  const eventAt = (n: number) => ({ ...source, id: n + "-0", snapshotId: String(n),
    blockNumber: String(4800 + n), timestamp: collectionTime });

  it("keeps collection page coverage when clearing dates and removes it on wallet change", async () => {
    lists = { ...ROWS, allWithdrawals: [] };
    serve([pageOf([eventAt(10)], "one")]);
    const view = start();
    await applyDay(new Date(collectionTime));
    await userEvent.click(allPages());
    await screen.findByText(readComplete);
    const readTime = screen.getByText("Last read from the index").nextElementSibling?.getAttribute("datetime");
    await userEvent.click(screen.getByRole("button", { name: "Show all dates" }));
    expect(screen.getByText("The index was 2 behind its target height.")).toBeVisible();
    const [header, row] = await downloadHistoryCsv();
    expect(row.split(",")[header.split(",").indexOf("Index last read (UTC)")]).toBe(readTime);
    wallet.main = "0x" + "22".repeat(32);
    view.rerender(<QueryClientProvider client={history}><MemoryRouter><History /></MemoryRouter></QueryClientProvider>);
    expect(screen.queryByText("Last read from the index")).toBeNull();
    expect(screen.queryByText("The index was 2 behind its target height.")).toBeNull();
  });

  it("shows that older cached collection pages have unknown coverage until the next successful read", async () => {
    lists = { ...ROWS, allWithdrawals: [] };
    const page = pageOf([eventAt(10)], "one");
    serve([page, page]);
    start();
    await applyDay(new Date(collectionTime));
    await userEvent.click(allPages());
    await screen.findByText(readComplete);
    const key = ["account-collection-pages", "/history-index", healthFixture.data._metadata.genesisHash, source.account];
    type Cached = { pages: { source?: unknown; readAt?: number }[] };
    act(() => {
      history.setQueryData<Cached>(key, prior => prior && { ...prior,
        pages: prior.pages.map(({ source, readAt, ...old }) => old) });
    });
    expect(await screen.findByText("The index's read time and heights are unknown.")).toBeVisible();
    expect(screen.queryByText("Last read from the index")).toBeNull();
    const [header, row] = await downloadHistoryCsv();
    expect(["Index last read (UTC)", "Index height", "Index target height", "Index height gap"]
      .map(name => row.split(",")[header.split(",").indexOf(name)])).toEqual(["", "", "", ""]);
    expect(screen.getByText("Send reference 10-0")).toBeVisible();
    await userEvent.click(loadCollections());
    expect(await screen.findByText("The index was 2 behind its target height.")).toBeVisible();
    expect(screen.queryByText("The index's read time and heights are unknown.")).toBeNull();
  });

  it.each(["unset", "failed"])("exports only the measured recent sends window for dated transfers with a %s index", async mode => {
    const day = new Date("2026-11-18T12:00:00Z");
    const earlier = new Date("2026-11-14T12:00:00Z"), later = new Date("2026-11-21T12:00:00Z");
    const time = Date.parse("2026-11-22T13:00:00.123Z");
    lists = { ...ROWS, allWithdrawals: [{ ...collected, timestamp: earlier }, { ...collected, timestamp: later }, { ...collected, timestamp: new Date(NaN) }] };
    transferReads.withdrawCheckedAt = time;
    serve([{ errors: [{ message: "offline" }] }]);
    if (mode === "unset") historySource = { state: "none" };
    start();
    const name = "Save recent read details";
    expect(screen.queryByRole("button", { name })).toBeNull();
    await applyDay(day);
    if (mode === "failed") {
      expect(screen.queryByRole("button", { name })).toBeNull();
      await userEvent.click(allPages());
      await screen.findByText("Could not read these sends. Try again.");
    }
    await expectRecentTransferDetails("Sends to wallet", source.account, mode, day, time, earlier, later);
  });

  it("offers an empty recent send report only while the selected wallet has a measured zero", async () => {
    historySource = { state: "none" };
    lists = { ...ROWS, allWithdrawals: [] };
    transferReads.withdrawCheckedAt = 0;
    const view = start();
    const update = () => view.rerender(<QueryClientProvider client={history}><MemoryRouter><History /></MemoryRouter></QueryClientProvider>);
    await applyDay(new Date(collectionTime));
    const name = "Save recent read details";
    expect((await downloadHistoryCsv(name))[1]).toContain("1970-01-01T00:00:00.000Z");
    for (const time of [undefined, NaN, Infinity]) {
      transferReads.withdrawCheckedAt = time;
      update();
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
    transferReads.withdrawCheckedAt = 0;
    transferReads.isWithdrawError = true;
    update();
    expect(screen.queryByRole("button", { name })).toBeNull();
    transferReads.isWithdrawError = false;
    transferReads.isWithdrawLoading = true;
    update();
    expect(screen.queryByRole("button", { name })).toBeNull();
    transferReads.isWithdrawLoading = false;
    lists = { ...ROWS, allWithdrawals: [{ ...collected, timestamp: new Date(collectionTime) }] };
    update();
    expect(screen.queryByRole("button", { name })).toBeNull();
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeVisible();
  });

  it.each(["recent read failed", "device key unavailable"])("saves index-only send coverage after all pages when %s", async reason => {
    lists = { ...ROWS, allWithdrawals: [] };
    transferReads.withdrawCheckedAt = Date.now();
    if (reason === "recent read failed") transferReads.isWithdrawError = true;
    else wallet.trade = "";
    serve([pageOf([], null)]);
    start();
    const day = new Date(collectionTime);
    await applyDay(day);
    expect(screen.queryByRole("button", { name: "Save index read details" })).toBeNull();
    await userEvent.click(allPages());
    await screen.findByText(readComplete);
    await expectIndexTransferDetails("Sends to wallet", source.account, day);
    expect(screen.queryByRole("button", { name: "Save details for these dates" })).toBeNull();
  });

  it("replaces index-only send details when the recent list recovers or the dates change", async () => {
    lists = { ...ROWS, allWithdrawals: [] };
    transferReads.isWithdrawLoading = true;
    const day = new Date(collectionTime);
    const earlier = { ...eventAt(10), timestamp: "2026-11-10T09:54:00Z" };
    serve([pageOf([earlier], "last")]);
    const view = start();
    const update = () => view.rerender(<QueryClientProvider client={history}><MemoryRouter><History /></MemoryRouter></QueryClientProvider>);
    await applyDay(day);
    await userEvent.click(allPages());
    await screen.findByText(readComplete);
    const label = "Save index read details";
    expect(await screen.findByRole("button", { name: label })).toBeVisible();
    expect(screen.getByText("No dated transfers matched in the index.")).toBeVisible();
    expect(screen.getByText("The full count is unknown.")).toBeVisible();
    await applyDay(new Date(earlier.timestamp));
    expect(screen.queryByRole("button", { name: label })).toBeNull();
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeVisible();
    await applyDay(day);
    transferReads.isWithdrawLoading = false;
    transferReads.withdrawCheckedAt = 0;
    update();
    expect(screen.queryByRole("button", { name: label })).toBeNull();
    expect(screen.getByRole("button", { name: "Save details for these dates" })).toBeVisible();
    transferReads.isWithdrawError = true;
    update();
    wallet.main = "0x" + "ab".repeat(32);
    update();
    expect(screen.queryByRole("button", { name: label })).toBeNull();
  });

  it("requires a valid observed page time for an index-only zero and accepts the epoch", async () => {
    lists = { ...ROWS, allWithdrawals: [] };
    transferReads.isWithdrawError = true;
    serve([pageOf([], null)]);
    start();
    await applyDay(new Date(collectionTime));
    await userEvent.click(allPages());
    const name = "Save index read details";
    await screen.findByRole("button", { name });
    const key = ["account-collection-pages", "/history-index", healthFixture.data._metadata.genesisHash, source.account];
    type Cached = { pages: { readAt?: number }[] };
    const time = (readAt?: number) => act(() => {
      history.setQueryData<Cached>(key, old => old && { ...old, pages: old.pages.map(page => ({ ...page, readAt })) });
    });
    for (const bad of [undefined, NaN, Infinity]) {
      time(bad);
      await waitFor(() => expect(screen.queryByRole("button", { name })).toBeNull());
      expect(screen.getByText("A read time is missing for this range.")).toBeVisible();
    }
    time(0);
    await screen.findByRole("button", { name });
    expect((await downloadHistoryCsv(name))[1]).toContain("1970-01-01T00:00:00.000Z");
  });

  it("withholds the index-only send report while its new read waits for a connection", async () => {
    lists = { ...ROWS, allWithdrawals: [] };
    transferReads.isWithdrawError = true;
    serve([pageOf([], null), pageOf([], null)]);
    start();
    await applyDay(new Date(collectionTime));
    await userEvent.click(allPages());
    const name = "Save index read details";
    await screen.findByRole("button", { name });
    const online = onlineManager.isOnline();
    const key = ["account-collection-pages", "/history-index", healthFixture.data._metadata.genesisHash, source.account];
    try {
      onlineManager.setOnline(false);
      await userEvent.click(loadCollections());
      await waitFor(() => expect(history.getQueryState(key)?.fetchStatus).toBe("paused"));
      await waitFor(() => expect(screen.queryByRole("button", { name })).toBeNull());
      expect(screen.getByText("Waiting for a connection to read the index.")).toBeVisible();
      await act(async () => onlineManager.setOnline(true));
      expect(await screen.findByRole("button", { name })).toBeVisible();
      expect(screen.queryByText("Waiting for a connection to read the index.")).toBeNull();
    } finally { onlineManager.setOnline(online); }
  });

  it("downloads coverage for a completed empty collected-send date range without creating a transfer", async () => {
    lists = { ...ROWS, allWithdrawals: [] };
    const timestamp = "2026-11-18T10:45:00.456Z";
    transferReads.withdrawCheckedAt = Date.parse(timestamp);
    serve([pageOf([], null)]);
    start();
    const day = new Date(collectionTime);
    await applyDay(day);
    const name = "Save details for these dates";
    expect(screen.queryByRole("button", { name })).toBeNull();
    await userEvent.click(allPages());
    await screen.findByText(readComplete);
    const checked = screen.getByText("Last read from the index").nextElementSibling?.getAttribute("datetime");
    const [header, line, ...extra] = await downloadHistoryCsv(name);
    expect(extra).toHaveLength(0);
    const field = (name: string) => line.split(",")[header.split(",").indexOf(name)];
    const startOfDay = new Date(day); startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(day); endOfDay.setHours(23, 59, 59, 999);
    expect([field("Range start (UTC)"), field("Range end (UTC)"), field("Matching transfers")])
      .toEqual([startOfDay.toISOString(), endOfDay.toISOString(), "0"]);
    expect([field("Last read (UTC)"), field("Index last read (UTC)"), field("Index height"), field("Index height gap")])
      .toEqual([timestamp, checked, "4840", "2"]);
    expect(field("Rows shown")).toContain(readComplete);
    expect([field("Transfer list"), field("Wallet for this file"), field("Network genesis hash"), field("Index target height")])
      .toEqual(["Sends to wallet", source.account, healthFixture.data._metadata.genesisHash, "4842"]);
    expect(header.split(",")).not.toContain("Amount");
    expect(screen.queryByRole("button", { name: "Export CSV" })).toBeNull();
  });

  it("requires a successful recent send read and page observation before saving a zero match", async () => {
    const name = "Save details for these dates";
    const missing = "A read time is missing for this range.";
    lists = { ...ROWS, allWithdrawals: [] };
    transferReads.withdrawCheckedAt = undefined;
    serve([pageOf([], null), pageOf([], null)]);
    const view = start();
    const update = () => view.rerender(<QueryClientProvider client={history}><MemoryRouter><History /></MemoryRouter></QueryClientProvider>);
    await applyDay(new Date(collectionTime));
    await userEvent.click(allPages());
    await screen.findByText(readComplete);
    expect(screen.queryByRole("button", { name })).toBeNull();
    expect(screen.getByText(missing)).toBeVisible();
    transferReads.withdrawCheckedAt = Date.now();
    update();
    expect(screen.getByRole("button", { name })).toBeVisible();
    transferReads.isWithdrawError = true;
    update();
    expect(screen.getByRole("alert")).toBeVisible();
    expect(screen.queryByRole("button", { name })).toBeNull();
    expect(screen.queryByText("No records in this read match these dates.")).toBeNull();
    transferReads.isWithdrawError = false;
    update();
    const key = ["account-collection-pages", "/history-index", healthFixture.data._metadata.genesisHash, source.account];
    type Cached = { pages: { readAt?: number }[] };
    act(() => { history.setQueryData<Cached>(key, old => old && { ...old, pages: old.pages.map(page => ({ ...page, readAt: undefined })) }); });
    expect(await screen.findByText(missing)).toBeVisible();
    expect(screen.queryByRole("button", { name })).toBeNull();
    await userEvent.click(loadCollections());
    expect(await screen.findByRole("button", { name })).toBeVisible();
    wallet.main = "0x" + "22".repeat(32);
    update();
    expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("keeps undated sends outside the zero count, discloses them and switches back to transfer rows", async () => {
    lists = { ...ROWS, allWithdrawals: [collected] };
    transferReads.withdrawCheckedAt = Date.now();
    const older = { ...eventAt(10), timestamp: "2026-11-10T10:00:00Z" };
    serve([pageOf([older], "last")]);
    start();
    await applyDay(new Date(collectionTime));
    await userEvent.click(allPages());
    await screen.findByText(readComplete);
    const name = "Save details for these dates";
    const [head, row] = await downloadHistoryCsv(name);
    const cells = row.split(",");
    expect(cells[head.split(",").indexOf("Matching transfers")]).toBe("0");
    expect(cells[head.split(",").indexOf("Rows shown")]).toContain("Some records had no date and were left out of this range.");
    await applyDay(new Date(older.timestamp));
    expect(screen.queryByRole("button", { name })).toBeNull();
    expect((await downloadHistoryCsv())[1]).toContain("10-0");
    await userEvent.click(screen.getByRole("button", { name: "Show all dates" }));
    expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("preserves partial collection coverage and read age across a failed next page and cache update", async () => {
    lists = { ...ROWS, allWithdrawals: [] };
    transferReads.withdrawCheckedAt = Date.parse("2026-12-11T09:00:00Z");
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-11T10:00:00Z"));
    try {
      const done = pageOf([], null);
      serve([pageOf([eventAt(10)], "one", true), { errors: [{ message: "offline" }] },
        { data: { ...done.data, _metadata: { ...healthFixture.data._metadata, lastProcessedHeight: "5000", targetHeight: "5000" } } }]);
      start();
      await applyDay(new Date(collectionTime));
      await userEvent.click(loadCollections());
      await screen.findByText("There are more sends to read.");
      const label = () => screen.getByText("Last read from the index");
      expect(label().nextElementSibling).toHaveAttribute("datetime", "2026-12-11T10:00:00.000Z");
      clock.mockReturnValue(Date.parse("2026-12-11T10:03:00Z"));
      // A cache write can change the query timestamp without reading another page.
      const key = ["account-collection-pages", "/history-index", healthFixture.data._metadata.genesisHash, source.account];
      expect(history.getQueryData(key)).toBeDefined();
      act(() => { history.setQueryData(key, (prior: unknown) => prior); });
      await userEvent.click(allPages());
      await screen.findByText("Could not read these sends. Try again.");
      expect(label().nextElementSibling).toHaveAttribute("datetime", "2026-12-11T10:00:00.000Z");
      expect(screen.getByText("The index was 2 behind its target height.")).toBeVisible();
      expect(screen.getByText("No dated transfers matched in the recent read.")).toBeVisible();
      const [recentHeader, recentRow] = await downloadHistoryCsv("Save recent read details");
      const fields = recentHeader.split(",");
      const recentCell = (name: string) => {
        expect(fields).toContain(name);
        return recentRow.split(",")[fields.indexOf(name)];
      };
      expect(["Recent matches", "Matching transfers", "Earliest record read (UTC)", "Latest record read (UTC)",
        "Index last read (UTC)", "Index height", "Index target height", "Index height gap"].map(recentCell))
        .toEqual(["0", "", "", "", "", "", "", ""]);
      const [header, partial] = await downloadHistoryCsv();
      const cell = (row: string, name: string) => row.split(",")[header.split(",").indexOf(name)];
      expect(cell(partial, "Index last read (UTC)")).toBe("2026-12-11T10:00:00.000Z");
      expect(cell(partial, "Rows shown")).toContain("Could not read these sends. Try again.");
      await userEvent.click(allPages());
      await screen.findByText(readComplete);
      // The newest records came with the first page, so nothing after it was read.
      expect(label().nextElementSibling).toHaveAttribute("datetime", "2026-12-11T10:00:00.000Z");
      expect(screen.getByText("The index was 2 behind its target height.")).toBeVisible();
      const [, complete] = await downloadHistoryCsv();
      expect(cell(complete, "Index height")).toBe(String(healthFixture.data._metadata.lastProcessedHeight));
      expect(cell(complete, "Index height gap")).toBe("2");
    } finally { clock.mockRestore(); }
  });

  it("resumes a partial read after failure and discloses the partial rows in the CSV", async () => {
    lists = { ...ROWS, allWithdrawals: [] };
    const reads = serve([pageOf([eventAt(12)], "one", true), { errors: [{ message: "offline" }] },
      pageOf([eventAt(11)], "two", true), pageOf([eventAt(10)], "three")]);
    start();
    expect(screen.queryByRole("button", { name: "Read all collected sends for these dates" })).toBeNull();
    await userEvent.click(loadCollections());
    await screen.findByText("Send reference 12-0");
    await applyDay(new Date(collectionTime));
    await userEvent.click(allPages());
    await screen.findByText("Could not read these sends. Try again.");
    expect(screen.queryByText(readComplete)).toBeNull();
    const [header, line] = await downloadHistoryCsv();
    expect(line.split(",")[header.split(",").indexOf("Rows shown")]).toContain("Could not read these sends. Try again.");
    await userEvent.click(allPages());
    await screen.findByText(readComplete);
    expect(await exportedDates()).toHaveLength(3);
    expect(reads.mock.calls.map(([v]) => v.after)).toEqual([null, "one", "one", "two"]);
  });

  it("pauses at the history reader's 20-page budget and continues from the saved cursor", async () => {
    lists = { ...ROWS, allWithdrawals: [] };
    const reads = serve(Array.from({ length: 21 }, (_, k) => pageOf([eventAt(20 - k)], "p" + k, k < 20)));
    start();
    await applyDay(new Date(collectionTime));
    await userEvent.click(allPages());
    await screen.findByText("This read paused. Read again for more sends.");
    expect(screen.queryByText(readComplete)).toBeNull();
    expect(reads).toHaveBeenCalledTimes(20);
    const [header, ...rows] = await downloadHistoryCsv();
    expect(rows).toHaveLength(20);
    expect(rows[0].split(",")[header.split(",").indexOf("Rows shown")]).toContain("There are more sends to read.");
    await userEvent.click(allPages());
    await screen.findByText(readComplete);
    expect(reads).toHaveBeenCalledTimes(21);
    expect(reads.mock.calls[20][0].after).toBe("p19");
  });

  it.each(["stop", "dates", "wallet", "unmount"])("stops reading the old range on %s", async action => {
    lists = { ...ROWS, allWithdrawals: [] };
    const calls = vi.fn();
    let finish!: () => void;
    let signal!: AbortSignal;
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      const { query, variables } = JSON.parse(init.body);
      if (!query.includes("venueWithdrawals")) return new Response(JSON.stringify(healthFixture));
      calls(variables);
      if (!variables.after) return new Response(JSON.stringify(pageOf([eventAt(10)], "one", true)));
      signal = init.signal;
      await new Promise<void>(resolve => { finish = resolve; });
      return new Response(JSON.stringify(pageOf([eventAt(11)], "two", true)));
    }));
    const view = start();
    await applyDay(new Date(collectionTime));
    await userEvent.click(allPages());
    await waitFor(() => expect(calls).toHaveBeenCalledTimes(2));
    if (action === "stop") await userEvent.click(screen.getByRole("button", { name: "Stop reading" }));
    if (action === "dates") await userEvent.click(screen.getByRole("button", { name: "Show all dates" }));
    if (action === "wallet") {
      wallet.main = "0x" + "22".repeat(32);
      view.rerender(<QueryClientProvider client={history}><MemoryRouter><History /></MemoryRouter></QueryClientProvider>);
    }
    if (action === "unmount") view.unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => finish());
    expect(calls).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(readComplete)).toBeNull();
    if (action === "stop") {
      expect(screen.getByText("Send reference 10-0")).toBeVisible();
      expect(allPages()).toBeEnabled();
    }
  });

  it("keeps a conflicted final page from claiming the range is complete", async () => {
    lists = { ...ROWS, allWithdrawals: [collected] };
    serve([pageOf([source], "last")]);
    start();
    await applyDay(new Date(collectionTime));
    await userEvent.click(allPages());
    await screen.findByText("The send records do not match.");
    expect(screen.queryByText(readComplete)).toBeNull();
  });

  it.each(["range", "single page"])("discards an interrupted collection traversal and restarts the %s read after a rebuild", async action => {
    lists = { ...ROWS, allWithdrawals: [] };
    const meta = healthFixture.data._metadata;
    let generation = "first";
    const reads = vi.fn();
    let failRestart = true;
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      const { query, variables } = JSON.parse(init.body);
      const metadata = { ...meta, deployments: { "1": generation } };
      if (!query.includes("venueWithdrawals")) return new Response(JSON.stringify({ data: { _metadata: metadata } }));
      reads(variables.after);
      if (generation === "second" && failRestart) {
        failRestart = false;
        return new Response(JSON.stringify({ errors: [{ message: "unavailable" }] }));
      }
      const body = generation === "first" ? pageOf([eventAt(10)], "old", true) : pageOf([eventAt(12)], "new");
      generation = "second";
      return new Response(JSON.stringify({ data: { ...body.data, _metadata: metadata } }));
    }));
    start();
    await applyDay(new Date(collectionTime));
    await userEvent.click(allPages());
    await screen.findByText("The history source changed. Read the list again.");
    expect(screen.queryByText("Send reference 10-0")).toBeNull();
    expect(screen.queryByText(readComplete)).toBeNull();
    expect(screen.queryByText("Last read from the index")).toBeNull();
    expect(screen.queryByText("The index was 2 behind its target height.")).toBeNull();
    expect(reads.mock.calls).toEqual([[null]]);
    await userEvent.click(action === "range" ? allPages() : loadCollections());
    await screen.findByText("Could not read these sends. Try again.");
    expect(screen.queryByText("Send reference 10-0")).toBeNull();
    await userEvent.click(action === "range" ? allPages() : loadCollections());
    await screen.findByText(readComplete);
    expect(await exportedDates()).toEqual([["12-0", collectionTime, collectionTime]]);
    expect(reads.mock.calls).toEqual([[null], [null], [null]]);
  });
  const farBehind = (nodes: object[]) => { const page = pageOf(nodes, nodes.length ? "last" : null);
    return { data: { ...page.data, _metadata: { ...healthFixture.data._metadata, lastProcessedHeight: "4840", targetHeight: "4846" } } }; };
  it.each([0, 1])("does not call the sends complete while the index is catching up (%i found)", async found => {
    lists = { ...ROWS, allWithdrawals: [] };
    transferReads.withdrawCheckedAt = Date.now();
    serve([farBehind(found ? [source] : [])]);
    start();
    await applyDay(new Date(collectionTime));
    await userEvent.click(allPages());
    expect(await screen.findByText(HISTORY.indexCatchingUp)).toBeVisible();
    expect(screen.queryByText(readComplete)).toBeNull();
    expect(screen.queryByRole("button", { name: "Save details for these dates" })).toBeNull();
    if (found) { const [header, row] = await downloadHistoryCsv();
      expect(row.split(",")[header.split(",").indexOf("Rows shown")]).toContain(HISTORY.indexCatchingUp); }
  });
  it("reads the exchange again when a send it lists as pending can already be collected", async () => {
    const { snapshot_id, index, ...pending } = collected;
    lists = { ...ROWS, allWithdrawals: [{ ...pending, status: "PENDING" }] };
    transferReads.withdrawCheckedAt = Date.now() - 20_000;
    const again = vi.spyOn(history, "invalidateQueries");
    serve([collectionResult]);
    const view = start();
    await userEvent.click(loadCollections());
    expect(await screen.findByText(HISTORY.sendMaybeTwice)).toBeVisible();
    expect(again).toHaveBeenCalledTimes(1);
    expect(again).toHaveBeenCalledWith({ queryKey: QUERY_KEYS.transactions(wallet.main, "WITHDRAW") });
    // A newer list that still gives no reference proves nothing. The note stays, and nothing is read again.
    transferReads.withdrawCheckedAt = Date.now() + 1_000;
    view.rerender(<QueryClientProvider client={history}><MemoryRouter initialEntries={[historyLink(HISTORY_TAB.withdrawals)]}><History /></MemoryRouter></QueryClientProvider>);
    expect(screen.getByText(HISTORY.sendMaybeTwice)).toBeVisible(); expect(again).toHaveBeenCalledTimes(1);
    expect((await downloadHistoryCsv()).join()).toContain(HISTORY.sendMaybeTwice);
    // The reference names it as the collected send: one row, and no note.
    lists = { ...ROWS, allWithdrawals: [collected] };
    view.rerender(<QueryClientProvider client={history}><MemoryRouter initialEntries={[historyLink(HISTORY_TAB.withdrawals)]}><History /></MemoryRouter></QueryClientProvider>);
    expect(screen.getAllByText("Send reference 12-0")).toHaveLength(1);
    expect(screen.queryByText(HISTORY.sendMaybeTwice)).toBeNull();
    again.mockRestore();
  });
  it.each([["another amount", { amountText: "3" }], ["another coin", { asset: { id: "local:9", ticker: "VQ", decimal: 6 } }]])("does not doubt a pending send of %s", async (_name, change) => {
    const { snapshot_id, index, ...pending } = collected;
    lists = { ...ROWS, allWithdrawals: [{ ...pending, status: "PENDING", ...change }] };
    transferReads.withdrawCheckedAt = Date.now() - 20_000;
    serve([collectionResult]);
    start();
    await userEvent.click(loadCollections());
    await screen.findByText("Network height 4826");
    expect(screen.queryByText(HISTORY.sendMaybeTwice)).toBeNull();
  });
  it("does not read again a list that is newer than the records", async () => {
    const { snapshot_id, index, ...pending } = collected;
    lists = { ...ROWS, allWithdrawals: [{ ...pending, status: "PENDING" }] };
    transferReads.withdrawCheckedAt = Date.now() + 60_000;
    const again = vi.spyOn(history, "invalidateQueries");
    serve([collectionResult]);
    start();
    await userEvent.click(loadCollections());
    expect(await screen.findByText(HISTORY.sendMaybeTwice)).toBeVisible();
    expect(again).not.toHaveBeenCalled();
    again.mockRestore();
  });
  it("does not doubt a pending send when the collected one is listed with its reference", async () => {
    const { snapshot_id, index, ...pending } = collected;
    lists = { ...ROWS, allWithdrawals: [{ ...pending, status: "PENDING" }, collected] };
    transferReads.withdrawCheckedAt = Date.now() - 20_000;
    serve([collectionResult]);
    start();
    await userEvent.click(loadCollections());
    await screen.findByText("Network height 4826");
    expect(screen.queryByText(HISTORY.sendMaybeTwice)).toBeNull();
  });
  it("offers the lookup only when a history source is configured", () => {
    historySource = { state: "none" };
    start();
    expect(screen.queryByRole("button", { name: "Check collection record" })).toBeNull();
    expect(screen.getByText("Send reference 12-0")).toBeVisible();
  });
});

const depositNonceRead = vi.hoisted(() => vi.fn());
vi.mock("@/lib/indexer/depositEvent", () => ({ readIndexedDepositNonce: depositNonceRead }));

describe("indexed deposits in Funds added", () => {
  const verified = depositFixture.data.venueDeposits.nodes[0];
  const log = { ...ROWS.deposits[0], asset: { id: verified.asset, decimal: 6, ticker: "Coin" },
    amountText: "500", amount: 500, status: "PENDING", ingressNonce: "9007199254740993" };
  const database = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const loadOlder = () => screen.getByRole("button", { name: "Read older records" });
  function mount(pages: unknown[], index: IndexerSetting = { state: "ready", url: "/history-index" }) {
    wallet.main = verified.account;
    historySource = index;
    const reads = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      const { query, variables } = JSON.parse(init.body);
      if (!query.includes("venueDeposits")) return new Response(JSON.stringify(healthFixture));
      reads(variables);
      const page = pages.shift();
      return new Response(JSON.stringify(typeof page === "function" ? await page(init.signal) : page));
    }));
    render(<QueryClientProvider client={database}><MemoryRouter initialEntries={["/wallet/activity?tab=deposits"]}><History /></MemoryRouter></QueryClientProvider>);
    return reads;
  }
  const answer = (nodes: unknown[], endCursor = "last", hasNextPage = false) => ({ data: { ...healthFixture.data,
    venueDeposits: { nodes, pageInfo: { endCursor, hasNextPage } } } });
  afterEach(() => {
    database.clear(); depositNonceRead.mockReset(); wallet.main = "5Main"; wallet.trade = "5Trade";
    historySource = { state: "none" }; vi.unstubAllGlobals();
  });
  it.each([0, 1])("does not call the deposits complete while the index is catching up (%i found)", async found => {
    lists = { ...ROWS, deposits: [] };
    transferReads.depositCheckedAt = Date.now();
    const page = answer(found ? [verified] : []);
    mount([{ data: { ...page.data, _metadata: { ...healthFixture.data._metadata, lastProcessedHeight: "4840", targetHeight: "4846" } } }]);
    await chooseDepositDay(new Date("2026-11-18T09:54:00Z"));
    await userEvent.click(rangeDeposits());
    expect(await screen.findByText(HISTORY.indexCatchingUp)).toBeVisible();
    expect(screen.queryByText(depositsComplete)).toBeNull();
    expect(screen.queryByRole("button", { name: "Save details for these dates" })).toBeNull();
    if (found) { const [header, row] = await downloadHistoryCsv();
      expect(row.split(",")[header.split(",").indexOf("Rows shown")]).toContain(HISTORY.indexCatchingUp); }
  });
  it("links an indexed deposit to its network event even when it has no transaction hash", async () => {
    const bridge = depositFixture.data.venueDeposits.nodes[1];
    lists = { ...ROWS, deposits: [] };
    mount([answer([bridge])]);
    await userEvent.click(loadOlder());
    const link = await screen.findByRole("link", { name: "View network record" });
    expect(link).toHaveAttribute("href", `/wallet/activity/record/${healthFixture.data._metadata.genesisHash}/0/VenueSettlement/deposit/4801/4801-7?wallet=${bridge.account}&coin=native&units=2000000000000`);
  });
  it.each([["9007199254740993", 1], ["9007199254740992", 2]] as const)("uses the network sequence %s to resolve equal amounts", async (nonce, expectedRows) => {
    lists = { ...ROWS, deposits: [log] };
    depositNonceRead.mockResolvedValue(nonce);
    mount([answer([verified])]);
    await userEvent.click(loadOlder());
    const check = await screen.findByRole("button", { name: "Check network record" });
    expect(depositNonceRead).not.toHaveBeenCalled();
    expect((await downloadHistoryCsv()).length).toBe(2);
    await userEvent.click(check);
    expect(await screen.findByText(verified.extrinsicHash!)).toBeVisible();
    const [head, ...rows] = await downloadHistoryCsv();
    const cols = head.split(",");
    expect(rows.length).toBe(expectedRows);
    expect(rows[0].split(",")[cols.indexOf("Funds added reference")]).toBe(nonce);
    expect(rows[0].split(",")[cols.indexOf("Date (UTC)")]).toBe("2026-11-18T09:54:00.000Z");
    expect(rows[0].split(",")[cols.indexOf("Status")]).toBe(expectedRows === 1 ? TRANSFER_STATUS.adding : "The network has it. Check your trading balance.");
    expect(rows[0].split(",")[cols.indexOf("Event ID")]).toBe(verified.id);
    expect(rows[0].split(",")[cols.indexOf("Transaction ID")]).toBe(verified.extrinsicHash);
  });
  it("preserves recent rows and discloses unresolved overlaps when the network record cannot be checked", async () => {
    lists = { ...ROWS, deposits: [log] };
    depositNonceRead.mockRejectedValue(new Error("pruned"));
    mount([answer([verified])]);
    await userEvent.click(loadOlder());
    await userEvent.click(await screen.findByRole("button", { name: "Check network record" }));
    await screen.findByText("Could not check this record. Try again.");
    const [head, row] = await downloadHistoryCsv();
    expect(row.split(",")[head.split(",").indexOf("Rows shown")]).toContain("Some older records still need a match.");
    expect(screen.queryByText(verified.extrinsicHash!)).toBeNull();
  });
  it("keeps raw units for unknown coins and leaves gateway read time and credit status unclaimed", async () => {
    lists = { ...ROWS, deposits: [] };
    transferReads.depositCheckedAt = Date.now();
    mount([answer([{ ...verified, amount: "900719925474099300001" }])]);
    await userEvent.click(loadOlder());
    await screen.findByText("900719925474099300001 smallest units");
    const [head,row] = await downloadHistoryCsv();
    const cols = head.replace(/^\uFEFF/, "").split(",");
    expect(["Asset","Amount","Amount in the coin's smallest units","Status","Last read (UTC)","Event ID"].map(k => row.split(",")[cols.indexOf(k)]))
      .toEqual([verified.asset, "", "900719925474099300001", "The network has it. Check your trading balance.", "", verified.id]);
  });
  it("keeps an independent indexer read accessible on log failure and retries the failed next page", async () => {
    lists = { ...ROWS, deposits: [] }; transferReads.isDepositError = true;
    const calls = mount([answer([depositFixture.data.venueDeposits.nodes[1]], "p1", true), { errors: [{ message: "offline" }] },
      answer([verified])]);
    await userEvent.click(loadOlder());
    const more = () => screen.getByRole("button", { name: "Read more records" });
    await screen.findByText("2026-11-18 09:56:12 UTC");
    await userEvent.click(more());
    await screen.findByText("Could not read these records. Try again.");
    expect(screen.getByText("2026-11-18 09:56:12 UTC")).toBeVisible();
    await userEvent.click(more());
    await screen.findByText(verified.extrinsicHash!);
    expect(calls.mock.calls.map(([v]) => v.after)).toEqual([null, "p1", "p1"]);
    const [head,row] = await downloadHistoryCsv();
    expect(row.split(",")[head.split(",").indexOf("Rows shown")]).toContain("Could not read the recent log.");
  });
  async function chooseDepositDay(instant: Date) {
    const day = format(instant, "yyyy-MM-dd");
    for (const label of ["From (local date)", "Through (local date)"]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: day } });
    }
    await userEvent.click(screen.getByRole("button", { name: "Apply dates" }));
  }
  const rangeDeposits = () => screen.getByRole("button", { name: "Read all records for these dates" });
  const depositsComplete = "All pages from this source were read.";
  it("exports the requested deposit date range across all source pages", async () => {
    lists = { ...ROWS, deposits: [] };
    const older = { ...verified, id: "4789-0", blockNumber: "4789", timestamp: "2026-11-10T09:54:00Z" };
    const second = depositFixture.data.venueDeposits.nodes[1];
    const reads = mount([answer([second], "before", true), answer([verified], "inside", true), answer([older])]);
    expect(screen.queryByRole("button", { name: "Read all records for these dates" })).toBeNull();
    await chooseDepositDay(new Date("2026-11-18T09:54:00Z"));
    expect(reads).not.toHaveBeenCalled();
    await userEvent.click(rangeDeposits());
    expect(await screen.findByText(depositsComplete)).toBeVisible();
    const [head, ...rows] = await downloadHistoryCsv();
    const columns = head.split(",");
    expect(rows.map(row => row.split(",")[columns.indexOf("Event ID")])).toEqual([second.id, verified.id]);
    expect(rows.every(row => row.split(",")[columns.indexOf("Rows shown")].includes(depositsComplete))).toBe(true);
    expect(reads.mock.calls.map(([args]) => args.after)).toEqual([null, "before", "inside"]);
  });
  it("shows and exports the age and height gap of the newest deposit page for the chosen dates", async () => {
    lists = { ...ROWS, deposits: [] };
    const second = depositFixture.data.venueDeposits.nodes[1];
    const newest = answer([second], "first", true);
    mount([{ data: { ...newest.data, _metadata: {
      ...healthFixture.data._metadata, lastProcessedHeight: "9007199254740993", targetHeight: "9007199254740998",
    } } }, answer([verified], "last")]);
    await chooseDepositDay(new Date("2026-11-18T09:54:00Z"));
    await userEvent.click(rangeDeposits());
    await screen.findByText(depositsComplete);
    expect(screen.getByText("The index was 5 behind its target height.")).toBeVisible();
    const label = screen.getByText("Last read from the index");
    expect(label.parentElement).toHaveTextContent("Less than a minute ago");
    const indexTime = label.nextElementSibling?.getAttribute("datetime");
    expect(indexTime).toMatch(/^\d{4}-/);
    const [header, ...rows] = await downloadHistoryCsv();
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(["Index last read (UTC)", "Index height", "Index target height", "Index height gap", "Last read (UTC)"]
        .map(label => row.split(",")[header.split(",").indexOf(label)])).toEqual([indexTime, "9007199254740993", "9007199254740998", "5", ""]);
    }
  });

  it("shows the last page's coverage on an undated deposit list even when the page was empty", async () => {
    lists = { ...ROWS, deposits: [] };
    mount([answer([])]);
    await userEvent.click(loadOlder());
    expect(await screen.findByText("The index was 2 behind its target height.")).toBeVisible();
    expect(screen.getByText("Last read from the index")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Export CSV" })).toBeNull();
  });

  it("keeps the exchange timestamp and blank index columns until a dated deposit page succeeds", async () => {
    const timestamp = new Date("2026-11-18T09:54:00Z");
    const recent = { ...log, timestamp, amountText: "71", amount: 71 };
    lists = { ...ROWS, deposits: [recent] };
    const exchangeRead = "2026-11-18T10:00:00.123Z";
    transferReads.depositCheckedAt = Date.parse(exchangeRead);
    mount([{ errors: [{ message: "offline" }] }, answer([verified])]);
    await chooseDepositDay(timestamp);
    const cells = async () => {
      const [header, ...rows] = await downloadHistoryCsv();
      const fields = header.split(",");
      return rows.map(row => ["Last read (UTC)", "Index last read (UTC)", "Index height", "Index target height", "Index height gap"]
        .map(name => row.split(",")[fields.indexOf(name)]));
    };
    expect(await cells()).toEqual([[exchangeRead, "", "", "", ""]]);
    await userEvent.click(rangeDeposits());
    await screen.findByText("Could not read these records. Try again.");
    expect(screen.queryByText("Last read from the index")).toBeNull();
    expect(await cells()).toEqual([[exchangeRead, "", "", "", ""]]);
    await userEvent.click(rangeDeposits());
    await screen.findByText(depositsComplete);
    const when = screen.getByText("Last read from the index").nextElementSibling?.getAttribute("datetime");
    const source = [when, "4840", "4842", "2"];
    expect(await cells()).toEqual(expect.arrayContaining([[exchangeRead, ...source], ["", ...source]]));
  });

  it.each(["unset", "failed"])("exports only the measured recent adds window for dated transfers with a %s index", async mode => {
    const day = new Date("2026-11-18T12:00:00Z");
    const earlier = new Date("2026-11-14T12:00:00Z"), later = new Date("2026-11-21T12:00:00Z");
    const time = Date.parse("2026-11-22T13:00:00.123Z");
    lists = { ...ROWS, deposits: [{ ...log, timestamp: earlier }, { ...log, timestamp: later }, { ...log, timestamp: new Date(NaN) }] };
    transferReads.depositCheckedAt = time;
    mount([{ errors: [{ message: "offline" }] }], mode === "unset" ? { state: "none" } : { state: "ready", url: "/history-index" });
    const name = "Save recent read details";
    expect(screen.queryByRole("button", { name })).toBeNull();
    await chooseDepositDay(day);
    if (mode === "failed") {
      expect(screen.queryByRole("button", { name })).toBeNull();
      await userEvent.click(rangeDeposits());
      await screen.findByText("Could not read these records. Try again.");
    }
    await expectRecentTransferDetails("Funds added", verified.account, mode, day, time, earlier, later);
  });

  it("replaces recent deposit details with completed coverage after retry", async () => {
    lists = { ...ROWS, deposits: [] };
    transferReads.depositCheckedAt = Date.now();
    mount([{ errors: [{ message: "unavailable" }] }, answer([])]);
    await chooseDepositDay(new Date("2026-11-18T12:00:00Z"));
    const name = "Save recent read details";
    await userEvent.click(rangeDeposits());
    expect(await screen.findByRole("button", { name })).toBeVisible();
    await userEvent.click(rangeDeposits());
    expect(await screen.findByRole("button", { name: "Save details for these dates" })).toBeVisible();
    expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("saves only the completed index scope for deposits after a failed recent read", async () => {
    lists = { ...ROWS, deposits: [] };
    transferReads.isDepositError = true;
    transferReads.depositCheckedAt = Date.now();
    const day = new Date("2026-11-18T12:00:00Z");
    mount([answer([{ ...verified, timestamp: "2026-11-10T09:54:00Z" }], "older", true),
      { errors: [{ message: "offline" }] }, answer([])]);
    await chooseDepositDay(day);
    await userEvent.click(rangeDeposits());
    await screen.findByText("Could not read these records. Try again.");
    expect(screen.queryByRole("button", { name: "Save index read details" })).toBeNull();
    await userEvent.click(rangeDeposits());
    await screen.findByText(depositsComplete);
    await expectIndexTransferDetails("Funds added", verified.account, day);
    expect(screen.queryByRole("button", { name: "Save details for these dates" })).toBeNull();
  });

  it("withholds the index-only deposit report while its new read waits for a connection", async () => {
    lists = { ...ROWS, deposits: [] };
    transferReads.isDepositError = true;
    mount([answer([]), answer([])]);
    await chooseDepositDay(new Date("2026-11-18T12:00:00Z"));
    await userEvent.click(rangeDeposits());
    const name = "Save index read details";
    await screen.findByRole("button", { name });
    const online = onlineManager.isOnline();
    const key = ["account-deposit-pages", "/history-index", healthFixture.data._metadata.genesisHash, verified.account];
    try {
      onlineManager.setOnline(false);
      await userEvent.click(loadOlder());
      await waitFor(() => expect(database.getQueryState(key)?.fetchStatus).toBe("paused"));
      await waitFor(() => expect(screen.queryByRole("button", { name })).toBeNull());
      expect(screen.getByText("Waiting for a connection to read the index.")).toBeVisible();
      await act(async () => onlineManager.setOnline(true));
      expect(await screen.findByRole("button", { name })).toBeVisible();
      expect(screen.queryByText("Waiting for a connection to read the index.")).toBeNull();
    } finally { onlineManager.setOnline(online); }
  });

  it("exports deposit coverage after a successful empty date filter and withholds it while the index read is incomplete", async () => {
    lists = { ...ROWS, deposits: [] };
    transferReads.depositCheckedAt = Date.parse("2026-11-18T11:12:00.111Z");
    const older = { ...verified, timestamp: "2026-11-10T09:54:00Z" };
    mount([answer([older], "older", true), { errors: [{ message: "offline" }] }, answer([])]);
    await chooseDepositDay(new Date("2026-11-18T09:54:00Z"));
    await userEvent.click(rangeDeposits());
    await screen.findByText("Could not read these records. Try again.");
    const name = "Save details for these dates";
    expect(screen.queryByRole("button", { name })).toBeNull();
    await userEvent.click(rangeDeposits());
    await screen.findByText(depositsComplete);
    const [header, line] = await downloadHistoryCsv(name);
    expect(line.split(",")[header.split(",").indexOf("Matching transfers")]).toBe("0");
    expect(line.split(",")[header.split(",").indexOf("Rows shown")]).toContain(depositsComplete);
    expect(line.split(",")[header.split(",").indexOf("Transfer list")]).toBe("Funds added");
    expect(header.split(",")).not.toContain("Event ID");
    expect(screen.queryByRole("button", { name: "Export CSV" })).toBeNull();
  });

  it.each(["time missing", "failed", "loading"])("withholds an empty deposit report when the recent log is %s", async state => {
    lists = { ...ROWS, deposits: [] };
    transferReads.depositCheckedAt = state === "time missing" ? undefined : Date.now();
    transferReads.isDepositError = state === "failed";
    transferReads.isDepositLoading = state === "loading";
    mount([answer([])]);
    await chooseDepositDay(new Date("2026-11-18T09:54:00Z"));
    await userEvent.click(rangeDeposits());
    await screen.findByText(depositsComplete);
    expect(screen.queryByRole("button", { name: "Save details for these dates" })).toBeNull();
    if (state === "time missing") expect(screen.getByText("A read time is missing for this range.")).toBeVisible();
  });

  it("resumes a failed deposit range read and withholds completion for an unresolved overlap", async () => {
    lists = { ...ROWS, deposits: [log] };
    const reads = mount([answer([depositFixture.data.venueDeposits.nodes[1]], "valid", true), { errors: [{ message: "offline" }] },
      answer([verified])]);
    await chooseDepositDay(new Date("2026-11-18T09:54:00Z"));
    await userEvent.click(rangeDeposits());
    expect(await screen.findByText("Could not read these records. Try again.")).toBeVisible();
    expect(screen.queryByText(depositsComplete)).toBeNull();
    await userEvent.click(rangeDeposits());
    await screen.findByRole("button", { name: "Check network record" });
    expect(reads.mock.calls.map(([args]) => args.after)).toEqual([null, "valid", "valid"]);
    const [, row] = await downloadHistoryCsv();
    expect(row).toContain("Some older records still need a match.");
    expect(row).not.toContain(depositsComplete);
    depositNonceRead.mockResolvedValue(log.ingressNonce);
    await userEvent.click(screen.getByRole("button", { name: "Check network record" }));
    expect(await screen.findByText(depositsComplete)).toBeVisible();
  });
  it.each(["stop", "dates"])("cancels a deposit range read on %s", async action => {
    lists = { ...ROWS, deposits: [] };
    let finish!: () => void;
    let signal!: AbortSignal;
    const pending = async (requestSignal: AbortSignal) => {
      signal = requestSignal;
      await new Promise<void>(resolve => { finish = resolve; });
      return answer([depositFixture.data.venueDeposits.nodes[1]], "delayed", true);
    };
    const reads = mount([answer([verified], "saved", true), pending]);
    await chooseDepositDay(new Date("2026-11-18T09:54:00Z"));
    await userEvent.click(rangeDeposits());
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
    const button = action === "stop" ? "Stop reading" : "Show all dates";
    await userEvent.click(screen.getByRole("button", { name: button }));
    expect(signal.aborted).toBe(true);
    await act(async () => finish());
    expect(reads).toHaveBeenCalledTimes(2);
    expect(screen.getByText(verified.extrinsicHash!)).toBeVisible();
    expect(screen.queryByText(depositsComplete)).toBeNull();
  });
  it("pauses deposit range export at the page budget and preserves its resume point", async () => {
    lists = { ...ROWS, deposits: [] };
    const reads = mount(Array.from({ length: 21 }, (_, n) => {
      const height = String(4810 - n);
      return answer([{ ...verified, id: height + "-3", blockNumber: height }], "p" + n, n < 20);
    }));
    await chooseDepositDay(new Date("2026-11-18T09:54:00Z"));
    await userEvent.click(rangeDeposits());
    await screen.findByText("This read paused. Read again for more records.");
    expect(reads).toHaveBeenCalledTimes(20);
    expect(screen.queryByText(depositsComplete)).toBeNull();
    await userEvent.click(rangeDeposits());
    expect(await screen.findByText(depositsComplete)).toBeVisible();
    expect(reads.mock.calls[20][0].after).toBe("p19");
    expect((await downloadHistoryCsv()).slice(1)).toHaveLength(21);
  });
  it("reads older deposits for the funding wallet after the recent log is empty", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const row = depositFixture.data.venueDeposits.nodes[0];
    const reads = vi.fn();
    lists = { ...ROWS, deposits: [] };
    wallet.main = row.account;
    wallet.trade = "";
    historySource = { state: "ready", url: "/history-index" };
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      const { query, variables } = JSON.parse(init.body);
      if (!query.includes("venueDeposits")) return new Response(JSON.stringify(healthFixture));
      reads(variables.account);
      return new Response(JSON.stringify({ data: { ...healthFixture.data, venueDeposits: { ...depositFixture.data.venueDeposits, nodes: [...depositFixture.data.venueDeposits.nodes].reverse() } } }));
    }));
    try {
      render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/wallet/activity?tab=deposits"]}>
        <History />
      </MemoryRouter></QueryClientProvider>);
      expect(reads).not.toHaveBeenCalled();
      await userEvent.click(screen.getByRole("button", { name: "Read older records" }));
      expect(await screen.findByText("2026-11-18 09:54:00 UTC")).toBeVisible();
      expect(screen.getByText("2026-11-18 09:56:12 UTC")).toBeVisible();
      expect(screen.getByText(row.extrinsicHash!)).toBeVisible();
      expect(reads.mock.calls).toEqual([[row.account]]);
      const [head, ...lines] = await downloadHistoryCsv();
      const column = head.split(",").indexOf("Date (UTC)");
      expect(lines.map(line => line.split(",")[column])).toEqual(["2026-11-18T09:56:12.000Z", "2026-11-18T09:54:00.000Z"]);
    } finally {
      wallet.main = "5Main";
      wallet.trade = "5Trade";
      historySource = { state: "none" };
      client.clear();
      vi.unstubAllGlobals();
    }
  });
});

async function emptyRangeReport() {
  const [head, line, ...extra] = await downloadHistoryCsv("Save details for these dates");
  expect(extra).toHaveLength(0);
  const columns = head.split(",");
  for (const name of ["Order ID", "Trade ID", "Amount", "Fee (smallest units)"]) {
    expect(columns).not.toContain(name);
  }
  return Object.fromEntries(columns.map((column, i) => [column, line.split(",")[i]]));
}

describe("indexed trade range export", () => {
  const [buy, sell] = fillsFixture.data.venueTrades.nodes;
  const from = new Date(Number(buy.tsMs));
  const through = new Date(Number(sell.tsMs));
  const read = "Read indexed trades for these dates";
  const download = "Export indexed trades";
  const db = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function page(nodes: unknown[], endCursor: string | null, hasNextPage = false) {
    return { data: { ...healthFixture.data, venueTrades: { nodes, pageInfo: { endCursor, hasNextPage } } } };
  }
  const accountCalls = vi.fn();
  function serve(responses: unknown[], health: unknown = healthFixture) {
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      const { query, variables } = JSON.parse(init.body);
      if (query.includes("venueSnapshots")) return new Response(JSON.stringify(snapshotPage([], null, false)));
      if (!query.includes("venueTrades")) return new Response(JSON.stringify(health));
      accountCalls(variables);
      return new Response(JSON.stringify(responses.shift()));
    }));
  }
  const tree = (start = from, end = through) => <QueryClientProvider client={db}>
    <MemoryRouter initialEntries={["/wallet/activity?tab=trades"]}>
      <SessionContext value={{ dateFrom: start, dateTo: end, dispatchUserSessionData: vi.fn() }}><History /></SessionContext>
    </MemoryRouter>
  </QueryClientProvider>;
  beforeEach(() => {
    accountCalls.mockClear();
    historySource = { state: "ready", url: "/history-index" };
    wallet.main = buy.taker;
    wallet.trade = "";
  });
  afterEach(() => {
    db.clear();
    wallet.main = "5Main";
    wallet.trade = "5Trade";
    historySource = { state: "none" };
    vi.unstubAllGlobals();
  });

  const revocationGap = "Could not check the latest withdrawn records.";
  function serveSnapshotReads(records: unknown[], snapshots: unknown[]) {
    const requests = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      const { query, variables } = JSON.parse(init.body);
      if (query.includes("venueSnapshots")) {
        requests(variables);
        return new Response(JSON.stringify(snapshots.shift()));
      }
      if (query.includes("venueTrades")) return new Response(JSON.stringify(records.shift()));
      return new Response(JSON.stringify(healthFixture));
    }));
    return requests;
  }
  function snapshotPage(ids: string[], cursor: string | null, more: boolean, metadata = healthFixture.data._metadata) {
    return { data: { _metadata: metadata, venueSnapshots: {
      nodes: ids.map(id => ({ id })), pageInfo: { endCursor: cursor, hasNextPage: more },
    } } };
  }

  it.each([0, 1])("does not call the trades complete while the index is catching up (%i found)", async found => {
    wallet.trade = "5Trade"; lists = { ...ROWS, trades: [] };
    const rows = page(found ? [buy] : [], found ? "last" : null);
    serve([{ data: { ...rows.data, _metadata: { ...healthFixture.data._metadata, lastProcessedHeight: 4840, targetHeight: 4846 } } }]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText(HISTORY.indexCatchingUp)).toBeVisible();
    expect(screen.queryByText(HISTORY.indexedTradesComplete)).toBeNull();
    expect(screen.queryByRole("button", { name: "Save details for these dates" })).toBeNull();
    if (!found) return;
    for (const name of [download, "Export trades for these dates"]) {
      const [header, row] = await downloadHistoryCsv(name), shown = row.split(",")[header.split(",").indexOf("Rows shown")];
      expect(shown, name).toContain(HISTORY.indexCatchingUp); expect(shown, name).not.toContain(HISTORY.indexedTradesComplete);
    }
  });

  it("checks all withdrawn snapshot pages for the completed trade range before marking its receipt and CSV", async () => {
    const calls = serveSnapshotReads([page([buy], "trades")], [
      snapshotPage(["3"], "first", true), snapshotPage([buy.snapshotId], "last", false),
    ]);
    render(tree());
    expect(calls).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: read }));
    const list = await screen.findByRole("list", { name: "Indexed trades" });
    expect(await within(list).findByText("Network record withdrawn")).toBeVisible();
    expect(calls.mock.calls.map(([v]) => v.after)).toEqual([null, "first"]);
    expect(screen.queryByText(revocationGap)).toBeNull();
    const [head, row] = await downloadHistoryCsv(download);
    expect(row.split(",")[head.split(",").indexOf("Network record")]).toBe("Network record withdrawn");
  });

  it.each(["deployment", "genesis", "error"] as const)("keeps row evidence and discloses a withdrawn-list gap on %s failure", async problem => {
    const metadata = { ...healthFixture.data._metadata };
    if (problem === "deployment") metadata.deployments = { "1": "another-index" };
    if (problem === "genesis") metadata.genesisHash = "0x" + "ab".repeat(32);
    const failure = problem === "error" ? { errors: [{ message: "offline" }] }
      : snapshotPage(["99"], "wrong", false, metadata);
    const alreadyWithdrawn = { ...sell, snapshotId: "13", revoked: true };
    serveSnapshotReads([page([buy, alreadyWithdrawn], "both")], [
      snapshotPage([buy.snapshotId], "first", true), failure,
    ]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText(revocationGap)).toBeVisible();
    const list = await screen.findByRole("list", { name: "Indexed trades" });
    const [sold, bought] = within(list).getAllByRole("listitem");
    expect(within(sold).getByText("Network record withdrawn")).toBeVisible();
    expect(within(bought).getByText("Network record not checked")).toBeVisible();
    expect(within(bought).queryByText("Network record withdrawn")).toBeNull();
    const [head, ...rows] = await downloadHistoryCsv(download);
    const column = head.split(",").indexOf("Network record");
    expect(rows.map(row => row.split(",")[column])).toEqual(["Network record not checked", "Network record withdrawn"]);
    expect(rows.every(row => row.includes(revocationGap))).toBe(true);
  });

  it("retains a known withdrawal on a failed reread only for the same index deployment", async () => {
    const changed = { ...healthFixture.data._metadata, deployments: { "1": "different" } };
    let meta = healthFixture.data._metadata;
    const listReplies = [snapshotPage([buy.snapshotId], "known", false), { errors: [{ message: "offline" }] }, { errors: [{ message: "offline" }] }];
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      const { query } = JSON.parse(init.body);
      if (query.includes("venueSnapshots")) return new Response(JSON.stringify(listReplies.shift()));
      const data = query.includes("venueTrades") ? page([buy], "end").data : {};
      return new Response(JSON.stringify({ data: { ...data, _metadata: meta } }));
    }));
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("Network record withdrawn")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText(revocationGap)).toBeVisible();
    expect(screen.getByText("Network record withdrawn")).toBeVisible();
    meta = changed;
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("Network record not checked")).toBeVisible();
    expect(screen.getByText(revocationGap)).toBeVisible();
    expect(screen.queryByText("Network record withdrawn")).toBeNull();
  });

  it("keeps a withdrawal reported by an earlier account page when the list and later reread fail", async () => {
    const failure = { errors: [{ message: "offline" }] };
    serveSnapshotReads([page([{ ...buy, revoked: true }], "first", true), page([sell], "second"), page([buy], "again")],
      [failure, failure]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const list = await screen.findByRole("list", { name: "Indexed trades" });
    expect(within(list).getAllByText("Network record withdrawn")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText(revocationGap)).toBeVisible();
    expect(screen.getByText("Network record withdrawn")).toBeVisible();
  });

  it("applies later withdrawal evidence when reopening a previously checked date range", async () => {
    const calls = serveSnapshotReads([page([buy], "first"), page([sell], "second")], [
      snapshotPage([], null, false), snapshotPage([sell.snapshotId], "withdrawn", false),
    ]);
    const view = render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("Network record not checked")).toBeVisible();
    view.rerender(tree(through, through));
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("Network record withdrawn")).toBeVisible();
    view.rerender(tree());
    const item = within(await screen.findByRole("list", { name: "Indexed trades" })).getByRole("listitem");
    expect(item).toHaveTextContent(buy.id);
    expect(item).toHaveTextContent("Network record withdrawn");
    expect(calls).toHaveBeenCalledTimes(2);
  });

  it("checks withdrawals once after an empty final page and skips an entirely empty range", async () => {
    const calls = serveSnapshotReads([page([buy], "more", true), page([], null), page([], null)], [
      snapshotPage([buy.snapshotId], "end", false),
    ]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("Network record withdrawn")).toBeVisible();
    expect(calls).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("The index returned no trades for these dates.")).toBeVisible();
    expect(calls).toHaveBeenCalledTimes(1);
  });

  it("stops a pending withdrawn-list read without making an export available", async () => {
    let signal: AbortSignal | undefined;
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      const { query } = JSON.parse(init.body);
      if (query.includes("venueSnapshots")) {
        signal = init.signal;
        return new Promise<Response>(() => {});
      }
      return new Response(JSON.stringify(query.includes("venueTrades") ? page([buy], "end") : healthFixture));
    }));
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    await waitFor(() => expect(signal).toBeDefined());
    expect(screen.queryByRole("button", { name: download })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Stop reading" }));
    expect(signal?.aborted).toBe(true);
    expect(await screen.findByRole("button", { name: read })).toBeEnabled();
    expect(screen.queryByRole("button", { name: download })).toBeNull();
  });

  // The first fill in the venue's published outcomes.scale vector, including its raw account keys.
  const signedFill = { ...buy, id: "21:20:21", seq: "21", fill: 0, snapshotId: "47", blockNumber: "300", tsMs: "1700000021000",
    market: "native_local:1", price: "250", lots: "4", quoteAmount: "1000", makerOrder: "20", takerOrder: "21", makerSide: "sell",
    makerFee: "1", takerFee: "1", maker: "0x507f203af3d289ede60f603843b3fb0dd86468f96c8f719a268aa79818f4d23d",
    taker: "0xbcacc7d73823487111245b7de2fec81641560e082173a99ac184d4c510e3b403", revoked: false };
  const finalRecord = { snapshotId: "47", blockNumber: "300", finalizedHash: "0x" + "33".repeat(32), finalizedHeight: "4850",
    outcomesRoot: outcomeVector.outcomes_root, archiveUrl: "https://archive.example/venue", status: "accepted", governance: false };

  function serveTradeFile(fill: typeof signedFill, archiveResponse?: (signal: AbortSignal) => Response | Promise<Response>,
    otherFills: typeof signedFill[] = [], account = fill.taker, throughMs = Number(fill.tsMs), emptyIndexAt?: string) {
    const archive = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async (url, init) => {
      if (String(url) === finalRecord.archiveUrl + "/snapshots/47/outcomes.scale") {
        archive();
        if (archiveResponse) return archiveResponse(init.signal);
        const bytes = Uint8Array.from(outcomeVector.outcomes_scale.slice(2).match(/../g)!, byte => parseInt(byte, 16));
        return new Response(bytes, { status: 200 });
      }
      const { query } = JSON.parse(init.body);
      const indexedPage = page(emptyIndexAt ? [] : [fill, ...otherFills], "end");
      const result = query.includes("venueTrades") ? { data: { ...indexedPage.data, _metadata: {
        ...healthFixture.data._metadata, lastProcessedHeight: emptyIndexAt ?? healthFixture.data._metadata.lastProcessedHeight,
      } } } :
        query.includes("venueSnapshots") ? snapshotPage([], null, false) : healthFixture;
      return new Response(JSON.stringify(result));
    }));
    wallet.main = account;
    render(tree(new Date(Number(fill.tsMs)), new Date(throughMs)));
    return archive;
  }

  it("checks the complete archive file against a fresh finalized record before reporting a trade match on screen and in CSV", async () => {
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    const archive = serveTradeFile(signedFill);
    await userEvent.click(screen.getByRole("button", { name: read }));
    const item = within(await screen.findByRole("list", { name: "Indexed trades" })).getByRole("listitem");
    await userEvent.click(within(item).getByRole("button", { name: "Check network record" }));
    await within(item).findByText(finalRecord.outcomesRoot);
    expect(archive).not.toHaveBeenCalled();
    await userEvent.click(within(item).getByRole("button", { name: "Check trade file" }));
    expect(await within(item).findByText("Trade matches the network file")).toBeVisible();
    expect(archive).toHaveBeenCalledTimes(1);
    expect(readTradeAnchor.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(csvRecords(await downloadHistoryCsv(download))[0]["Network record"]).toBe("Trade matches the network file");
  });

  it("removes an already checked wallet file when discovery observes a later dispute or withdrawal", async () => {
    historySource = { state: "none" };
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    const updated = (status: string, height: string, byte: string) => {
      const anchor = { ...finalRecord, status, finalizedHash: "0x" + byte.repeat(32), finalizedHeight: height };
      return { first: "47", last: "40", records: [anchor], finalizedHash: anchor.finalizedHash, finalizedHeight: height };
    };
    findTradeRecords.mockReset().mockResolvedValueOnce(updated("disputed", "4851", "ab"))
      .mockResolvedValueOnce(updated("revoked", "4852", "cd"));
    serveTradeFile(signedFill);
    await userEvent.type(screen.getByLabelText("Network record number"), "47");
    await userEvent.click(screen.getByRole("button", { name: "Read trades from this record" }));
    await screen.findByRole("list", { name: "Wallet trades in the checked file" });
    const find = screen.getByRole("button", { name: "Find network records" });
    await userEvent.click(find);
    await waitFor(() => expect(screen.queryByRole("list", { name: "Wallet trades in the checked file" })).toBeNull());
    expect(screen.queryByRole("button", { name: "Read record 47" })).toBeNull();
    await userEvent.click(find);
    await waitFor(() => expect(screen.getAllByText("Network record withdrawn").length).toBeGreaterThan(0));
    expect(screen.queryByRole("button", { name: "Export wallet trades from the checked file" })).toBeNull();
  });

  it.each([["4849", "aa"], ["4850", "aa"], ["4851", "33"]])(
    "rejects incompatible finalized observations on disjoint discovery pages (%s, %s)", async (height, byte) => {
      historySource = { state: "none" };
      const first = { first: "47", last: "40", finalizedHeight: finalRecord.finalizedHeight, finalizedHash: finalRecord.finalizedHash, records: [] };
      findTradeRecords.mockReset().mockResolvedValueOnce(first).mockResolvedValueOnce({ ...first, first: "39", last: "32",
        finalizedHash: "0x" + byte.repeat(32), finalizedHeight: height });
      serveTradeFile(signedFill);
      await userEvent.click(screen.getByRole("button", { name: "Find network records" }));
      await userEvent.click(await screen.findByRole("button", { name: "Find older records" }));
      expect(await screen.findByText("Could not read the network records.")).toBeVisible();
      expect(screen.queryByText("Checked records 39 to 32.")).toBeNull();
    });

  it("keeps a confirmed withdrawal when another discovered record conflicts with a previous read", async () => {
    historySource = { state: "none" };
    const nextHead = "0x" + "aa".repeat(32);
    const other = { ...finalRecord, snapshotId: "46" };
    const next = { finalizedHash: nextHead, finalizedHeight: "4851" };
    const page = { first: "47", last: "40", finalizedHash: finalRecord.finalizedHash,
      finalizedHeight: finalRecord.finalizedHeight, records: [finalRecord, other] };
    findTradeRecords.mockReset().mockResolvedValueOnce(page).mockResolvedValueOnce({ ...page, ...next,
      records: [{ ...finalRecord, ...next, status: "revoked" }, { ...other, ...next, outcomesRoot: "0x" + "de".repeat(32) }] });
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    serveTradeFile(signedFill);
    const find = screen.getByRole("button", { name: "Find network records" });
    await userEvent.click(find);
    await userEvent.click(await screen.findByRole("button", { name: "Read record 47" }));
    await screen.findByRole("list", { name: "Wallet trades in the checked file" });
    await userEvent.click(find);
    await screen.findByText("Could not read the network records.");
    expect(screen.getByText("Network record withdrawn")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Export wallet trades from the checked file" })).toBeNull();
  });

  it("withdraws the displayed proof when discovery contradicts its signed root at the same head", async () => {
    historySource = { state: "none" };
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    findTradeRecords.mockReset().mockResolvedValue({ first: "47", last: "40", finalizedHeight: finalRecord.finalizedHeight,
      finalizedHash: finalRecord.finalizedHash, records: [{ ...finalRecord, outcomesRoot: "0x" + "de".repeat(32) }] });
    serveTradeFile(signedFill);
    await userEvent.type(screen.getByLabelText("Network record number"), "47");
    await userEvent.click(screen.getByRole("button", { name: "Read trades from this record" }));
    await screen.findByRole("list", { name: "Wallet trades in the checked file" });
    await userEvent.click(screen.getByRole("button", { name: "Find network records" }));
    await screen.findByText("Could not read the network records.");
    expect(screen.queryByRole("button", { name: "Export wallet trades from the checked file" })).toBeNull();
  });

  it("checks a chosen file against the record found at the finalized discovery head", async () => {
    historySource = { state: "none" };
    findTradeRecords.mockReset().mockResolvedValue({ first: "47", last: "40", finalizedHash: finalRecord.finalizedHash,
      finalizedHeight: finalRecord.finalizedHeight, records: [finalRecord] });
    readTradeAnchor.mockReset().mockResolvedValue({ ...finalRecord, finalizedHash: "0x" + "ff".repeat(32) });
    const archive = serveTradeFile(signedFill);
    await userEvent.click(screen.getByRole("button", { name: "Find network records" }));
    await userEvent.click(await screen.findByRole("button", { name: "Read record 47" }));
    expect(await screen.findByText("Could not check the trade file.")).toBeVisible();
    expect(archive).not.toHaveBeenCalled();
  });

  it("finds and reads a wallet trade file without entering a network record number", async () => {
    historySource = { state: "none" };
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    findTradeRecords.mockReset().mockResolvedValue({ first: "47", last: "40", finalizedHash: finalRecord.finalizedHash,
      finalizedHeight: finalRecord.finalizedHeight, records: [finalRecord] });
    const archive = serveTradeFile(signedFill);
    await userEvent.click(screen.getByRole("button", { name: "Find network records" }));
    const choose = await screen.findByRole("button", { name: "Read record 47" });
    expect(archive).not.toHaveBeenCalled();
    await userEvent.click(choose);
    const list = await screen.findByRole("list", { name: "Wallet trades in the checked file" });
    expect(within(list).getByText(signedFill.id)).toBeVisible();
    expect(findTradeRecords).toHaveBeenCalledWith({ genesis: healthFixture.data._metadata.genesisHash });
    expect(archive).toHaveBeenCalledOnce();
  });

  it("reads a chosen snapshot with the index unconfigured and exports only this wallet's trades", async () => {
    historySource = { state: "none" };
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    const file = serveTradeFile(signedFill, undefined, [], signedFill.taker, Number(signedFill.tsMs) + 1000);
    const input = await screen.findByLabelText("Network record number");
    await userEvent.type(input, "47");
    await userEvent.click(screen.getByRole("button", { name: "Read trades from this record" }));
    const rebuilt = await screen.findByRole("list", { name: "Wallet trades in the checked file" });
    expect(within(rebuilt).getAllByRole("listitem")).toHaveLength(1);
    expect(within(rebuilt).getByText(signedFill.id)).toBeVisible();
    expect(within(rebuilt).getByText("No index result to check")).toBeVisible();
    const saved = csvRecords(await downloadHistoryCsv("Export wallet trades from the checked file"));
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ "Trade ID": signedFill.id, "Index check": "No index result to check",
      "Base sum in the coin's smallest units": "400", "Final network record ID": finalRecord.finalizedHash,
      "Wallet for this file": signedFill.taker, "Wallet for the order on the book": signedFill.maker, "Wallet for the order that matched it": signedFill.taker,
      "Network genesis hash": healthFixture.data._metadata.genesisHash, "Role": "Order that matched it" });
    expect(file).toHaveBeenCalledTimes(1);
  });

  it.each(["funding wallet", "trading key"])("rebuilds the wallet's missing fill from a checked snapshot and separates it from the index (%s)", async mode => {
    wallet.trade = mode === "trading key" ? "5Trade" : "";
    lists = { ...ROWS, trades: [] };
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    const file = serveTradeFile(signedFill, undefined, [], signedFill.maker, Number(signedFill.tsMs) + 1000);
    await userEvent.click(screen.getByRole("button", { name: read }));
    const item = (await screen.findByText(signedFill.id)).closest("li")!;
    await userEvent.click(within(item).getByRole("button", { name: "Check network record" }));
    await userEvent.click(await within(item).findByRole("button", { name: "Check trade file" }));
    await within(item).findByText("Trade matches the network file");
    const rebuilt = await screen.findByRole("list", { name: "Wallet trades in the checked file" });
    const missing = within(rebuilt).getByText("22:20:22").closest("li")!;
    expect(within(missing).getByText("Missing from the index")).toBeVisible();
    const present = within(rebuilt).getByText(signedFill.id).closest("li")!;
    expect(within(present).getByText("Matches the index")).toBeVisible();
    const saved = csvRecords(await downloadHistoryCsv("Export wallet trades from the checked file"));
    expect(saved).toHaveLength(2);
    expect(saved.find(row => row["Trade ID"] === "22:20:22")).toMatchObject({
      "Index check": "Missing from the index", "Base sum in the coin's smallest units": "600",
      "Final network height": finalRecord.finalizedHeight, "Final network record ID": finalRecord.finalizedHash,
    });
    expect(csvRecords(await downloadHistoryCsv(download))).toHaveLength(1);
    expect(file).toHaveBeenCalledTimes(1);
  });

  it("uses a known withdrawal on a manual lookup without rereading its file", async () => {
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    const file = serveTradeFile({ ...signedFill, revoked: true });
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByText("Network record withdrawn");
    await userEvent.type(screen.getByLabelText("Network record number"), "47");
    await userEvent.click(screen.getByRole("button", { name: "Read trades from this record" }));
    await waitFor(() => expect(screen.getAllByText("Network record withdrawn")).toHaveLength(2));
    expect(readTradeAnchor).not.toHaveBeenCalled();
    expect(file).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Export wallet trades from the checked file" })).toBeNull();
  });

  it("pins the discovered acceptance height on the second read of a manual file", async () => {
    historySource = { state: "none" };
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    serveTradeFile(signedFill);
    await userEvent.type(screen.getByLabelText("Network record number"), "47");
    await userEvent.click(screen.getByRole("button", { name: "Read trades from this record" }));
    await screen.findByRole("list", { name: "Wallet trades in the checked file" });
    expect(readTradeAnchor.mock.calls.at(-1)?.[0]).toEqual({ genesis: healthFixture.data._metadata.genesisHash,
      snapshotId: "47", blockNumber: "300" });
  });

  it.each(["299", "300"])("attributes an empty index comparison to its last processed height %s", async height => {
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    serveTradeFile(signedFill, undefined, [], signedFill.taker, Number(signedFill.tsMs), height);
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByText("The index returned no trades for these dates.");
    const indexTime = screen.getByText("Last read from the index").nextElementSibling?.getAttribute("datetime");
    await userEvent.type(screen.getByLabelText("Network record number"), "47");
    await userEvent.click(screen.getByRole("button", { name: "Read trades from this record" }));
    const list = await screen.findByRole("list", { name: "Wallet trades in the checked file" });
    const comparison = height === "300" ? "Missing from the index" : "The index had not reached this record.";
    expect(within(list).getByText(comparison)).toBeVisible();
    const [row] = csvRecords(await downloadHistoryCsv("Export wallet trades from the checked file"));
    expect(row).toMatchObject({ "Index check": comparison, "Index height": height, "Index last read (UTC)": indexTime });
  });

  it("keeps a manual retry tied to the previously observed indexed block while pending and after failure", async () => {
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    serveTradeFile(signedFill);
    await userEvent.click(screen.getByRole("button", { name: read }));
    const item = (await screen.findByText(signedFill.id)).closest("li")!;
    await userEvent.click(within(item).getByRole("button", { name: "Check network record" }));
    await within(item).findByText(finalRecord.finalizedHeight);
    let fail!: () => void;
    readTradeAnchor.mockImplementationOnce(() => new Promise((_ok, reject) => { fail = () => reject(new Error("offline")); }));
    await userEvent.type(screen.getByLabelText("Network record number"), "47");
    await userEvent.click(screen.getByRole("button", { name: "Read trades from this record" }));
    try {
      const [row] = csvRecords(await downloadHistoryCsv(download));
      expect(row).toMatchObject({ "Network record": "Checking trade file", "Final network record ID": "" });
    } finally { await act(async () => fail()); }
    expect(within(item).getByText("Network record").nextElementSibling).toHaveTextContent("Could not check the trade file.");
    expect(csvRecords(await downloadHistoryCsv(download))[0]["Final network record ID"]).toBe("");
  });

  it("keeps an indexed network retry distinct from the previous manual file check", async () => {
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    serveTradeFile(signedFill);
    await userEvent.click(screen.getByRole("button", { name: read }));
    const item = (await screen.findByText(signedFill.id)).closest("li")!;
    await userEvent.type(screen.getByLabelText("Network record number"), "47");
    await userEvent.click(screen.getByRole("button", { name: "Read trades from this record" }));
    await screen.findByRole("list", { name: "Wallet trades in the checked file" });
    readTradeAnchor.mockRejectedValueOnce(new Error("offline"));
    await userEvent.click(within(item).getByRole("button", { name: "Check network record" }));
    await within(item).findByText("Could not check this network record.");
    expect(screen.queryByText("Could not check the trade file.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Export wallet trades from the checked file" })).toBeNull();
  });

  it("compares a conflicting index row with the original file and removes the rebuilt download on withdrawal", async () => {
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    serveTradeFile({ ...signedFill, price: "251" });
    await userEvent.click(screen.getByRole("button", { name: read }));
    const item = (await screen.findByText(signedFill.id)).closest("li")!;
    await userEvent.click(within(item).getByRole("button", { name: "Check network record" }));
    await userEvent.click(await within(item).findByRole("button", { name: "Check trade file" }));
    const list = await screen.findByRole("list", { name: "Wallet trades in the checked file" });
    expect(within(list).getByText("Differs from the index")).toBeVisible();
    expect(within(list).getByText("250", { exact: true })).toBeVisible();
    const [row] = csvRecords(await downloadHistoryCsv("Export wallet trades from the checked file"));
    expect(row).toMatchObject({ "Index check": "Differs from the index", "Price (quote units per lot)": "250",
      "Base sum in the coin's smallest units": "400", "Trade file root": finalRecord.outcomesRoot });
    const source = readHealth(healthFixture.data._metadata, "index");
    act(() => { db.setQueryData(withdrawnSnapshotKey("/history-index", source.genesisHash, source.deployment), new Set(["47"])); });
    await within(item).findByText("Network record withdrawn");
    expect(screen.queryByRole("list", { name: "Wallet trades in the checked file" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Export wallet trades from the checked file" })).toBeNull();
  });

  it.each(["revoked", "disputed", "empty", "failed", "no wallet fills"])("reports a standalone snapshot with %s without exporting its records", async status => {
    historySource = { state: "none" };
    const final = { ...finalRecord, status: status === "revoked" || status === "disputed" ? status : "accepted",
      outcomesRoot: status === "empty" ? "0x" + "00".repeat(32) : finalRecord.outcomesRoot };
    readTradeAnchor.mockReset();
    if (status === "failed") readTradeAnchor.mockRejectedValue(new Error("offline"));
    else readTradeAnchor.mockResolvedValue(final);
    const file = serveTradeFile(signedFill, undefined, [], "0x" + "11".repeat(32));
    const input = await screen.findByLabelText("Network record number");
    const go = screen.getByRole("button", { name: "Read trades from this record" });
    await userEvent.type(input, "18446744073709551616");
    expect(go).toBeDisabled();
    expect(readTradeAnchor).not.toHaveBeenCalled();
    await userEvent.clear(input);
    await userEvent.type(input, "47");
    await userEvent.click(go);
    const expected = { revoked: "Network record withdrawn", disputed: "This network record is in dispute.",
      empty: "This network record has no trades.", failed: "Could not check the trade file.",
      "no wallet fills": "No trades for this wallet and date range in the checked file." }[status]!;
    expect(await screen.findByText(expected)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Export wallet trades from the checked file" })).toBeNull();
    expect(file).toHaveBeenCalledTimes(status === "no wallet fills" ? 1 : 0);
  });

  it("drops a checked trade file when the wallet reads its range again", async () => {
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    serveTradeFile(signedFill);
    await userEvent.click(screen.getByRole("button", { name: read }));
    const item = (await screen.findByText(signedFill.id)).closest("li")!;
    await userEvent.click(within(item).getByRole("button", { name: "Check network record" }));
    await userEvent.click(await within(item).findByRole("button", { name: "Check trade file" }));
    await within(item).findByText("Trade matches the network file");
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("Network record not checked")).toBeVisible();
    expect(csvRecords(await downloadHistoryCsv(download))[0]["Final network height"]).toBe("");
  });

  it("stops a pending file request when the wallet starts a new range read", async () => {
    let signal: AbortSignal | undefined;
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    serveTradeFile(signedFill, request => new Promise((_resolve, reject) => {
      signal = request;
      request.addEventListener("abort", () => reject(request.reason), { once: true });
    }));
    await userEvent.click(screen.getByRole("button", { name: read }));
    const item = (await screen.findByText(signedFill.id)).closest("li")!;
    await userEvent.click(within(item).getByRole("button", { name: "Check network record" }));
    await userEvent.click(await within(item).findByRole("button", { name: "Check trade file" }));
    await waitFor(() => expect(signal?.aborted).toBe(false));
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(signal?.aborted).toBe(true);
  });

  it.each(["funding wallet", "trading key"])("shows exact historical buy proceeds from a checked file for a %s", async route => {
    if (route === "trading key") wallet.trade = "5Trade";
    lists = { ...ROWS, trades: [] };
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    serveTradeFile(signedFill);
    await userEvent.click(screen.getByRole("button", { name: read }));
    const item = (await screen.findByText(signedFill.id)).closest("li")!;
    const receipt = within(item).getByRole("group", { name: "Order that matched it" });
    const gross = "Gross in the coin's smallest units";
    const net = "Net in the coin's smallest units";
    const source = "The buy totals come from the checked trade file.";
    expect(within(receipt).queryByText(gross)).toBeNull();
    await userEvent.click(within(item).getByRole("button", { name: "Check network record" }));
    await userEvent.click(await within(item).findByRole("button", { name: "Check trade file" }));
    await within(item).findByText("Trade matches the network file");
    expect(within(receipt).getByText(gross).nextElementSibling).toHaveTextContent(/^400$/);
    expect(within(receipt).getByText(net).nextElementSibling).toHaveTextContent(/^399$/);
    expect(within(receipt).getByText(source)).toBeVisible();
    expect(screen.queryByText("Buy totals are blank in the CSV.")).toBeNull();
    const labels = route === "trading key" ? [download, "Export trades for these dates"] : [download];
    for (const label of labels) {
      const [row] = csvRecords(await downloadHistoryCsv(label));
      expect(row).toMatchObject({ [gross]: "400", [net]: "399", "Fee (smallest units)": "1", "Amount note": source });
    }
    readTradeAnchor.mockResolvedValue({ ...finalRecord, status: "revoked", finalizedHeight: "4851", finalizedHash: "0x" + "44".repeat(32) });
    await userEvent.click(within(item).getByRole("button", { name: "Check network record" }));
    expect(await within(item).findByText("Network record withdrawn")).toBeVisible();
    expect(within(receipt).queryByText(gross)).toBeNull();
    expect(csvRecords(await downloadHistoryCsv(download))[0]).toMatchObject({ [gross]: "", [net]: "" });
  });

  it.each(["fee", "sources"])("explains unavailable historical buy totals when the %s values disagree", async problem => {
    const message = problem === "fee" ? "The fee is more than the buy amount in the trade file." :
      "The exchange and the trade file show different buy totals.";
    const record = hexToU8a(outcomeVector.records[3].scale);
    record.set(u128(problem === "fee" ? 0n : 400n), 67);
    readTradeAnchor.mockReset().mockResolvedValue({ ...finalRecord, outcomesRoot: blake2AsHex(record) });
    wallet.trade = "5Trade";
    const exchangeBuy = { ...matchedBuy().trade, tradeId: signedFill.id, timestamp: new Date(Number(signedFill.tsMs)),
      execution: { role: "taker", price: "250", lots: "4" }, base_qty: "0.000000000401", quote_qty: "0.001",
      received: { coin: "UNIT", gross: "0.000000000401", fee: "0.000000000001", net: "0.0000000004" } };
    const second = { ...signedFill, id: "22:20:22", seq: "22", takerOrder: "22" };
    lists = { ...ROWS, trades: [...(problem === "fee" ? [] : [exchangeBuy]), { ...exchangeBuy, tradeId: second.id }] };
    serveTradeFile(signedFill, () => new Response(concat(compact(1), record)), [second]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    const item = (await screen.findByText(signedFill.id)).closest("li")!;
    if (problem === "sources") expect(within(item).getByText("401")).toBeVisible();
    await userEvent.click(within(item).getByRole("button", { name: "Check network record" }));
    await userEvent.click(await within(item).findByRole("button", { name: "Check trade file" }));
    await within(item).findByText("Trade matches the network file");
    expect(within(item).getByText(message)).toBeVisible();
    expect(screen.getByText("Some buy totals are blank. See each trade for details.")).toBeVisible();
    for (const label of [download, "Export trades for these dates"]) {
      const row = csvRecords(await downloadHistoryCsv(label)).find(entry => entry["Trade ID"] === signedFill.id);
      expect(row).toMatchObject({ "Amount note": message, "Network record": "Trade matches the network file",
        "Gross in the coin's smallest units": "", "Net in the coin's smallest units": "", "Fee (smallest units)": "1" });
    }
  });

  it.each(["mismatch", "disputed"])("labels a checked %s consistently in the receipt and both trade downloads", async problem => {
    const mismatch = problem === "mismatch";
    const message = mismatch ? "This trade does not match the network file." : "This network record is in dispute.";
    wallet.trade = "5Trade";
    lists = { ...ROWS, trades: [] };
    readTradeAnchor.mockReset().mockResolvedValue({ ...finalRecord, status: mismatch ? "accepted" : "disputed" });
    serveTradeFile({ ...signedFill, price: mismatch ? "251" : signedFill.price });
    await userEvent.click(screen.getByRole("button", { name: read }));
    const item = (await screen.findByText(signedFill.id)).closest("li")!;
    const evidence = () => within(item).getByText("Network record").nextElementSibling;
    expect(evidence()).toHaveTextContent("Network record not checked");
    await userEvent.click(within(item).getByRole("button", { name: "Check network record" }));
    if (mismatch) await userEvent.click(await within(item).findByRole("button", { name: "Check trade file" }));
    await within(item).findByText(message);
    for (const label of [download, "Export trades for these dates"]) {
      const [row] = csvRecords(await downloadHistoryCsv(label));
      expect(row).toMatchObject({ "Network record": message, "Final network height": finalRecord.finalizedHeight,
        "Final network record ID": finalRecord.finalizedHash, "Gross in the coin's smallest units": "", "Net in the coin's smallest units": "" });
    }
    expect(evidence()).toHaveTextContent(message);
  });

  it.each(["revoked", "disputed", "changed root", "older head", "fork at same height", "stale withdrawal", "forked dispute", "same block withdrawal", "same hash at another height", "offline"])(
    "withholds a signed match when the final read changes after downloading (%s)", async problem => {
    const after = { ...finalRecord };
    if (problem === "revoked" || problem === "disputed") {
      after.status = problem;
      after.finalizedHeight = "4851";
      after.finalizedHash = "0x" + "44".repeat(32);
    }
    if (problem === "same block withdrawal") after.status = "revoked";
    if (problem === "same hash at another height") after.finalizedHeight = "4851";
    if (problem === "stale withdrawal") { after.status = "revoked"; after.finalizedHeight = "4849"; }
    if (problem === "forked dispute") { after.status = "disputed"; after.finalizedHash = "0x" + "44".repeat(32); }
    if (problem === "changed root") after.outcomesRoot = "0x" + "22".repeat(32);
    if (problem === "older head") after.finalizedHeight = "4849";
    if (problem === "fork at same height") after.finalizedHash = "0x" + "44".repeat(32);
    const archive = serveTradeFile(signedFill);
    readTradeAnchor.mockReset().mockImplementation(async () => {
      if (!archive.mock.calls.length) return finalRecord;
      if (problem === "offline") throw new Error("unavailable");
      return after;
    });
    await userEvent.click(screen.getByRole("button", { name: read }));
    const item = within(await screen.findByRole("list", { name: "Indexed trades" })).getByRole("listitem");
    await userEvent.click(within(item).getByRole("button", { name: "Check network record" }));
    await within(item).findByText(finalRecord.outcomesRoot);
    await userEvent.click(within(item).getByRole("button", { name: "Check trade file" }));
    const feedback = problem === "revoked" ? "Network record withdrawn" :
      problem === "disputed" ? "This network record is in dispute." : "Could not check the trade file.";
    expect(await within(item).findByText(feedback)).toBeVisible();
    expect(archive).toHaveBeenCalledTimes(1);
    const current = problem === "revoked" || problem === "disputed";
    const [row] = csvRecords(await downloadHistoryCsv(download));
    expect(row).toMatchObject({ "Network record": feedback, "Final network height": current ? after.finalizedHeight : "",
      "Final network record ID": current ? after.finalizedHash : "" });
  });

  it.each(["older withdrawal", "same height fork", "changed root", "retry after failure", "after file advances"])(
    "refuses a conflicting finalized observation across manual checks (%s)", async problem => {
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    const archive = serveTradeFile(signedFill);
    await userEvent.click(screen.getByRole("button", { name: read }));
    const item = (await screen.findByText(signedFill.id)).closest("li")!;
    const network = () => within(item).getByRole("button", { name: "Check network record" });
    await userEvent.click(network());
    await within(item).findByText(finalRecord.finalizedHeight);
    if (problem === "after file advances") {
      readTradeAnchor.mockResolvedValueOnce(finalRecord).mockResolvedValueOnce({
        ...finalRecord, finalizedHeight: "4854", finalizedHash: "0x" + "77".repeat(32),
      });
      await userEvent.click(within(item).getByRole("button", { name: "Check trade file" }));
      await within(item).findByText("Trade matches the network file");
    }
    if (problem === "retry after failure") {
      readTradeAnchor.mockRejectedValueOnce(new Error("offline"));
      await userEvent.click(network());
      await within(item).findByText("Could not check this network record.");
    }
    const stale = { ...finalRecord, finalizedHash: "0x" + "55".repeat(32) };
    if (problem === "changed root") {
      stale.finalizedHeight = "4851";
      stale.outcomesRoot = "0x" + "ac".repeat(32);
    } else {
      stale.status = "revoked";
      if (problem !== "same height fork") stale.finalizedHeight = problem === "after file advances" ? "4852" : "4849";
    }
    readTradeAnchor.mockResolvedValueOnce(stale);
    const file = problem === "changed root";
    await userEvent.click(file ? within(item).getByRole("button", { name: "Check trade file" }) : network());
    const fail = file ? "Could not check the trade file." : "Could not check this network record.";
    expect(await within(item).findByText(fail)).toBeVisible();
    expect(archive).toHaveBeenCalledTimes(problem === "after file advances" ? 1 : 0);
    expect(csvRecords(await downloadHistoryCsv(download))[0]).toMatchObject({
      "Network record": fail, "Final network height": "", "Final network record ID": "",
    });
    const newer = { ...finalRecord, status: "disputed", finalizedHeight: "4855", finalizedHash: "0x" + "66".repeat(32) };
    readTradeAnchor.mockResolvedValueOnce(newer);
    await userEvent.click(network());
    expect(await within(item).findByText("This network record is in dispute.")).toBeVisible();
    expect(csvRecords(await downloadHistoryCsv(download))[0]["Final network record ID"]).toBe(newer.finalizedHash);
  });

  it("keeps a later index withdrawal separate from the block that previously proved inclusion", async () => {
    wallet.trade = "5Trade";
    lists = { ...ROWS, trades: [] };
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    serveTradeFile(signedFill);
    await userEvent.click(screen.getByRole("button", { name: read }));
    const item = (await screen.findByText(signedFill.id)).closest("li")!;
    await userEvent.click(within(item).getByRole("button", { name: "Check network record" }));
    await userEvent.click(await within(item).findByRole("button", { name: "Check trade file" }));
    await within(item).findByText("Trade matches the network file");
    const source = readHealth(healthFixture.data._metadata, "index");
    await act(async () => {
      db.setQueryData(withdrawnSnapshotKey("/history-index", source.genesisHash, source.deployment), new Set([signedFill.snapshotId]));
    });
    expect(await within(item).findByText("Network record withdrawn")).toBeVisible();
    expect(within(item).queryByText(finalRecord.finalizedHash)).toBeNull();
    for (const label of [download, "Export trades for these dates"]) {
      expect(csvRecords(await downloadHistoryCsv(label))[0]).toMatchObject({
        "Network record": "Network record withdrawn", "Final network height": "", "Final network record ID": "",
        "Gross in the coin's smallest units": "", "Net in the coin's smallest units": "",
      });
    }
  });

  it.each(["network", "file"])("clears prior evidence in both downloads while a new %s check is running", async mode => {
    wallet.trade = "5Trade";
    lists = { ...ROWS, trades: [] };
    readTradeAnchor.mockReset().mockResolvedValue(finalRecord);
    serveTradeFile(signedFill);
    await userEvent.click(screen.getByRole("button", { name: read }));
    const item = (await screen.findByText(signedFill.id)).closest("li")!;
    await userEvent.click(within(item).getByRole("button", { name: "Check network record" }));
    await userEvent.click(await within(item).findByRole("button", { name: "Check trade file" }));
    await within(item).findByText("Trade matches the network file");
    let finish!: (value: typeof finalRecord) => void;
    readTradeAnchor.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    await userEvent.click(within(item).getByRole("button", { name: mode === "network" ? "Check network record" : "Check trade file" }));
    const progress = mode === "network" ? "Checking network record" : "Checking trade file";
    expect(within(item).getByRole("button", { name: progress })).toBeDisabled();
    try {
      for (const label of [download, "Export trades for these dates"]) {
        const [row] = csvRecords(await downloadHistoryCsv(label));
        expect(row).toMatchObject({ "Network record": progress, "Final network height": "", "Final network record ID": "",
          "Gross in the coin's smallest units": "", "Net in the coin's smallest units": "" });
      }
    } finally {
      await act(async () => finish(finalRecord));
    }
  });

  it("exports signed inclusion and its observation height in the combined wallet CSV and clears them on recheck", async () => {
    wallet.trade = "5Trade";
    lists = { ...ROWS, trades: [] };
    const archive = serveTradeFile(signedFill);
    const newHead = { ...finalRecord, finalizedHeight: "4851", finalizedHash: "0x" + "45".repeat(32) };
    readTradeAnchor.mockReset().mockImplementation(async () => archive.mock.calls.length ? newHead : finalRecord);
    await userEvent.click(screen.getByRole("button", { name: read }));
    const item = (await screen.findByText(signedFill.id)).closest("li")!;
    await userEvent.click(within(item).getByRole("button", { name: "Check network record" }));
    await within(item).findByText(finalRecord.outcomesRoot);
    await userEvent.click(within(item).getByRole("button", { name: "Check trade file" }));
    expect(await within(item).findByText("Trade matches the network file")).toBeVisible();
    expect(within(item).getByText(newHead.finalizedHeight)).toBeVisible();
    const [combined] = csvRecords(await downloadHistoryCsv("Export trades for these dates"));
    expect(combined).toMatchObject({ "Network record": "Trade matches the network file", "Final network height": "4851",
      "Final network record ID": newHead.finalizedHash });
    readTradeAnchor.mockRejectedValue(new Error("offline"));
    await userEvent.click(within(item).getByRole("button", { name: "Check network record" }));
    expect(await within(item).findByText("Could not check this network record.")).toBeVisible();
    expect(within(item).queryByText("Trade matches the network file")).toBeNull();
    const [again] = csvRecords(await downloadHistoryCsv(download));
    expect(again).toMatchObject({ "Network record": "Could not check this network record.", "Final network height": "", "Final network record ID": "" });
  });

  it("reads the selected indexed trade's finalized commitment on demand and keeps file inclusion unchecked", async () => {
    const outcomesRoot = "0x" + "39".repeat(32);
    const finalizedHash = "0x" + "a3".repeat(32);
    readTradeAnchor.mockReset().mockResolvedValue({
      snapshotId: buy.snapshotId, blockNumber: buy.blockNumber, outcomesRoot, finalizedHash,
      finalizedHeight: "4850", governance: false, status: "accepted",
    });
    serve([page([buy], "done")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const list = await screen.findByRole("list", { name: "Indexed trades" });
    const receipt = within(list).getByRole("listitem");
    expect(readTradeAnchor).not.toHaveBeenCalled();
    await userEvent.click(within(receipt).getByRole("button", { name: "Check network record" }));
    expect(await within(receipt).findByText(outcomesRoot)).toBeVisible();
    expect(within(receipt).getByText(finalizedHash)).toBeVisible();
    expect(within(receipt).getByText("Final network record ID").nextElementSibling).toHaveTextContent(finalizedHash);
    expect(within(receipt).getByText("Final network height").nextElementSibling).toHaveTextContent("4850");
    expect(within(receipt).getByText("Trade file root").nextElementSibling).toHaveTextContent(outcomesRoot);
    expect(within(receipt).getByText("4850")).toBeVisible();
    expect(within(receipt).getByText("The trade file still needs a check.")).toBeVisible();
    expect(readTradeAnchor.mock.calls[0][0]).toMatchObject({
      genesis: healthFixture.data._metadata.genesisHash, snapshotId: buy.snapshotId, blockNumber: buy.blockNumber,
    });
    const [record] = csvRecords(await downloadHistoryCsv(download));
    expect(record).toMatchObject({ "Network record": "The trade file still needs a check.", "Final network height": "4850",
      "Final network record ID": finalizedHash });
  });

  it("carries a finalized withdrawal into the indexed receipt and download", async () => {
    readTradeAnchor.mockReset().mockResolvedValue({ status: "revoked", snapshotId: buy.snapshotId,
      blockNumber: buy.blockNumber, finalizedHeight: "4850", finalizedHash: buy.taker, outcomesRoot: buy.maker, governance: false });
    serve([page([buy], "done")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const receipt = within(await screen.findByRole("list", { name: "Indexed trades" })).getByRole("listitem");
    await userEvent.click(within(receipt).getByRole("button", { name: "Check network record" }));
    expect(await within(receipt).findByText("Network record withdrawn")).toBeVisible();
    expect(within(receipt).queryByText("The trade file still needs a check.")).toBeNull();
    const [record] = csvRecords(await downloadHistoryCsv(download));
    expect(record).toMatchObject({ "Network record": "Network record withdrawn", "Final network height": "4850",
      "Final network record ID": buy.taker });
    expect(within(receipt).getByText("4850")).toBeVisible();
    expect(within(receipt).queryByRole("button", { name: "Check network record" })).toBeNull();
  });

  it("distinguishes a disputed snapshot in the history of a wallet with a trading key", async () => {
    wallet.trade = "5Trade";
    readTradeAnchor.mockReset().mockResolvedValue({ status: "disputed", snapshotId: buy.snapshotId,
      blockNumber: buy.blockNumber, finalizedHeight: "4850", finalizedHash: buy.taker, outcomesRoot: buy.maker, governance: false });
    serve([page([buy], "done")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const receipt = screen.getByText(buy.id).closest("li")!;
    await userEvent.click(within(receipt).getByRole("button", { name: "Check network record" }));
    expect(await within(receipt).findByText("This network record is in dispute.")).toBeVisible();
    expect(within(receipt).queryByText("The trade file still needs a check.")).toBeNull();
  });

  it("reports an empty operator window for a selected fill without offering a file check", async () => {
    readTradeAnchor.mockReset().mockResolvedValue({ status: "accepted", snapshotId: buy.snapshotId, blockNumber: buy.blockNumber,
      finalizedHeight: "4850", finalizedHash: buy.taker, outcomesRoot: "0x" + "00".repeat(32), governance: false });
    serve([page([buy], "done")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const receipt = within(await screen.findByRole("list", { name: "Indexed trades" })).getByRole("listitem");
    await userEvent.click(within(receipt).getByRole("button", { name: "Check network record" }));
    expect(await within(receipt).findByText("This network record has no trades.")).toBeVisible();
    expect(within(receipt).getByText("4850")).toBeVisible();
    expect(csvRecords(await downloadHistoryCsv(download))[0]).toMatchObject({ "Network record": "This network record has no trades.",
      "Final network height": "4850", "Final network record ID": buy.taker });
    expect(within(receipt).queryByRole("button", { name: "Check trade file" })).toBeNull();
    expect(within(receipt).queryByText("The trade file still needs a check.")).toBeNull();
  });

  it("keeps finalized provenance with a dispute and clears it after a failed recheck", async () => {
    readTradeAnchor.mockReset().mockResolvedValueOnce({ status: "disputed", snapshotId: buy.snapshotId, blockNumber: buy.blockNumber,
      finalizedHeight: "4850", finalizedHash: buy.taker, outcomesRoot: buy.maker, governance: false })
      .mockRejectedValueOnce(new Error("offline"));
    serve([page([buy], "done")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const receipt = within(await screen.findByRole("list", { name: "Indexed trades" })).getByRole("listitem");
    await userEvent.click(within(receipt).getByRole("button", { name: "Check network record" }));
    expect(await within(receipt).findByText("This network record is in dispute.")).toBeVisible();
    expect(within(receipt).getByText("4850")).toBeVisible();
    expect(within(receipt).getByText(buy.taker)).toBeVisible();
    await userEvent.click(within(receipt).getByRole("button", { name: "Check network record" }));
    expect(await within(receipt).findByText("Could not check this network record.")).toBeVisible();
    expect(within(receipt).queryByText("4850")).toBeNull();
  });

  it("keeps an indexed receipt readable when its network commitment cannot be confirmed", async () => {
    readTradeAnchor.mockReset().mockRejectedValue(new Error("network record unavailable"));
    serve([page([buy], "done")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const receipt = within(await screen.findByRole("list", { name: "Indexed trades" })).getByRole("listitem");
    await userEvent.click(within(receipt).getByRole("button", { name: "Check network record" }));
    expect(await within(receipt).findByText("Could not check this network record.")).toBeVisible();
    expect(within(receipt).getByText(buy.id)).toBeVisible();
    expect(within(receipt).getByText("Network record").nextElementSibling).toHaveTextContent("Could not check this network record.");
    expect(within(receipt).getByRole("button", { name: "Check network record" })).toBeEnabled();
  });

  it("shows dated indexed wallet trades newest first with sell fees and exact proceeds", async () => {
    const gross = "90071992547409930123";
    serve([page([buy], "older", true), page([{ ...sell, quoteAmount: gross, revoked: true }], "latest")]);
    render(tree());
    expect(screen.queryByRole("list", { name: "Indexed trades" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: read }));
    const list = await screen.findByRole("list", { name: "Indexed trades" });
    const [sold, bought] = within(list).getAllByRole("listitem");
    expect(sold.querySelector("time")?.dateTime).toBe(through.toISOString());
    expect(bought.querySelector("time")?.dateTime).toBe(from.toISOString());
    expect(within(sold).getByText(sell.id)).toBeVisible();
    expect(within(sold).getByText("Order on the book")).toBeVisible();
    expect(within(sold).getByText("Sell", { exact: true })).toBeVisible();
    expect(within(sold).getByText(sell.makerFee)).toBeVisible();
    expect(within(sold).getByText((BigInt(gross) - BigInt(sell.makerFee)).toString())).toBeVisible();
    expect(within(sold).getByText("Network record withdrawn")).toBeVisible();
    expect(accountCalls).toHaveBeenCalledTimes(2);
  });

  it("keeps unknown buy receipts distinct from a measured wallet fee on the trade list", async () => {
    serve([page([buy], "one")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const list = await screen.findByRole("list", { name: "Indexed trades" });
    const bought = within(list).getByRole("listitem");
    expect(within(bought).getByText(buy.id)).toBeVisible();
    expect(within(bought).getByText("Order that matched it")).toBeVisible();
    expect(within(bought).getByText("Buy", { exact: true })).toBeVisible();
    expect(within(bought).getByText(buy.takerFee)).toBeVisible();
    expect(within(bought).queryByRole("group", { name: "Order on the book" })).toBeNull();
    expect(within(bought).queryByText(buy.makerFee)).toBeNull();
    expect(within(bought).getByText("Network record not checked")).toBeVisible();
    expect(within(bought).getByText(/buy totals|buy receipts|amount received.*(unknown|not known)/i)).toBeVisible();
  });

  it("shows both roles of a self-trade while counting the fill only once", async () => {
    const gross = "90071992547409930123";
    serve([page([{ ...sell, taker: sell.maker, quoteAmount: gross }], "one")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const list = await screen.findByRole("list", { name: "Indexed trades" });
    expect(list.children).toHaveLength(1);
    expect(screen.getByText("1 indexed trade.")).toBeVisible();
    expect(within(list).getAllByText(sell.id)).toHaveLength(1);
    expect(within(list).getByText("Order on the book")).toBeVisible();
    expect(within(list).getByText("Order that matched it")).toBeVisible();
    expect(within(list).getByText(sell.makerFee)).toBeVisible();
    expect(within(list).getByText(sell.takerFee)).toBeVisible();
    expect(within(list).getByText((BigInt(gross) - BigInt(sell.makerFee)).toString())).toBeVisible();
    expect(await downloadHistoryCsv(download)).toHaveLength(3);
  });

  it("clears visible indexed trade fills when the wallet or dates change", async () => {
    serve([page([buy], "one")]);
    const view = render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByRole("list", { name: "Indexed trades" })).toBeVisible();
    view.rerender(tree(through, through));
    expect(screen.queryByRole("list", { name: "Indexed trades" })).toBeNull();
    view.rerender(tree());
    expect(await screen.findByRole("list", { name: "Indexed trades" })).toBeVisible();
    wallet.main = sell.taker;
    view.rerender(tree());
    expect(screen.queryByRole("list", { name: "Indexed trades" })).toBeNull();
    expect(accountCalls).toHaveBeenCalledTimes(1);
  });

  it("pairs exact trade terms and each wallet receipt with its units", async () => {
    const gross = "90071992547409930123", fee = "90071992547409930122";
    serve([page([{ ...sell, makerFee: fee, quoteAmount: gross, revoked: true }], "one")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const list = await screen.findByRole("list", { name: "Indexed trades" });
    const item = within(list).getByRole("listitem");
    const fields = Object.fromEntries(Array.from(item.querySelectorAll("dt")).map(term => [term.textContent, term.nextElementSibling?.textContent]));
    expect(fields).toMatchObject({
      "Trade ID": sell.id, Market: sell.market, "Size (lots)": sell.lots, "Price (quote units per lot)": sell.price,
      "Quote sum in the coin's smallest units": gross, "Network record ID": sell.snapshotId, "Network height": sell.blockNumber,
      "Network record": "Network record withdrawn", Role: "Order on the book", Side: "Sell", "Coin received": "local:1",
      "Fee (smallest units)": fee, "Gross in the coin's smallest units": gross, "Net in the coin's smallest units": "1",
    });
    expect(fields["Date (UTC)"]).toContain(through.toISOString().slice(0, 10));
    expect(fields["Date (UTC)"]).toContain(through.toISOString().slice(11, 23));
    expect(within(item).queryByText(/buy totals|buy receipts/i)).toBeNull();
  });

  it("pages ten distinct fills locally and keeps the full range in its original CSV order", async () => {
    const records = Array.from({ length: 12 }, (_, i) => {
      const seq = String(200 + i);
      // Ascending log position with descending trade time. The final two are tied.
      return { ...buy, seq, id: `${seq}:${buy.makerOrder}:${buy.takerOrder}`, tsMs: String(Number(buy.tsMs) + Math.max(1, 12 - i - 1)),
        maker: i === 11 ? buy.taker : buy.maker };
    });
    serve([page(records, "all")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const list = await screen.findByRole("list", { name: "Indexed trades" });
    expect(list.children).toHaveLength(10);
    expect(list.children[0]).toHaveTextContent(records[0].id);
    expect(screen.getByText("Trades 1 to 10 of 12")).toBeVisible();
    expect(screen.getByRole("button", { name: "Newer trades" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Older trades" }));
    expect(list.children).toHaveLength(2);
    expect(list.children[0]).toHaveTextContent(records[11].id);
    expect(list.children[1]).toHaveTextContent(records[10].id);
    expect(screen.getByText("Trades 11 to 12 of 12")).toBeVisible();
    expect(screen.getByRole("button", { name: "Older trades" })).toBeDisabled();
    const [header, ...lines] = await downloadHistoryCsv(download);
    const column = header.split(",").indexOf("Trade ID");
    expect(lines.map(line => line.split(",")[column])).toEqual([...records.map(r => r.id), records[11].id]);
    await userEvent.click(screen.getByRole("button", { name: "Newer trades" }));
    expect(list.children[0]).toHaveTextContent(records[0].id);
    expect(accountCalls).toHaveBeenCalledTimes(1);
  });

  it("keeps the CSV buy disclosure beside the download, including on a page with only sells", async () => {
    const records = Array.from({ length: 11 }, (_, i) => {
      const record = i === 0 ? buy : sell;
      const seq = String(300 + i);
      return { ...record, seq, id: `${seq}:${record.makerOrder}:${record.takerOrder}`, tsMs: String(Number(buy.tsMs) + i) };
    });
    serve([page(records, "all")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const list = await screen.findByRole("list", { name: "Indexed trades" });
    expect(within(list).queryByText(/buy totals/i)).toBeNull();
    expect(screen.getByText("Buy totals are blank in the CSV.")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Older trades" }));
    expect(within(list).getByText(/buy totals are not known/i)).toBeVisible();
    expect(screen.getByText(/buy totals are blank/i)).toBeVisible();
    expect(screen.getByText("Last read from the index")).toBeVisible();
    expect(screen.getByText("The index was 2 behind its target height.")).toBeVisible();
  });

  it("shows no missing-buy warning when all wallet receipts were sells", async () => {
    serve([page([sell], "all")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByRole("list", { name: "Indexed trades" });
    expect(screen.queryByText(/buy totals|buy receipts/i)).toBeNull();
  });

  it("restores the newest trade page when returning to a different cached range", async () => {
    const records = Array.from({ length: 11 }, (_, i) => {
      const seq = String(400 + i);
      return { ...buy, seq, id: `${seq}:${buy.makerOrder}:${buy.takerOrder}` };
    });
    serve([page(records, "all"), page(records, "shorter")]);
    const view = render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByRole("list", { name: "Indexed trades" });
    view.rerender(tree(from, from));
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByRole("list", { name: "Indexed trades" });
    await userEvent.click(screen.getByRole("button", { name: "Older trades" }));
    expect(screen.getByText("Trades 11 to 11 of 11")).toBeVisible();
    view.rerender(tree());
    expect(screen.getByText("Trades 1 to 10 of 11")).toBeVisible();
    expect(accountCalls).toHaveBeenCalledTimes(2);
  });

  function recentFill(id: string, tsMs: number, side: "Bid" | "Ask" = "Bid") {
    return { ...ROWS.trades[0], tradeId: id, timestamp: new Date(tsMs), side, base_qty: "0.004",
      market: { ...MARKET, id: buy.market, name: "UNIT/Q", baseAsset: { id: "native", ticker: "UNIT" },
        quoteAsset: { id: "local:1", ticker: "Q" } } };
  }

  it("reads a new funding wallet even when both wallets select the same device key", async () => {
    vi.mocked(useTradeHistory).mockImplementation(readTrades);
    wallet.trade = "shared-device-key";
    lists = { ...ROWS, trades: [recentFill(buy.id, from.getTime())] };
    serve([]);
    const view = render(tree());
    try {
      await screen.findByText("UNIT/Q");
      wallet.main = sell.taker;
      lists = { ...ROWS, trades: [] };
      view.rerender(tree());
      expect(screen.queryByText("UNIT/Q")).toBeNull();
      expect(await screen.findByText(/^No recent trades (on|from) 20/)).toBeVisible();
    } finally {
      view.unmount();
      vi.mocked(useTradeHistory).mockReset();
    }
  });

  it("labels the source of each trade and retains unmatched legacy records and both source exports", async () => {
    wallet.trade = "5Trade";
    const unmatched = { ...recentFill("old-format", from.getTime()), market: { ...MARKET, name: "Older pair" } };
    const onlyRecent = recentFill("103:21:103", from.getTime() + 200);
    lists = { ...ROWS, trades: [recentFill(buy.id, from.getTime()), onlyRecent, unmatched] };
    serve([page([buy], "one")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const combined = await screen.findByRole("list", { name: "Trades for these dates" });
    const [recent, indexed] = within(combined).getAllByRole("listitem");
    expect(within(recent).getByText("Exchange record")).toBeVisible();
    expect(within(recent).getByText("UNIT/Q")).toBeVisible();
    expect(within(recent).getByText("0.800")).toBeVisible();
    expect(within(recent).getByText("0.004")).toBeVisible();
    expect(within(indexed).getByText("Index record")).toBeVisible();
    expect(screen.getByText("Older pair")).toBeVisible();
    expect(screen.getByText("Some exchange trades could not be matched by ID and time.")).toBeVisible();
    expect(await downloadHistoryCsv("Export recent trades")).toHaveLength(4);
    const [, ...exported] = await downloadHistoryCsv(download);
    expect(exported.map(line => line.split(",")[0])).toEqual([buy.id]);
  });

  it("keeps recent and indexed downloads distinct across a mixed page boundary", async () => {
    wallet.trade = "5Trade";
    const recent = Array.from({ length: 10 }, (_, i) =>
      recentFill(`${200+i}:1:2`, from.getTime() + 1 + i));
    lists = { ...ROWS, trades: [recentFill(buy.id, from.getTime()), ...recent] };
    serve([page([buy], "all")]);
    render(tree());
    const recentDownload = "Export recent trades";
    expect(screen.getByRole("button", { name: recentDownload })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: read }));
    const list = await screen.findByRole("list", { name: "Trades for these dates" });
    expect(list.children).toHaveLength(10);
    expect(list.children[0]).toHaveTextContent(recent[9].tradeId);
    expect(screen.queryByText("Some exchange trades could not be matched by ID and time.")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Older trades" }));
    expect(list.children).toHaveLength(1);
    expect(list.children[0]).toHaveTextContent(buy.id);
    expect(await downloadHistoryCsv(recentDownload)).toHaveLength(12);
    const allRows = csvRecords(await downloadHistoryCsv(combinedDownload));
    expect(allRows.map(row => row["Trade ID"])).toEqual([...recent].reverse().map(fill => fill.tradeId).concat(buy.id));
    expect(await downloadHistoryCsv(download)).toHaveLength(2);
    expect(accountCalls).toHaveBeenCalledTimes(1);
  });

  // Build the recent receipt through the gateway mapper. The index reports raw units and lot
  // counts, while the gateway's wallet receipt reports decimal strings in the received coin.
  function matchedBuy() {
    const base = { id: "native", ticker: "UNIT", name: "Unit", decimal: 12 };
    const quote = { id: "local:1", ticker: "Q", name: "Quote", decimal: 6 };
    const lot = 2251799813685248251n;
    const gross = String(lot * BigInt(buy.lots));
    const net = String(BigInt(gross) - BigInt(buy.takerFee));
    const { terms, market } = toMarket({ id: buy.market, base: base.id, quote: quote.id, tick: "1",
      lot: String(lot), min_notional: "1", maker_fee_bps: 10, taker_fee_bps: 20, enabled: true }, base, quote);
    const trade = toUserTrade({ seq: Number(buy.seq), ts_ms: from.getTime(), market: buy.market, price: buy.price,
      lots: buy.lots, base_amount: gross, quote_amount: buy.quoteAmount, maker_order_id: Number(buy.makerOrder),
      taker_order_id: Number(buy.takerOrder), maker_side: "sell", maker: buy.maker, taker: buy.taker,
      maker_fee: buy.makerFee, taker_fee: buy.takerFee }, terms, market, buy.taker);
    return { trade, gross, net };
  }

  const combinedDownload = "Export trades for these dates";
  function csvRecords(lines: string[]) {
    const [header, ...data] = lines;
    const columns = header.split(",");
    return data.map(line => Object.fromEntries(line.split(",").map((value, i) => [columns[i], value])));
  }

  it.each(["no index", "failed index"])("saves the dated recent-only trades read with unknown full count (%s)", async mode => {
    wallet.trade = "5Trade";
    const time = through.getTime() + 2000;
    const checked = { trades: [], isLoading: false, isError: false, checkedAt: time,
      hasUndated: true, observedDates: { earliest: new Date(from.getTime() - 1000).toISOString(), latest: new Date(time - 1).toISOString() } };
    const label = "Save recent read details";
    vi.mocked(useTradeHistory).mockReturnValue(checked as unknown as ReturnType<typeof useTradeHistory>);
    try {
      if (mode === "no index") historySource = { state: "none" };
      serve([{ errors: [{ message: "index offline" }] }]);
      const view = render(tree());
      if (mode === "failed index") {
        expect(screen.queryByRole("button", { name: label })).toBeNull();
        await userEvent.click(screen.getByRole("button", { name: read }));
        await screen.findByRole("button", { name: label });
      }
      const [head, line, ...extra] = await downloadHistoryCsv(label);
      expect(extra).toHaveLength(0);
      const cells = line.split(",");
      const row = Object.fromEntries(head.split(",").map((key, i) => [key, cells[i]]));
      expect(row).toMatchObject({ "History list": "Trade History", "Wallet for this file": buy.taker,
        "Network genesis hash": healthFixture.data._metadata.genesisHash, "Recent matches": "0",
        "Matching records": "", "Range start (UTC)": from.toISOString(), "Range end (UTC)": through.toISOString(),
        "Exchange last read (UTC)": new Date(time).toISOString(), "Index last read (UTC)": "", "Index height": "",
        "Earliest record read (UTC)": checked.observedDates.earliest, "Latest record read (UTC)": checked.observedDates.latest });
      expect(row["Rows shown"]).toMatch(/full count is unknown/i);
      expect(row["Rows shown"]).toContain("Some records had no date and were left out of this range.");
      expect(row["Rows shown"]).toContain(mode === "no index" ? "No index read." : "The index read failed.");
      vi.mocked(useTradeHistory).mockReturnValue({ ...checked, isError: true } as unknown as ReturnType<typeof useTradeHistory>);
      view.rerender(tree());
      expect(screen.queryByRole("button", { name: label })).toBeNull();
    } finally { vi.mocked(useTradeHistory).mockReset(); }
  });

  it("explains which recent trades the history tab skips when its visible count is zero", async () => {
    historySource = { state: "none" }; wallet.trade = "5Trade";
    vi.mocked(useTradeHistory).mockImplementation(readTrades);
    lists = { ...ROWS, trades: [{ ...recentFill(buy.id, from.getTime()), isReverted: true }] };
    const view = render(tree());
    try {
      await screen.findByRole("button", { name: "Save recent read details" });
      const [, row] = await downloadHistoryCsv("Save recent read details");
      expect(row).toContain(from.toISOString());
      expect(row).toContain("This list skips trades that were rolled back.");
      expect(screen.getByText("This list skips trades that were rolled back.")).toBeVisible();
    } finally { view.unmount(); vi.mocked(useTradeHistory).mockReset(); }
  });

  it("saves the observed sources for an empty trades range without creating a history row", async () => {
    wallet.trade = "5Trade";
    const recent = through.getTime() + 2000;
    vi.mocked(useTradeHistory).mockReturnValue({ trades: [], isLoading: false, isError: false,
      hasUndated: false, checkedAt: recent } as unknown as ReturnType<typeof useTradeHistory>);
    try {
      serve([page([], null)]);
      render(tree());
      expect(screen.queryByRole("button", { name: "Save details for these dates" })).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByText("The index returned no trades for these dates.");
      const indexTime = screen.getByText("Last read from the index").nextElementSibling?.getAttribute("datetime");
      expect(indexTime).toBeTruthy();
      const row = await emptyRangeReport();
      expect(row).toMatchObject({
        "History list": "Trade History", "Matching records": "0", "Wallet for this file": buy.taker,
        "Network genesis hash": healthFixture.data._metadata.genesisHash,
        "Range start (UTC)": from.toISOString(), "Range end (UTC)": through.toISOString(),
        "Exchange last read (UTC)": new Date(recent).toISOString(), "Index last read (UTC)": indexTime,
        "Index height": "4840", "Index target height": "4842", "Index height gap": "2",
      });
      expect(row["Rows shown"]).toMatch(/index/i);
      expect(row["Rows shown"]).toMatch(/exchange/i);
      expect(screen.queryByRole("button", { name: combinedDownload })).toBeNull();
    } finally { vi.mocked(useTradeHistory).mockReset(); }
  });

  it("limits an empty trades report to the index when only the funding wallet is available", async () => {
    serve([page([], null)]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByText("The index returned no trades for these dates.");
    expect(screen.getByText("The count in this file comes from the index only.")).toBeVisible();
    const row = await emptyRangeReport();
    expect(row["Matching records"]).toBe("0");
    expect(row["Exchange last read (UTC)"]).toBe("");
    expect(row["Index last read (UTC)"]).toBe(screen.getByText("Last read from the index").nextElementSibling?.getAttribute("datetime"));
    expect(row["Rows shown"]).toMatch(/only (?:the )?index|index only/i);
  });

  it("qualifies undated exchange trades in empty range details and removes the report when a dated trade arrives", async () => {
    wallet.trade = "5Trade";
    const recent = { trades: [], checkedAt: through.getTime(), hasUndated: true, isLoading: false, isError: false };
    vi.mocked(useTradeHistory).mockReturnValue(recent as unknown as ReturnType<typeof useTradeHistory>);
    try {
      serve([page([], null)]);
      const view = render(tree());
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByText("The index returned no trades for these dates.");
      expect((await emptyRangeReport())["Rows shown"]).toContain("Some records had no date and were left out of this range.");
      vi.mocked(useTradeHistory).mockReturnValue({ ...recent, trades: [recentFill(buy.id, from.getTime())] } as unknown as ReturnType<typeof useTradeHistory>);
      view.rerender(tree());
      expect(screen.queryByRole("button", { name: "Save details for these dates" })).toBeNull();
      expect(screen.getByRole("button", { name: combinedDownload })).toBeVisible();
    } finally { vi.mocked(useTradeHistory).mockReset(); }
  });

  it("keeps a first offline trade read unknown and adds the observed exchange window after reconnection", async () => {
    wallet.trade = "5Trade";
    vi.mocked(useTradeHistory).mockImplementation(readTrades);
    const before = from.getTime() - 1000, after = through.getTime() + 1000;
    lists = { ...ROWS, trades: [recentFill("99:1:2", before), recentFill("103:1:2", after)] };
    const online = onlineManager.isOnline();
    onlineManager.setOnline(false);
    serve([page([], null)]);
    const view = render(tree());
    try {
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByRole("button", { name: "Save details for these dates" });
      expect(screen.queryByText(/^No recent trades (on|from) 20/)).toBeNull();
      expect(screen.getByText("Your trades will load when you are back online.")).toBeVisible();
      const partial = await emptyRangeReport();
      expect(partial["Exchange last read (UTC)"]).toBe("");
      expect(partial["Earliest record read (UTC)"]).toBe("");
      expect(partial["Latest record read (UTC)"]).toBe("");
      await act(async () => onlineManager.setOnline(true));
      await screen.findByText("Last read from the exchange");
      const full = await emptyRangeReport();
      expect(full["Earliest record read (UTC)"]).toBe(new Date(before).toISOString());
      expect(full["Latest record read (UTC)"]).toBe(new Date(after).toISOString());
      expect(full["Matching records"]).toBe("0");
      expect(full["Rows shown"]).toContain("Older trades may be missing.");
    } finally { view.unmount(); onlineManager.setOnline(online); vi.mocked(useTradeHistory).mockReset(); }
  });

  it("keeps an offline exchange trade read out of a combined CSV with nonempty index results", async () => {
    wallet.trade = "5Trade";
    vi.mocked(useTradeHistory).mockImplementation(readTrades);
    const online = onlineManager.isOnline(); onlineManager.setOnline(false);
    lists = { ...ROWS, trades: [] };
    serve([page([buy], "one")]);
    const view = render(tree());
    try {
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByRole("button", { name: download });
      expect(screen.queryByRole("button", { name: combinedDownload })).toBeNull();
      expect(screen.getByText("Your trades will load when you are back online.")).toBeVisible();
      await act(async () => onlineManager.setOnline(true));
      expect(await screen.findByRole("button", { name: combinedDownload })).toBeVisible();
    } finally { view.unmount(); onlineManager.setOnline(online); vi.mocked(useTradeHistory).mockReset(); }
  });

  it("names the coins and gives whole amounts for trades from the index, as for the exchange", async () => {
    wallet.trade = "5Trade"; lists = { ...ROWS, trades: [] };
    const base = { id: "native", ticker: "UNIT", name: "Unit", decimal: 12 }, quote = { id: "local:1", ticker: "Q", name: "Quote", decimal: 6 };
    const { market } = toMarket({ id: buy.market, base: base.id, quote: quote.id, tick: "1", lot: "100000000000", min_notional: "1",
      maker_fee_bps: 10, taker_fee_bps: 20, enabled: true }, base, quote);
    serve([page([buy, sell], "both")]);
    render(<MarketsContext value={{ ...noMarkets, markets: [market], assets: [base, quote], isReady: true, enable: async () => {} }}>{tree()}</MarketsContext>);
    await userEvent.click(screen.getByRole("button", { name: read }));
    for (const name of [download, combinedDownload]) {
      await screen.findByRole("button", { name });
      const rows = Object.fromEntries(csvRecords(await downloadHistoryCsv(name)).map(row => [row["Trade ID"], row]));
      expect(rows[buy.id], name).toMatchObject({ Market: market.name, "Market ID": market.id, "Coin received": "UNIT", "Coin received ID": "native", "Coin received decimals": "12",
        "Base coin": "UNIT", "Quote coin": "Q", Price: "25", "Amount traded": "4", "Quote total": "100", "Before fee": "4", "Trade fee": "0.04", "After fee": "3.96",
        "Gross in the coin's smallest units": "4000000000000", "Amount note": HISTORY.lotAmounts });
      expect(screen.queryByText(HISTORY.marketUnlisted)).toBeNull();
      expect(rows[sell.id], name).toMatchObject({ "Coin received": "Q", "Coin received ID": "local:1", "Coin received decimals": "6",
        Price: "25.1", "Amount traded": "1.5", "Quote total": "37.65", "Before fee": "37.65", "Trade fee": "0.03765", "After fee": "37.61235", "Amount note": HISTORY.lotAmounts });
    }
  });
  it("gives the size and price of the receipt, not of the current lot size, and the size of a trade with yourself once", async () => {
    wallet.trade = "5Trade";
    const { trade } = matchedBuy();
    const own = { ...sell, taker: sell.maker };
    const lot = { ...trade.market, orderTerms: { ...(trade.market as { orderTerms: object }).orderTerms, lot: "100000000000" } };
    vi.mocked(useTradeHistory).mockReturnValue({ trades: [trade], isLoading: false, isError: false } as ReturnType<typeof useTradeHistory>);
    serve([page([buy, own], "both")]);
    try {
      render(<MarketsContext value={{ ...noMarkets, markets: [lot as never], isReady: true, enable: async () => {} }}>{tree()}</MarketsContext>);
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByRole("button", { name: download });
      const rows = csvRecords(await downloadHistoryCsv(download));
      const bought = rows.find(row => row["Trade ID"] === buy.id)!;
      expect(bought).toMatchObject({ "Amount traded": trade.base_qty, "Before fee": trade.received!.gross, "Quote total": "100" });
      expect(Number(bought.Price)).toBeCloseTo(100 / Number(trade.base_qty), 12);
      expect(bought["Amount note"]).toBe(HISTORY.matchedBuyTotals);
      expect(rows.filter(row => row["Trade ID"] === own.id).map(row => [row["Amount traded"], row["Quote total"]])).toEqual([["1.5", "37.65"], ["", ""]]);
    } finally { vi.mocked(useTradeHistory).mockReset(); }
  });
  it("names the received coin of a sale from the exchange", async () => {
    wallet.trade = "5Trade";
    const { trade } = matchedBuy();
    const sold = { ...trade, tradeId: "102:21:102", side: "Ask" as const, received: { coin: "Q", gross: "100", fee: "0.1", net: "99.9" } };
    vi.mocked(useTradeHistory).mockReturnValue({ trades: [sold], checkedAt: through.getTime(), isLoading: false, isError: false } as unknown as ReturnType<typeof useTradeHistory>);
    serve([page([], null)]);
    try {
      render(tree());
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByRole("button", { name: combinedDownload });
      expect(csvRecords(await downloadHistoryCsv(combinedDownload))[0]).toMatchObject({ "Coin received": "Q", "Coin received ID": "local:1", "Coin received decimals": "6" });
    } finally { vi.mocked(useTradeHistory).mockReset(); }
  });
  it("leaves the names and whole amounts blank for a market that is not listed", async () => {
    serve([page([buy], "one")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByRole("button", { name: download });
    expect(screen.getByText(HISTORY.marketUnlisted)).toBeVisible();
    expect(csvRecords(await downloadHistoryCsv(download))[0]).toMatchObject({ Market: buy.market, "Coin received": "native", "Coin received ID": "native",
      "Coin received decimals": "", Price: "", "Amount traded": "", "Quote total": "", "Before fee": "", "Trade fee": "", "After fee": "" });
  });

  it("exports one reconciled trade range with exact receipts, source coverage and both read times", async () => {
    wallet.trade = "5Trade";
    const { trade, gross, net } = matchedBuy();
    const recentOnly = { ...trade, tradeId: "102:21:102", timestamp: new Date(from.getTime() + 1) };
    const readAt = through.getTime() + 2000;
    vi.mocked(useTradeHistory).mockReturnValue({ trades: [trade, recentOnly], checkedAt: readAt,
      hasUndated: true, isLoading: false, isError: false } as ReturnType<typeof useTradeHistory>);
    serve([page([buy, { ...sell, snapshotId: "13", revoked: true }], "both")]);
    try {
      render(tree());
      expect(screen.queryByRole("button", { name: combinedDownload })).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByRole("list", { name: "Trades for these dates" });
      const indexRows = csvRecords(await downloadHistoryCsv(download));
      const recentRows = csvRecords(await downloadHistoryCsv("Export recent trades"));
      expect(indexRows).toHaveLength(2);
      expect(recentRows).toHaveLength(2);
      const rows = csvRecords(await downloadHistoryCsv(combinedDownload));
      expect(rows.map(row => row["Trade ID"]).sort()).toEqual([buy.id, sell.id, recentOnly.tradeId].sort());
      const byId = Object.fromEntries(rows.map(row => [row["Trade ID"], row]));
      expect(byId[buy.id]).toMatchObject({
        "Record source": "Index record", "Gross in the coin's smallest units": gross, "Net in the coin's smallest units": net,
      });
      expect(byId[sell.id]).toMatchObject({ "Record source": "Index record", "Network record": "Network record withdrawn" });
      expect(byId[recentOnly.tradeId]).toMatchObject({
        "Record source": "Exchange record", "Date (UTC)": recentOnly.timestamp.toISOString(), "Network record": "Network record not checked",
      });
      for (const row of rows) {
        expect(row["Range start (UTC)"]).toBe(from.toISOString());
        expect(row["Range end (UTC)"]).toBe(through.toISOString());
        expect(row["Exchange last read (UTC)"]).toBe(new Date(readAt).toISOString());
        expect(row["Index last read (UTC)"]).toBe(indexRows[0]["Last read (UTC)"]);
        expect(row["Rows shown"]).toContain("Older trades may be missing.");
        expect(row["Rows shown"]).toContain("Some records had no date");
        expect(row["Rows shown"]).toContain("All trade pages returned by the index for these dates.");
      }
    } finally {
      vi.mocked(useTradeHistory).mockReset();
    }
  });

  it("exports exact exchange amounts in coin units for a recent-only fill and names unreadable IDs left out", async () => {
    wallet.trade = "5Trade";
    const { trade } = matchedBuy();
    const legacy = { ...trade, tradeId: "old" };
    lists = { ...ROWS, trades: [trade, legacy] };
    serve([page([], null)]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByText("The index returned no trades for these dates.");
    const rows = csvRecords(await downloadHistoryCsv(combinedDownload));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      "Trade ID": trade.tradeId, Market: trade.market.name, Side: "Buy", Role: "Order that matched it",
      "Size (lots)": buy.lots, "Price (quote units per lot)": buy.price, "Coin received": trade.received!.coin,
      Price: trade.priceText, "Amount traded": trade.base_qty, "Base coin": "UNIT", "Quote coin": "Q",
      "Quote total": trade.quote_qty, "Before fee": trade.received!.gross, "Trade fee": trade.received!.fee, "After fee": trade.received!.net,
      "Gross in the coin's smallest units": "", "Fee (smallest units)": "", "Net in the coin's smallest units": "",
      "Network record ID": "", "Exchange last read (UTC)": "", "Index height gap": "2",
    });
    expect(rows[0]["Rows shown"]).toContain("Some exchange trades could not be matched by ID and time.");
    expect(rows[0]["Rows shown"]).toContain("See the recent trades CSV for rows left out of this file.");
    expect(await downloadHistoryCsv("Export recent trades")).toHaveLength(3);
  });

  it("exports indexed trades after a successful empty exchange read and carries a withdrawal lookup gap", async () => {
    wallet.trade = "5Trade";
    lists = { ...ROWS, trades: [] };
    serveSnapshotReads([page([sell], "end")], [{ errors: [{ message: "offline" }] }]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByText(revocationGap);
    const [row] = csvRecords(await downloadHistoryCsv(combinedDownload));
    expect(row).toMatchObject({ "Trade ID": sell.id, "Record source": "Index record", "Withdrawn records": revocationGap,
      "Index height": "4840", "Index target height": "4842", "Index height gap": "2" });
  });

  it("retains the pair symbol and unknown side in an older exchange receipt", async () => {
    wallet.trade = "5Trade";
    lists = { ...ROWS, trades: [{ ...recentFill("102:21:102", from.getTime()), market: undefined,
      symbol: "OLD/Q", side: undefined, priceText: "1.000000000000000001" }] };
    serve([page([], null)]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const item = within(await screen.findByRole("list", { name: "Trades for these dates" })).getByRole("listitem");
    expect(within(item).queryByText("Sell")).toBeNull();
    const [source] = csvRecords(await downloadHistoryCsv("Export recent trades"));
    expect(source).toMatchObject({ Pair: "OLD/Q", Side: "" });
    const [record] = csvRecords(await downloadHistoryCsv(combinedDownload));
    expect(record).toMatchObject({ Market: "OLD/Q", Side: "", Price: "1.000000000000000001",
      "Before fee": "", "Trade fee": "", "After fee": "", "Size (lots)": "" });
  });

  it.each(["receipt", "market ID"] as const)("allows identical exchange repeats once but withholds a mixed export for a conflicting %s", async field => {
    wallet.trade = "5Trade";
    const { trade } = matchedBuy();
    lists = { ...ROWS, trades: [trade, { ...trade }] };
    serve([page([], null)]);
    const view = render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const rows = csvRecords(await downloadHistoryCsv(combinedDownload));
    expect(rows.map(row => row["Trade ID"])).toEqual([trade.tradeId]);
    const different = field === "market ID" ? { ...trade, market: { ...trade.market, id: "another-market" } }
      : { ...trade, received: { ...trade.received, net: "0" } };
    lists = { ...ROWS, trades: [trade, different] };
    view.rerender(tree());
    expect(screen.queryByRole("button", { name: combinedDownload })).toBeNull();
    expect(screen.getByText("Two exchange records disagree on the same trade. Check the recent trades CSV.")).toBeVisible();
    expect(await downloadHistoryCsv("Export recent trades")).toHaveLength(3);
  });

  it("keeps both wallet receipts in a reconciled self-trade export and reports fill size once", async () => {
    wallet.trade = "5Trade";
    lists = { ...ROWS, trades: [recentFill(sell.id, through.getTime())] };
    serve([page([{ ...sell, taker: sell.maker, revoked: true }], "one")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByRole("list", { name: "Trades for these dates" });
    const rows = csvRecords(await downloadHistoryCsv(combinedDownload));
    expect(rows.map(row => row["Trade ID"])).toEqual([sell.id, sell.id]);
    expect(rows.map(row => row.Role).sort()).toEqual(["Order on the book", "Order that matched it"]);
    expect(rows.map(row => row["Size (lots)"]).filter(Boolean)).toEqual([sell.lots]);
    expect(rows.map(row => row["Fee (smallest units)"]).sort()).toEqual([sell.makerFee, sell.takerFee].sort());
    expect(rows.every(row => row["Network record"] === "Network record withdrawn")).toBe(true);
  });

  it("shows exact buy proceeds from a matched wallet receipt and identifies the source", async () => {
    wallet.trade = "5Trade";
    const { trade, gross, net } = matchedBuy();
    lists = { ...ROWS, trades: [trade] };
    serve([page([buy], "one")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const list = await screen.findByRole("list", { name: "Trades for these dates" });
    const receipt = within(list).getByRole("group", { name: "Order that matched it" });
    expect(within(receipt).getByText(gross)).toBeVisible();
    expect(within(receipt).getByText(net)).toBeVisible();
    expect(within(receipt).getByText("The buy totals come from the exchange receipt for this trade.")).toBeVisible();
    expect(within(receipt).getByText(buy.takerFee)).toBeVisible();
    expect(screen.queryByText("Buy totals are blank in the CSV.")).toBeNull();
    expect(within(list).getByText("Network record not checked")).toBeVisible();
  });

  it.each(["failed", "loading"])("removes matched amounts from the list and download when the exchange read is %s", async state => {
    wallet.trade = "5Trade";
    const { trade, gross } = matchedBuy();
    let ready = true;
    vi.mocked(useTradeHistory).mockImplementation(() => ({
      trades: [trade], isLoading: !ready && state === "loading", isError: !ready && state === "failed",
    } as ReturnType<typeof useTradeHistory>));
    serve([page([{ ...buy, revoked: true }], "one")]);
    const view = render(tree());
    try {
      await userEvent.click(screen.getByRole("button", { name: read }));
      expect(await screen.findByText(gross)).toBeVisible();
      expect(screen.getByText("Network record withdrawn")).toBeVisible();
      expect(screen.getByRole("button", { name: combinedDownload })).toBeVisible();
      ready = false;
      view.rerender(tree());
      expect(screen.queryByRole("button", { name: combinedDownload })).toBeNull();
      expect(screen.queryByText(gross)).toBeNull();
      const [header, row] = await downloadHistoryCsv(download);
      expect(row.split(",")[header.split(",").indexOf("Gross in the coin's smallest units")]).toBe("");
      expect(screen.getByText("Network record withdrawn")).toBeVisible();
    } finally {
      view.unmount();
      vi.mocked(useTradeHistory).mockReset();
    }
  });

  it.each(["price", "lots", "role"] as const)("withholds buy totals when the gateway execution disagrees on %s", async field => {
    wallet.trade = "5Trade";
    const { trade, gross } = matchedBuy();
    lists = { ...ROWS, trades: [trade] };
    const changed = field === "role"
      ? { ...buy, maker: buy.taker, taker: buy.maker, makerSide: "buy", makerFee: buy.takerFee }
      : { ...buy, [field]: String(BigInt(buy[field]) + 1n) };
    serve([page([changed], "one")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const list = await screen.findByRole("list", { name: "Trades for these dates" });
    expect(within(list).queryByText(gross)).toBeNull();
    expect(within(list).getByText("Buy totals are not known. The index gives the size in lots.")).toBeVisible();
  });

  it("exports only matched buy proceeds and keeps an unrelated buy explicitly unknown", async () => {
    wallet.trade = "5Trade";
    const { trade, gross, net } = matchedBuy();
    const other = { ...buy, id: "101:97:101", seq: "101", takerOrder: "101", tsMs: String(from.getTime()+1) };
    lists = { ...ROWS, trades: [trade, { ...trade, tradeId: other.id, side: "Ask", timestamp: new Date(Number(other.tsMs)) }] };
    serve([page([buy, other], "both")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByRole("list", { name: "Trades for these dates" });
    expect(screen.getByText("Buy totals are blank for trades without a matching receipt.")).toBeVisible();
    const [header, known, unknown] = await downloadHistoryCsv(download);
    const receiptCells = (line: string) => ["Gross in the coin's smallest units", "Net in the coin's smallest units", "Amount note"]
      .map(label => line.split(",")[header.split(",").indexOf(label)]);
    expect(receiptCells(known)).toEqual([gross, net, "The buy totals come from the exchange receipt for this trade."]);
    expect(receiptCells(unknown)).toEqual(["", "", "Buy totals are blank. The index gives the size in lots."]);
  });

  it("reconciles overlapping recent and indexed trades into one dated entry per fill", async () => {
    wallet.trade = "5Trade";
    const middle = Number(buy.tsMs) + 1000, recentOnly = "102:20:102";
    lists = { ...ROWS, trades: [recentFill(buy.id, Number(buy.tsMs)), recentFill(recentOnly, middle)] };
    serve([page([buy, { ...sell, revoked: true }], "all")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const combined = await screen.findByRole("list", { name: "Trades for these dates" });
    const items = Array.from(combined.children) as HTMLElement[];
    expect(items).toHaveLength(3);
    expect(items.map(item => item.querySelector("time")?.dateTime)).toEqual([through.toISOString(), new Date(middle).toISOString(), from.toISOString()]);
    expect(within(items[0]).getByText(sell.id)).toBeVisible();
    expect(within(items[0]).getByText("Network record withdrawn")).toBeVisible();
    expect(within(items[1]).getByText(recentOnly)).toBeVisible();
    expect(within(items[1]).getByText("Network record not checked")).toBeVisible();
    expect(within(items[2]).getByText(buy.id)).toBeVisible();
    expect(within(items[2]).getByText(buy.takerFee)).toBeVisible();
    // An older copy must also disappear from the original recent table.
    expect(document.querySelectorAll(`time[datetime="${from.toISOString()}"]`)).toHaveLength(1);
  });

  it("keeps different trade IDs at the same time and retains a withdrawn overlap once", async () => {
    wallet.trade = "5Trade";
    const other = "999:50:999";
    lists = { ...ROWS, trades: [recentFill(sell.id, through.getTime(), "Ask"), recentFill(other, through.getTime())] };
    serve([page([{ ...sell, revoked: true }], "all")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const combined = await screen.findByRole("list", { name: "Trades for these dates" });
    expect(combined.children).toHaveLength(2);
    expect(within(combined).getAllByText(sell.id)).toHaveLength(1);
    expect(within(combined).getByText(other)).toBeVisible();
    expect(within(combined).getByText("Network record withdrawn")).toBeVisible();
    expect(document.querySelectorAll(`time[datetime="${through.toISOString()}"]`)).toHaveLength(2);
  });

  it("keeps both wallet receipts when the exchange and index report the same self-trade", async () => {
    wallet.trade = "5Trade";
    lists = { ...ROWS, trades: [recentFill(sell.id, through.getTime(), "Ask")] };
    serve([page([{ ...sell, taker: sell.maker }], "self")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const list = await screen.findByRole("list", { name: "Trades for these dates" });
    const item = within(list).getByRole("listitem");
    const maker = within(item).getByRole("group", { name: "Order on the book" });
    const taker = within(item).getByRole("group", { name: "Order that matched it" });
    expect(within(maker).getByText(sell.makerFee)).toBeVisible();
    expect(within(taker).getByText(sell.takerFee)).toBeVisible();
    expect(screen.getAllByText(sell.id)).toHaveLength(1);
  });

  it("clears the combined trade list when the connected wallet changes", async () => {
    wallet.trade = "5Trade";
    lists = { ...ROWS, trades: [recentFill(buy.id, from.getTime())] };
    serve([page([buy], "all")]);
    const view = render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    const combined = await screen.findByRole("list", { name: "Trades for these dates" });
    expect(within(combined).getByText(buy.id)).toBeVisible();
    wallet.main = sell.taker;
    lists = { ...ROWS, trades: [] };
    view.rerender(tree());
    expect(screen.queryByText(buy.id)).toBeNull();
    expect(screen.queryByText(buy.takerFee)).toBeNull();
    expect(accountCalls).toHaveBeenCalledTimes(1);
  });

  it("keeps a recent fill readable when the selected index range fails", async () => {
    wallet.trade = "5Trade";
    lists = { ...ROWS, trades: [recentFill(buy.id, from.getTime())] };
    serve([{}]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("Could not read these records. Try again.")).toBeVisible();
    expect(screen.getByText(buy.id)).toBeVisible();
    expect(document.querySelectorAll(`time[datetime="${from.toISOString()}"]`)).toHaveLength(1);
    expect(screen.queryByRole("button", { name: download })).toBeNull();
  });

  it("reads both inclusive boundaries on demand without a trading key and exports the exact legs and coverage", async () => {
    const gross = "90071992547409930123";
    serve([page([buy], "one", true), page([{ ...sell, snapshotId: "13", taker: sell.maker, quoteAmount: gross, revoked: true }], "two")]);
    const view = render(tree());
    expect(accountCalls).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByRole("button", { name: download })).toBeVisible();
    expect(accountCalls.mock.calls.map(([v]) => [v.after, v.account, v.fromMs, v.throughMs])).toEqual(
      [null, "one"].map(after => [after, buy.taker, buy.tsMs, sell.tsMs]));
    const [header, ...lines] = await downloadHistoryCsv(download);
    const fields = header.split(",");
    const records = lines.map(line => Object.fromEntries(line.split(",").map((v, i) => [fields[i], v])));
    expect(records).toHaveLength(3);
    const find = (id: string, role: string) => records.find(r => r["Trade ID"] === id && r.Role === role);
    expect(find(buy.id, "Order that matched it")).toMatchObject({ Side: "Buy", "Date (UTC)": from.toISOString(), "Size (lots)": buy.lots,
      "Price (quote units per lot)": buy.price, "Quote sum in the coin's smallest units": buy.quoteAmount, "Coin received": "native",
      "Fee (smallest units)": buy.takerFee, "Gross in the coin's smallest units": "", "Net in the coin's smallest units": "",
      "Network record": "Network record not checked", "Amount note": "Buy totals are blank. The index gives the size in lots.", "Range start (UTC)": from.toISOString(), "Range end (UTC)": through.toISOString(),
      "Rows shown": "All trade pages returned by the index for these dates." });
    expect(find(sell.id, "Order on the book")).toMatchObject({ Side: "Sell", "Coin received": "local:1", "Fee (smallest units)": sell.makerFee,
      "Gross in the coin's smallest units": gross, "Net in the coin's smallest units": (BigInt(gross) - BigInt(sell.makerFee)).toString(),
      "Network record": "Network record withdrawn" });
    expect(find(sell.id, "Order that matched it")).toMatchObject({ Side: "Buy", "Fee (smallest units)": sell.takerFee, "Coin received": "native",
      "Size (lots)": "", "Quote sum in the coin's smallest units": "",
      "Trade size note": "Size and quote sum appear once per trade ID." });
    expect(find(buy.id, "Order that matched it")).toMatchObject({
      "Index height": "4840", "Index target height": "4842", "Index height gap": "2",
    });
    expect(screen.getByText(/buy totals are blank/i)).toBeVisible();
    view.rerender(tree(through, through));
    expect(screen.queryByRole("button", { name: download })).toBeNull();
    expect(screen.queryByRole("list", { name: "Indexed trades" })).toBeNull();
    view.rerender(tree());
    wallet.main = sell.taker;
    view.rerender(tree());
    expect(screen.queryByRole("button", { name: download })).toBeNull();
    expect(screen.queryByRole("list", { name: "Indexed trades" })).toBeNull();
  });

  it("withholds the export on an interrupted range and resumes at the failed cursor", async () => {
    wallet.trade = "5Trade";
    serve([page([buy], "one", true), { errors: [{ message: "temporarily unavailable" }] }, page([sell], "two")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("Could not read these records. Try again.")).toBeVisible();
    expect(screen.queryByRole("button", { name: download })).toBeNull();
    expect(screen.queryByRole("list", { name: "Indexed trades" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByRole("button", { name: download })).toBeVisible();
    expect(accountCalls.mock.calls.map(([v]) => v.after)).toEqual([null, "one", "one"]);
  });

  it.each([
    ["overlapping fill IDs", [buy, { ...buy, fill: buy.fill + 1 }]],
    ["a negative seller receipt", [{ ...sell, makerFee: (BigInt(sell.quoteAmount) + 1n).toString() }]],
  ])("refuses ambiguous accounting for %s", async (_reason, nodes) => {
    serve([page(nodes as unknown[], "one")]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("The trade records do not match. Try the read again.")).toBeVisible();
    expect(screen.queryByRole("button", { name: download })).toBeNull();
    expect(screen.queryByRole("list", { name: "Indexed trades" })).toBeNull();
  });

  it("pauses after 20 pages and exports only after the last page", async () => {
    serve(Array.from({ length: 21 }, (_, i) => {
      const seq = String(200 + i);
      return page([{ ...buy, seq, id: `${seq}:${buy.makerOrder}:${buy.takerOrder}` }], seq, i < 20);
    }));
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("This read paused. Read again for more records.")).toBeVisible();
    expect(accountCalls).toHaveBeenCalledTimes(20);
    expect(screen.queryByRole("button", { name: download })).toBeNull();
    expect(screen.queryByRole("list", { name: "Indexed trades" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByRole("button", { name: download })).toBeVisible();
    expect(await downloadHistoryCsv(download)).toHaveLength(22);
    expect(accountCalls.mock.lastCall?.[0].after).toBe("219");
  });

  it("can re-read a finished range from the start and replace a conflicting or stale result", async () => {
    serve([page([buy, { ...buy, fill: buy.fill + 1 }], "one"), page([sell], "two"), page([], null)]);
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByText("The trade records do not match. Try the read again.");
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByRole("button", { name: download })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("The index returned no trades for these dates.")).toBeVisible();
    expect(screen.queryByRole("button", { name: download })).toBeNull();
    expect(screen.queryByRole("list", { name: "Indexed trades" })).toBeNull();
    expect(accountCalls.mock.calls.map(([v]) => v.after)).toEqual([null, null, null]);
  });

  it("finishes an offline read with a retry and no empty claim", async () => {
    const online = onlineManager.isOnline();
    onlineManager.setOnline(false);
    try {
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
      render(tree());
      await userEvent.click(screen.getByRole("button", { name: read }));
      expect(await screen.findByText("Could not read these records. Try again.")).toBeVisible();
      expect(screen.getByRole("button", { name: read })).toBeEnabled();
      expect(screen.queryByRole("button", { name: download })).toBeNull();
      expect(screen.queryByRole("list", { name: "Indexed trades" })).toBeNull();
      expect(screen.queryByText("The index returned no trades for these dates.")).toBeNull();
    } finally {
      onlineManager.setOnline(online);
    }
  });

  it("distinguishes a successful empty range from unavailable chain evidence", async () => {
    serve([], { data: { _metadata: { ...healthFixture.data._metadata, genesisHash: buy.taker } } });
    render(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("Could not read these records. Try again.")).toBeVisible();
    expect(accountCalls).not.toHaveBeenCalled();
    serve([page([], null)]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("The index returned no trades for these dates.")).toBeVisible();
    expect(screen.queryByRole("button", { name: download })).toBeNull();
    expect(screen.queryByRole("list", { name: "Indexed trades" })).toBeNull();
  });
});

describe("manual collection fee review", () => {
  const quote = { main: "5Main", snapshotId: 38, indexes: [0], quotedAt: 0, decimals: 12, symbol: "UNIT",
    fee: "9007199254740993", available: "9007199254740994" };

  beforeEach(() => {
    quote.quotedAt = Date.now();
    collectReview.quote.mockReset(); collectReview.submit.mockReset();
    lists = { ...ROWS, allWithdrawals: [{ ...ROWS.allWithdrawals[0], asset: { id: "local:7", ticker: "VQ", decimal: 6 },
      amountText: "0.25" }] };
  });

  it("shows the exact native fee before enabling collection and passes the reviewed quote on confirm", async () => {
    let release!: (q: typeof quote) => void;
    collectReview.quote.mockImplementation(() => new Promise(resolve => { release = resolve; }));
    await open("Withdrawals");
    const collect = screen.getByRole("button", { name: COLLECT.collectYourself });
    expect(collect).toBeDisabled();
    await waitFor(() => expect(collectReview.quote).toHaveBeenCalled());
    expect(collectReview.submit).not.toHaveBeenCalled();
    await act(async () => release(quote));
    expect(await screen.findByText(/Estimated fee.*9007\.199254740993 UNIT/)).toBeVisible();
    expect(collect).toBeEnabled();
    await userEvent.click(collect);
    expect(collectReview.submit).toHaveBeenCalledOnce();
    expect(collectReview.submit).toHaveBeenCalledWith(expect.objectContaining({ sid: 38, review: quote }));
  });

  it("describes each collection control with only its own amount and fee", async () => {
    const first = { ...ROWS.allWithdrawals[0], asset: { id: "local:7", ticker: "VQ", decimal: 6 }, amountText: "0.25" };
    lists = { ...lists, allWithdrawals: [first, { ...first, snapshot_id: 39, amountText: "0.75" }] };
    collectReview.quote.mockImplementation(async ({ sid }) => ({ ...quote, snapshotId: sid,
      fee: sid === 38 ? "100000000000" : "200000000000" }));
    await open("Withdrawals");
    await screen.findByText(COLLECT.estimatedFee("0.1", "UNIT"));
    await screen.findByText(COLLECT.estimatedFee("0.2", "UNIT"));
    const buttons = screen.getAllByRole("button", { name: COLLECT.collectYourself });
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      const a = !!within(button.parentElement!).queryByText("0.25");
      expect(button).toHaveAccessibleDescription(a ? /0\.25 VQ.*0\.1 UNIT/ : /0\.75 VQ.*0\.2 UNIT/);
      expect(button).not.toHaveAccessibleDescription(a ? /0\.75|0\.2 UNIT/ : /0\.25|0\.1 UNIT/);
      expect(button).toHaveClass("min-h-[44px]");
    }
  });

  it("describes the collection retry and gives it a full touch target", async () => {
    collectReview.quote.mockRejectedValue(Error("offline"));
    await open("Withdrawals");
    const retry = await screen.findByRole("button", { name: COLLECT.retryFee });
    expect(retry).toHaveAccessibleDescription(/0\.25 VQ.*We could not check the fee/);
    expect(retry).toHaveClass("min-h-[44px]");
  });

  it("keeps keyboard focus on the refreshed collection fee without submitting", async () => {
    const user = userEvent.setup();
    collectReview.quote.mockRejectedValueOnce(Error("offline")).mockResolvedValue(quote);
    await open("Withdrawals");
    const retry = await screen.findByRole("button", { name: COLLECT.retryFee });
    retry.focus();
    await user.keyboard("{Enter}");
    const fee = await screen.findByText(COLLECT.estimatedFee("9007.199254740993", "UNIT"));
    expect(fee).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: COLLECT.collectYourself })).toHaveFocus();
    expect(collectReview.submit).not.toHaveBeenCalled();
  });

  it("keeps the keyboard on the collection outcome and tabs to the next fee check", async () => {
    const user = userEvent.setup();
    collectReview.quote.mockResolvedValue(quote);
    collectReview.submit.mockResolvedValue(undefined);
    await open("Withdrawals");
    await screen.findByText(COLLECT.estimatedFee("9007.199254740993", "UNIT"));
    screen.getByRole("button", { name: COLLECT.collectYourself }).focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByText(COLLECT.afterReview)).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: COLLECT.retryFee })).toHaveFocus();
    expect(collectReview.submit).toHaveBeenCalledOnce();
  });

  it("keeps a pointer retry from moving focus into the fee", async () => {
    collectReview.quote.mockRejectedValueOnce(Error("offline")).mockResolvedValue(quote);
    await open("Withdrawals");
    await userEvent.click(await screen.findByRole("button", { name: COLLECT.retryFee }));
    expect(await screen.findByText(COLLECT.estimatedFee("9007.199254740993", "UNIT"))).not.toHaveFocus();
  });

  it.each([true, false])("follows fee expiry only for focused collection: %s", async focused => {
    let release!: (q: typeof quote) => void;
    collectReview.quote.mockImplementation(() => new Promise(resolve => { release = resolve; }));
    await open("Withdrawals");
    await waitFor(() => expect(collectReview.quote).toHaveBeenCalled());
    vi.useFakeTimers();
    try {
      await act(async () => release({ ...quote, quotedAt: Date.now() }));
      const collect = screen.getByRole("button", { name: COLLECT.collectYourself });
      if (focused) collect.focus();
      const previous = document.activeElement;
      await act(async () => { await vi.advanceTimersByTimeAsync(60_001); });
      expect(collect).toBeDisabled();
      if (focused) expect(screen.getByText(COLLECT.quoteFailed)).toHaveFocus();
      else expect(document.activeElement).toBe(previous);
      expect(collectReview.submit).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });

  it("explains a changed send before retry without exposing other errors", async () => {
    collectReview.quote.mockRejectedValueOnce(Error(COLLECT.quoteChanged)).mockRejectedValue(Error("private node details"));
    await open("Withdrawals");
    const retry = await screen.findByRole("button", { name: COLLECT.retryFee });
    expect(screen.getByText(COLLECT.quoteChanged)).toBeVisible();
    await userEvent.click(retry);
    expect(await screen.findByText(COLLECT.quoteFailed)).toBeVisible();
    expect(screen.queryByText(COLLECT.quoteChanged)).toBeNull();
    expect(screen.queryByText(/private node details/)).toBeNull();
    expect(collectReview.submit).not.toHaveBeenCalled();
  });

  it("allows a failed estimate to be checked again without opening the wallet", async () => {
    collectReview.quote.mockRejectedValueOnce(Error("offline")).mockResolvedValue(quote);
    await open("Withdrawals");
    await userEvent.click(await screen.findByRole("button", { name: "Check fee again" }));
    expect(await screen.findByText(/Estimated fee.*9007\.199254740993 UNIT/)).toBeVisible();
    expect(collectReview.submit).not.toHaveBeenCalled();
  });

  it("requires a fresh fee check after collection even if History still lists the same send", async () => {
    collectReview.quote.mockResolvedValue(quote);
    collectReview.submit.mockResolvedValue(undefined);
    await open("Withdrawals");
    const collect = screen.getByRole("button", { name: COLLECT.collectYourself });
    expect(await screen.findByText(/Estimated fee/)).toBeVisible();
    await userEvent.click(collect);
    expect(collect).toBeDisabled();
    expect(collectReview.quote).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole("button", { name: "Check fee again" }));
    expect(await screen.findByText(/Estimated fee/)).toBeVisible();
    expect(collectReview.submit).toHaveBeenCalledOnce();
  });

  it("blocks confirmation if the browser clock passes expiry before the timer runs", async () => {
    collectReview.quote.mockResolvedValue(quote);
    await open("Withdrawals");
    expect(await screen.findByText(/Estimated fee/)).toBeVisible();
    const now = vi.spyOn(Date, "now").mockReturnValue(quote.quotedAt + 60_001);
    try {
      await userEvent.click(screen.getByRole("button", { name: COLLECT.collectYourself }));
      expect(collectReview.submit).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "Check fee again" })).toBeVisible();
    } finally { now.mockRestore(); }
  });

  it("states the exact missing native fee and never opens the wallet when one base unit short", async () => {
    collectReview.quote.mockResolvedValue({ ...quote, available: "9007199254740992" });
    await open("Withdrawals");
    expect(await screen.findByText(/0\.000000000001 UNIT more/)).toBeVisible();
    const collect = screen.getByRole("button", { name: COLLECT.collectYourself });
    expect(collect).toBeDisabled();
    await userEvent.click(collect);
    expect(collectReview.submit).not.toHaveBeenCalled();
  });
});

it("keeps exact manual collection amounts visible when the floating balance is rounded", async () => {
  lists = { ...ROWS, allWithdrawals: [{ ...ROWS.allWithdrawals[0], asset: { id: "native", ticker: "UNIT", decimal: 12 },
    amountText: "9007.199254740993", amount: 9007.199254740992 }] };
  await open("Withdrawals");
  const card = screen.getByRole("button", { name: COLLECT.collectYourself }).parentElement!.parentElement!;
  expect(within(card).getByText("9007.199254740993")).toBeVisible();
});

it("describes only the fees of the selected collection group and leaves missing amounts unknown", async () => {
  lists = { ...ROWS, allWithdrawals: [38, 39].map(snapshot_id => ({ ...ROWS.allWithdrawals[0], snapshot_id,
    asset: { id: "native", ticker: "UNIT", decimal: 12 }, amount: 0 })) };
  await open("Withdrawals");
  const buttons = screen.getAllByRole("button", { name: COLLECT.collectYourself });
  expect(buttons).toHaveLength(2);
  for (const button of buttons) {
    const group = button.parentElement!;
    expect(within(group).getByText(/once\./i)).toBeVisible();
    expect(within(group).getByText(UNKNOWN_FIGURE)).toBeVisible();
    expect(button).toBeDisabled();
  }
});

it.each(["EXPIRED: claims closed", "RETURNED: credited back to your trading balance"])(
  "keeps a send whose collection closed visible in History and CSV without reporting a refund (%s)",
  async status => {
    lists = { ...ROWS, allWithdrawals: [{ ...ROWS.allWithdrawals[0], status, amountText: "91.000000000000000001" }] };
    await open("Withdrawals");
    const message = "Time to collect has run out. The coins go back to your balance on the exchange. Check Funds.";
    expect(screen.getByText(message)).toBeVisible();
    expect(screen.queryByRole("button", { name: COLLECT.collectYourself })).toBeNull();
    const [header, row] = await downloadHistoryCsv();
    const values = row.split(",");
    const columns = header.split(",");
    expect(values[columns.indexOf("Status")]).toBe(message);
    expect(values[columns.indexOf("Amount")]).toBe("91.000000000000000001");
  },
);

describe("indexed order history for the selected dates", () => {
  const [first, second] = ordersFixture.data.venueOrders.nodes;
  const from = new Date(Number(first.tsMs)), through = new Date(Number(second.tsMs));
  const read = "Read indexed orders for these dates", save = "Export indexed orders";
  let client: QueryClient;
  const calls = vi.fn();
  const page = (nodes: unknown[], endCursor: string | null, hasNextPage = false) => ({
    data: { ...healthFixture.data, venueOrders: { nodes, pageInfo: { endCursor, hasNextPage } } },
  });
  const tree = (start = from, end = through) => <QueryClientProvider client={client}>
    <MemoryRouter initialEntries={["/wallet/activity?tab=orders"]}>
      <SessionContext value={{ dateFrom: start, dateTo: end, dispatchUserSessionData: vi.fn() }}><History /></SessionContext>
    </MemoryRouter>
  </QueryClientProvider>;

  function open(pages: unknown[], withdrawn: string[] = []) {
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      const { query, variables } = JSON.parse(init.body);
      if (query.includes("venueSnapshots")) return new Response(JSON.stringify({ data: { ...healthFixture.data,
        venueSnapshots: { nodes: withdrawn.map(id => ({ id })), pageInfo: { endCursor: withdrawn.length ? "last" : null, hasNextPage: false } },
      } }));
      if (!query.includes("venueOrders")) return new Response(JSON.stringify(healthFixture));
      calls(variables);
      return new Response(JSON.stringify(pages.shift()));
    }));
    return render(tree());
  }
  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    historySource = { state: "ready", url: "/history-index" };
    wallet.main = first.account; wallet.trade = "";
    calls.mockClear();
  });
  afterEach(() => {
    client.clear(); wallet.main = "5Main"; wallet.trade = "5Trade";
    historySource = { state: "none" }; vi.unstubAllGlobals();
  });
  const combinedOrders = "Export orders for these dates";

  const orderOwner = "0xbcacc7d73823487111245b7de2fec81641560e082173a99ac184d4c510e3b403";
  const signedOrder = { ...second, id: "21", snapshotId: "47", account: orderOwner, side: "buy", type: "limit",
    price: "250", lots: "4", filledLots: "4", outcome: "filled", reason: null, tsMs: "1700000021000" };
  const orderAnchor = { snapshotId: "47", blockNumber: "300", finalizedHash: "0x" + "33".repeat(32),
    finalizedHeight: "4850", outcomesRoot: outcomeVector.outcomes_root, archiveUrl: "https://archive.example/venue",
    status: "accepted", governance: false };
  it.each(["no index", "completed index"])("rebuilds a wallet order from a selected signed record with %s", async mode => {
    wallet.main = orderOwner;
    if (mode === "no index") historySource = { state: "none" };
    readTradeAnchor.mockReset().mockResolvedValue(orderAnchor);
    const view = open([page([], null)]);
    const indexFetch = globalThis.fetch;
    const file = vi.fn(() => new Response(Uint8Array.from(hexToU8a(outcomeVector.outcomes_scale))));
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input) === orderAnchor.archiveUrl + "/snapshots/47/outcomes.scale" ? file() : indexFetch(input, init)));
    const date = new Date(Number(signedOrder.tsMs));
    view.rerender(tree(date, date));
    if (mode === "completed index") {
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByText("The index returned no orders for these dates.");
    }
    await userEvent.type(screen.getByLabelText("Network record number"), "47");
    await userEvent.click(screen.getByRole("button", { name: "Read orders from this record" }));
    const rebuilt = await screen.findByRole("list", { name: "Wallet orders in the checked file" });
    const only = within(rebuilt).getByRole("listitem");
    const check = mode === "no index" ? "No index result to check" : "Missing from the index";
    expect(within(only).getByText(check)).toBeVisible();
    const [head, line, ...others] = await downloadHistoryCsv("Save wallet orders from this file");
    expect(others).toHaveLength(0);
    const field = (name: string) => line.split(",")[head.split(",").indexOf(name)];
    expect([field("Order ID"), field("Size (lots)"), field("Lots traded"), field("Wallet for this file"), field("Index check")])
      .toEqual(["21", "4", "4", orderOwner, check]);
    expect(field("Network genesis hash")).toBe(healthFixture.data._metadata.genesisHash);
    expect(field("Final network record ID")).toBe(orderAnchor.finalizedHash);
    expect(file).toHaveBeenCalledTimes(1);
    if (mode === "completed index") {
      const source = readHealth(healthFixture.data._metadata, "health");
      act(() => { client.setQueryData(withdrawnSnapshotKey("/history-index", source.genesisHash, source.deployment), new Set(["47"])); });
      await screen.findByText("Network record withdrawn");
      expect(screen.queryByRole("button", { name: "Save wallet orders from this file" })).toBeNull();
      expect(screen.queryByRole("list", { name: "Wallet orders in the checked file" })).toBeNull();
    }
  });

  it.each(["accepted", "revoked", "stale"])("rechecks the Wallet History outcome before exporting newer terms (%s)", async result => {
    wallet.main = orderOwner; wallet.trade = "5Trade";
    historySource = { state: "none" };
    lists = { ...ROWS, orderHistory: [] };
    const close = hexToU8a(outcomeVector.records[4].scale), terms = hexToU8a(outcomeVector.records[2].scale);
    const current = { ...orderAnchor, outcomesRoot: blake2AsHex(close) };
    const newer = { finalizedHeight: "4855", finalizedHash: "0x" + "55".repeat(32) };
    const earlier = { ...orderAnchor, ...newer, snapshotId: "44", blockNumber: "290", outcomesRoot: blake2AsHex(terms) };
    let finish!: (value: typeof current) => void;
    const confirmation = new Promise<typeof current>(resolve => { finish = resolve; });
    let currentReads = 0;
    readTradeAnchor.mockReset().mockImplementation(async ({ snapshotId }: { snapshotId: string }) => {
      if (snapshotId === earlier.snapshotId) return earlier;
      return ++currentReads <= 2 ? current : confirmation;
    });
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const record = String(input).includes("/snapshots/44/") ? terms : close;
      return new Response(Uint8Array.from(concat(compact(1), record)));
    }));
    const day = new Date(Number(signedOrder.tsMs));
    render(tree(day, day));
    await userEvent.type(screen.getByLabelText("Network record number"), "47");
    await userEvent.click(screen.getByRole("button", { name: "Read orders from this record" }));
    await screen.findByText("No wallet orders could be read for these dates in this file.");
    await userEvent.type(screen.getByLabelText("Earlier record number"), "44");
    await userEvent.click(screen.getByRole("button", { name: "Read earlier order terms" }));
    const name = "Save wallet orders from this file";
    await waitFor(() => expect(currentReads).toBe(3));
    expect(screen.queryByRole("list", { name: "Wallet orders in the checked file" })).toBeNull();
    expect(screen.queryByRole("button", { name })).toBeNull();
    await act(async () => finish(result === "stale" ? current : { ...current, ...newer, status: result }));
    if (result === "accepted") {
      await screen.findByRole("button", { name });
      const [head, row] = await downloadHistoryCsv(name);
      const cell = (label: string) => row.split(",")[head.split(",").indexOf(label)];
      expect([cell("Order ID"), cell("Order terms record"), cell("Final read ID for the terms")])
        .toEqual(["21", "44", newer.finalizedHash]);
      expect(row).not.toContain(current.finalizedHash);
    } else {
      await screen.findByText(result === "stale" ? "Could not use the earlier record for these terms." : "Network record withdrawn");
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
    expect(currentReads).toBe(result === "revoked" ? 3 : 4);
  });

  it("loads earlier signed order terms and removes their attribution from the download after withdrawal", async () => {
    wallet.main = orderOwner; wallet.trade = "5Trade";
    lists = { ...ROWS, orderHistory: [] };
    const close = hexToU8a(outcomeVector.records[4].scale), terms = hexToU8a(outcomeVector.records[2].scale);
    const anchors = {
      "47": { ...orderAnchor, outcomesRoot: blake2AsHex(close) },
      "44": { ...orderAnchor, snapshotId: "44", blockNumber: "290", outcomesRoot: blake2AsHex(terms) },
    };
    readTradeAnchor.mockReset().mockImplementation(async ({ snapshotId }: { snapshotId: "44" | "47" }) => anchors[snapshotId]);
    const view = open([page([], null)]);
    const api = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      for (const [id, record] of [["44", terms], ["47", close]] as const) {
        if (String(input) === orderAnchor.archiveUrl + "/snapshots/" + id + "/outcomes.scale") {
          return new Response(Uint8Array.from(concat(compact(1), record)));
        }
      }
      return api(input, init);
    }));
    const date = new Date(Number(signedOrder.tsMs)); view.rerender(tree(date, date));
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByText("The index returned no orders for these dates.");
    await userEvent.type(screen.getByLabelText("Network record number"), "47");
    await userEvent.click(screen.getByRole("button", { name: "Read orders from this record" }));
    await screen.findByText("No wallet orders could be read for these dates in this file.");
    const prior = screen.getByLabelText("Earlier record number");
    await userEvent.type(prior, "48");
    expect(screen.getByRole("button", { name: "Read earlier order terms" })).toBeDisabled();
    await userEvent.clear(prior); await userEvent.type(prior, "44");
    await userEvent.click(screen.getByRole("button", { name: "Read earlier order terms" }));
    await screen.findByRole("list", { name: "Wallet orders in the checked file" });
    const name = "Save wallet orders from this file";
    const [head, line] = await downloadHistoryCsv(name);
    const field = (key: string) => line.split(",")[head.split(",").indexOf(key)];
    expect([field("Order ID"), field("Size (lots)"), field("Lots traded"), field("Order terms record"),
      field("Order terms file root"), field("Order file root"), field("Final read ID for the terms")])
      .toEqual(["21", "4", "4", "44", anchors["44"].outcomesRoot, anchors["47"].outcomesRoot, anchors["44"].finalizedHash]);
    await userEvent.clear(prior);
    expect(screen.queryByRole("button", { name })).toBeNull();
    expect(screen.queryByRole("list", { name: "Wallet orders in the checked file" })).toBeNull();
    await userEvent.type(prior, "44");
    await userEvent.click(screen.getByRole("button", { name: "Read earlier order terms" }));
    await screen.findByRole("button", { name });
    const source = readHealth(healthFixture.data._metadata, "health");
    act(() => { client.setQueryData(withdrawnSnapshotKey("/history-index", source.genesisHash, source.deployment), new Set(["44"])); });
    await screen.findByText("The network withdrew the file you chose for the terms.");
    expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it.each(["match", "conflict", "other snapshot", "behind", "failed file", "dispute"] as const)(
    "compares a rebuilt order only with the covered index record (%s)", async mode => {
    wallet.main = orderOwner;
    const row = mode === "conflict" ? { ...signedOrder, lots: "5" }
      : mode === "other snapshot" ? { ...signedOrder, snapshotId: "48" } : signedOrder;
    const anchor = { ...orderAnchor, blockNumber: mode === "behind" ? "4900" : "300",
      status: mode === "dispute" ? "disputed" : "accepted" };
    readTradeAnchor.mockReset().mockResolvedValue(anchor);
    const view = open([page([row], "done")]); const api = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input) === orderAnchor.archiveUrl + "/snapshots/47/outcomes.scale"
        ? new Response(mode === "failed file" ? Uint8Array.of(0) : Uint8Array.from(hexToU8a(outcomeVector.outcomes_scale))) : api(input, init)));
    const date = new Date(Number(signedOrder.tsMs)); view.rerender(tree(date, date));
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByRole("list", { name: "Indexed orders" });
    await userEvent.type(screen.getByLabelText("Network record number"), "47");
    await userEvent.click(screen.getByRole("button", { name: "Read orders from this record" }));
    const expected = { match: "Matches the index", conflict: "Differs from the index", "other snapshot": "The index has a new or different record for this order.",
      behind: "The index had not reached this record.", "failed file": "Could not check the order file.", dispute: "This network record is in dispute." }[mode];
    const checkedFile = within(screen.getByLabelText("Network record number").closest("section")!);
    await checkedFile.findByText(expected);
    const name = "Save wallet orders from this file";
    if (mode === "failed file" || mode === "dispute") {
      expect(screen.queryByRole("button", { name })).toBeNull();
    } else {
      const [head, line] = await downloadHistoryCsv(name);
      expect(line.split(",")[head.split(",").indexOf("Index check")]).toBe(expected);
    }
  });

  it("keeps a signed order read in progress while the first index response arrives and clears it on a new range read", async () => {
    wallet.main = orderOwner;
    const view = open([]);
    const date = new Date(Number(signedOrder.tsMs)); view.rerender(tree(date, date));
    const api = globalThis.fetch;
    let answer!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === orderAnchor.archiveUrl + "/snapshots/47/outcomes.scale") return new Response(Uint8Array.from(hexToU8a(outcomeVector.outcomes_scale)));
      if (init?.body && JSON.parse(String(init.body)).query.includes("venueOrders")) return new Promise<Response>(resolve => { answer = resolve; });
      return api(input, init);
    }));
    readTradeAnchor.mockReset().mockResolvedValue(orderAnchor);
    await userEvent.click(screen.getByRole("button", { name: read }));
    const number = screen.getByLabelText("Network record number");
    await userEvent.type(number, "47");
    await userEvent.click(screen.getByRole("button", { name: "Read orders from this record" }));
    await screen.findByText("No index result to check");
    const name = "Save wallet orders from this file";
    expect(await screen.findByRole("button", { name })).toBeVisible();
    await act(async () => answer(new Response(JSON.stringify(page([], null)))));
    await screen.findByText("The index returned no orders for these dates.");
    expect(screen.getByLabelText("Network record number")).toHaveValue("47");
    expect(screen.getByText("Missing from the index")).toBeVisible();
    expect(screen.getByRole("button", { name })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(screen.queryByRole("button", { name })).toBeNull();
  });

  async function showSignedOrders(rows = [signedOrder], bytes = hexToU8a(outcomeVector.outcomes_scale)) {
    wallet.main = orderOwner;
    const view = open([page(rows, "last")]);
    const indexFetch = globalThis.fetch;
    const archive = vi.fn(() => new Response(Uint8Array.from(bytes)));
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input) === orderAnchor.archiveUrl + "/snapshots/47/outcomes.scale" ? archive() : indexFetch(input, init)));
    const at = new Date(Number(signedOrder.tsMs));
    view.rerender(tree(at, at));
    await userEvent.click(screen.getByRole("button", { name: read }));
    const items = within(await screen.findByRole("list", { name: "Indexed orders" })).getAllByRole("listitem");
    return { items, archive };
  }

  it("finds and reads a wallet order file without entering a network record number", async () => {
    historySource = { state: "none" };
    wallet.main = orderOwner;
    readTradeAnchor.mockReset().mockResolvedValue(orderAnchor);
    findTradeRecords.mockReset().mockResolvedValue({ first: "47", last: "40", finalizedHash: orderAnchor.finalizedHash,
      finalizedHeight: orderAnchor.finalizedHeight, records: [orderAnchor] });
    const view = open([]);
    const at = new Date(Number(signedOrder.tsMs)); view.rerender(tree(at, at));
    const api = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input) === orderAnchor.archiveUrl + "/snapshots/47/outcomes.scale"
        ? new Response(Uint8Array.from(hexToU8a(outcomeVector.outcomes_scale))) : api(input, init)));
    await userEvent.click(screen.getByRole("button", { name: "Find network records" }));
    await userEvent.click(await screen.findByRole("button", { name: "Read record 47" }));
    const list = await screen.findByRole("list", { name: "Wallet orders in the checked file" });
    expect(within(list).getByText("399")).toBeVisible();
    const number = screen.getByLabelText("Network record number");
    expect(number).toHaveValue("47");
    await userEvent.clear(number);
    await userEvent.type(number, "48");
    expect(number).toHaveValue("48");
    expect(screen.queryByRole("button", { name: "Save wallet orders from this file" })).toBeNull();
    expect(screen.queryByRole("list", { name: "Wallet orders in the checked file" })).toBeNull();

    expect(findTradeRecords).toHaveBeenCalledWith({ genesis: healthFixture.data._metadata.genesisHash });
  });

  it("exports the exact signed order receipt even when no index was configured", async () => {
    historySource = { state: "none" };
    wallet.main = orderOwner;
    readTradeAnchor.mockReset().mockResolvedValue(orderAnchor);
    const view = open([]);
    const date = new Date(Number(signedOrder.tsMs)); view.rerender(tree(date, date));
    const api = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input) === orderAnchor.archiveUrl + "/snapshots/47/outcomes.scale"
        ? new Response(Uint8Array.from(hexToU8a(outcomeVector.outcomes_scale))) : api(input, init)));
    await userEvent.type(screen.getByLabelText("Network record number"), "47");
    await userEvent.click(screen.getByRole("button", { name: "Read orders from this record" }));
    const list = await screen.findByRole("list", { name: "Wallet orders in the checked file" });
    const row = within(list).getByRole("listitem");
    expect(within(row).getByText("Net in the coin's smallest units").nextElementSibling).toHaveTextContent("399");
    const [head, line] = await downloadHistoryCsv("Save wallet orders from this file");
    const field = (label: string) => line.split(",")[head.split(",").indexOf(label)];
    expect([field("Coin received"), field("Fee (smallest units)"), field("Gross in the coin's smallest units"),
      field("Net in the coin's smallest units")]).toEqual(["native", "1", "400", "399"]);
    expect(field("Final network record ID")).toBe(orderAnchor.finalizedHash);
  });

  it("includes the proven coin and execution totals in both wallet order CSVs and drops them on withdrawal", async () => {
    wallet.trade = "5Trade";
    readTradeAnchor.mockReset().mockResolvedValue(orderAnchor);
    const { items: [item] } = await showSignedOrders();
    await userEvent.click(within(item).getByRole("button", { name: "Check order file" }));
    await within(item).findByText("This order matches the file.");
    async function receipt(label: string) {
      const [head, line] = await downloadHistoryCsv(label);
      return ["Coin received", "Fee (smallest units)", "Gross in the coin's smallest units", "Net in the coin's smallest units"].map(field =>
        line.split(",")[head.split(",").indexOf(field)]);
    }
    for (const label of [save, combinedOrders]) {
      expect(await receipt(label)).toEqual(["native", "1", "400", "399"]);
      const [head, line] = await downloadHistoryCsv(label);
      expect(line.split(",")[head.split(",").indexOf("Amount note")]).toBe("");
      const headers = head.split(",");
      expect(new Set(headers).size).toBe(headers.length);
      if (label === combinedOrders) {
        expect(headers.indexOf("Quote coin")).toBeLessThan(headers.indexOf("Fee (smallest units)"));
      }
    }
    expect(screen.queryByText("Blank fees and trade totals mean the amounts are unknown.")).toBeNull();
    const source = readHealth(healthFixture.data._metadata, "health");
    act(() => { client.setQueryData(withdrawnSnapshotKey("/history-index", source.genesisHash, source.deployment), new Set(["47"])); });
    await within(item).findByText("Network record withdrawn");
    for (const label of [save, combinedOrders]) expect(await receipt(label)).toEqual(["", "", "", ""]);
  });

  it.each(["funding wallet", "trading key"])("checks a past order from Wallet History and exports the finalized evidence (%s)", async mode => {
    readTradeAnchor.mockReset().mockResolvedValue(orderAnchor);
    if (mode === "trading key") wallet.trade = "5Trade";
    const { items: [item], archive } = await showSignedOrders();
    expect(within(item).getByText("Network record not checked")).toBeVisible();
    await userEvent.click(within(item).getByRole("button", { name: "Check order file" }));
    const result = "This order matches the file.";
    expect(await within(item).findByText(result)).toBeVisible();
    expect(within(item).getByText(orderAnchor.finalizedHash)).toBeVisible();
    expect(archive).toHaveBeenCalledTimes(1);
    expect(readTradeAnchor.mock.calls.at(-1)?.[0].blockNumber).toBe(orderAnchor.blockNumber);
    for (const label of mode === "trading key" ? [save, combinedOrders] : [save]) {
      const [headers, record] = await downloadHistoryCsv(label);
      const field = (header: string) => record.split(",")[headers.split(",").indexOf(header)];
      expect([field("Network record"), field("Final network record ID"), field("Final network height"),
        field("Order file root"), field("Network height")])
        .toEqual([result, orderAnchor.finalizedHash, orderAnchor.finalizedHeight, orderAnchor.outcomesRoot, orderAnchor.blockNumber]);
    }
  });

  it.each([
    ["mismatch", "This order and the file do not match."],
    ["missing", "No record for this order in the file."],
    ["earlier", "Check an earlier file for the order terms."],
    ["dispute", "This network record is in dispute."],
    ["withdrawal", "Network record withdrawn"],
    ["empty", "This network record has no orders."],
    ["failure", "Could not check the order file."],
  ])("preserves a distinct %s order check on screen and in CSV", async (kind, label) => {
    const close = hexToU8a(outcomeVector.records[4].scale);
    const anchor = { ...orderAnchor, outcomesRoot: kind === "empty" ? "0x" + "00".repeat(32)
      : kind === "earlier" ? blake2AsHex(close) : orderAnchor.outcomesRoot };
    readTradeAnchor.mockReset().mockResolvedValue(anchor);
    if (kind === "dispute" || kind === "withdrawal") {
      readTradeAnchor.mockResolvedValueOnce(anchor).mockResolvedValueOnce({ ...anchor,
        finalizedHash: "0x" + "44".repeat(32), finalizedHeight: "4851", status: kind === "dispute" ? "disputed" : "revoked" });
    }
    if (kind === "failure") readTradeAnchor.mockRejectedValueOnce(new Error("offline"));
    const row = { ...signedOrder, id: kind === "missing" ? "999" : signedOrder.id,
      price: kind === "mismatch" ? "251" : signedOrder.price };
    const { items: [item], archive } = await showSignedOrders([row], kind === "earlier" ? concat(compact(1), close) : undefined);
    await userEvent.click(within(item).getByRole("button", { name: "Check order file" }));
    expect(await within(item).findByText(label)).toBeVisible();
    expect(archive).toHaveBeenCalledTimes(kind === "failure" || kind === "empty" ? 0 : 1);
    const [head, line] = await downloadHistoryCsv(save);
    const columns = head.split(","), cells = line.split(",");
    expect(cells[columns.indexOf("Network record")]).toBe(label);
    expect(cells[columns.indexOf("Final network height")]).toBe(kind === "failure" ? "" :
      kind === "dispute" || kind === "withdrawal" ? "4851" : anchor.finalizedHeight);
    expect(within(item).queryByText("This order matches the file.")).toBeNull();
    if (kind === "withdrawal") expect(within(item).queryByRole("button", { name: "Check order file" })).toBeNull();
  });

  it("updates each order in a checked snapshot and drops stale proof on retry or index withdrawal", async () => {
    wallet.trade = "5Trade";
    readTradeAnchor.mockReset().mockResolvedValue(orderAnchor);
    const { items, archive } = await showSignedOrders([signedOrder, { ...signedOrder, id: "999" }]);
    await userEvent.click(within(items[0]).getByRole("button", { name: "Check order file" }));
    await screen.findByText("This order matches the file.");
    expect(screen.getByText("No record for this order in the file.")).toBeVisible();
    expect(archive).toHaveBeenCalledTimes(1);
    let fail!: () => void;
    readTradeAnchor.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = () => reject(new Error("offline")); }));
    await userEvent.click(within(items[1]).getByRole("button", { name: "Check order file" }));
    for (const label of [save, combinedOrders]) {
      const csv = (await downloadHistoryCsv(label)).join("\n");
      expect(csv).toContain("Checking order file");
      expect(csv).not.toContain(orderAnchor.finalizedHash);
    }
    act(() => fail());
    await screen.findAllByText("Could not check the order file.");
    expect(screen.queryByText(orderAnchor.finalizedHash)).toBeNull();
    await userEvent.click(within(items[0]).getByRole("button", { name: "Check order file" }));
    await screen.findByText("This order matches the file.");
    const source = readHealth(healthFixture.data._metadata, "health");
    act(() => { client.setQueryData(withdrawnSnapshotKey("/history-index", source.genesisHash, source.deployment), new Set(["47"])); });
    await screen.findAllByText("Network record withdrawn");
    expect(screen.queryByRole("button", { name: "Check order file" })).toBeNull();
    expect(screen.queryByText(orderAnchor.finalizedHash)).toBeNull();
    for (const label of [save, combinedOrders]) {
      const csv = (await downloadHistoryCsv(label)).join("\n");
      expect(csv).toContain("Network record withdrawn");
      expect(csv).not.toContain(orderAnchor.finalizedHash);
    }
  });

  it.each(["no index", "failed index"])("saves the dated recent-only orders read with unknown full count (%s)", async mode => {
    wallet.trade = "5Trade";
    const time = through.getTime() + 2000;
    const checked = { orderHistory: [], isLoading: false, isError: false, checkedAt: time,
      hasUndated: true, observedDates: { earliest: new Date(from.getTime() - 1000).toISOString(), latest: new Date(time - 1).toISOString() } };
    const label = "Save recent read details";
    vi.mocked(useOrderHistory).mockReturnValue(checked as unknown as ReturnType<typeof useOrderHistory>);
    try {
      if (mode === "no index") historySource = { state: "none" };
      const view = open([{ errors: [{ message: "index offline" }] }]);
      if (mode === "failed index") {
        expect(screen.queryByRole("button", { name: label })).toBeNull();
        await userEvent.click(screen.getByRole("button", { name: read }));
        await screen.findByRole("button", { name: label });
      }
      const [head, line, ...extra] = await downloadHistoryCsv(label);
      expect(extra).toHaveLength(0);
      const cells = line.split(",");
      const row = Object.fromEntries(head.split(",").map((key, i) => [key, cells[i]]));
      expect(row).toMatchObject({ "History list": "Order History", "Wallet for this file": first.account,
        "Network genesis hash": healthFixture.data._metadata.genesisHash, "Recent matches": "0",
        "Matching records": "", "Range start (UTC)": from.toISOString(), "Range end (UTC)": through.toISOString(),
        "Exchange last read (UTC)": new Date(time).toISOString(), "Index last read (UTC)": "", "Index height": "",
        "Earliest record read (UTC)": checked.observedDates.earliest, "Latest record read (UTC)": checked.observedDates.latest });
      expect(row["Rows shown"]).toMatch(/full count is unknown/i);
      expect(row["Rows shown"]).toContain("Some records had no date and were left out of this range.");
      expect(row["Rows shown"]).toContain(mode === "no index" ? "No index read." : "The index read failed.");
      vi.mocked(useOrderHistory).mockReturnValue({ ...checked, isError: true } as unknown as ReturnType<typeof useOrderHistory>);
      view.rerender(tree());
      expect(screen.queryByRole("button", { name: label })).toBeNull();
    } finally { vi.mocked(useOrderHistory).mockReset(); }
  });

  it("withholds recent-only order details for reversed dates in a restored session", async () => {
    historySource = { state: "none" }; wallet.trade = "5Trade";
    vi.mocked(useOrderHistory).mockReturnValue({ orderHistory: [], checkedAt: from.getTime(),
      isLoading: false, isError: false } as unknown as ReturnType<typeof useOrderHistory>);
    try {
      const view = render(tree(through, from));
      expect(screen.queryByRole("button", { name: "Save recent read details" })).toBeNull();
      view.rerender(tree(from, from));
      expect(screen.getByRole("button", { name: "Save recent read details" })).toBeVisible();
    } finally { vi.mocked(useOrderHistory).mockReset(); }
  });

  it("offers the recent-only order file only for a completed and timestamped recent read", async () => {
    historySource = { state: "none" };
    wallet.trade = "5Trade";
    const label = "Save recent read details";
    const checked = { orderHistory: [], checkedAt: 0, isLoading: false, isError: false };
    const mock = (read: object) => vi.mocked(useOrderHistory).mockReturnValue(read as ReturnType<typeof useOrderHistory>);
    mock(checked);
    try {
      const view = render(tree());
      const csv = await downloadHistoryCsv(label);
      expect(csv[1]).toContain("1970-01-01T00:00:00.000Z");
      for (const change of [{ checkedAt: undefined }, { isError: true }, { isLoading: true },
        { waitingForConnection: true }, { orderHistory: [ROWS.orderHistory[0]] }]) {
        mock({ ...checked, ...change }); view.rerender(tree());
        expect(screen.queryByRole("button", { name: label })).toBeNull();
      }
    } finally { vi.mocked(useOrderHistory).mockReset(); }
  });

  it("replaces the recent-only report when a failed index retry finishes successfully", async () => {
    wallet.trade = "5Trade";
    vi.mocked(useOrderHistory).mockReturnValue({ orderHistory: [], checkedAt: from.getTime(),
      isLoading: false, isError: false } as unknown as ReturnType<typeof useOrderHistory>);
    try {
      open([{ errors: [{ message: "index offline" }] }, page([], null)]);
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByRole("button", { name: "Save recent read details" });
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByRole("button", { name: "Save details for these dates" });
      expect(screen.queryByRole("button", { name: "Save recent read details" })).toBeNull();
      expect((await emptyRangeReport())["Matching records"]).toBe("0");
    } finally { vi.mocked(useOrderHistory).mockReset(); }
  });

  it("explains which recent orders the history tab skips when its visible count is zero", async () => {
    historySource = { state: "none" }; wallet.trade = "5Trade";
    vi.mocked(useOrderHistory).mockImplementation(readOrders);
    lists = { ...ROWS, orderHistory: [{ ...ROWS.orderHistory[0], timestamp: from, status: "OPEN" },
      { ...ROWS.orderHistory[1], timestamp: through, isReverted: true }] };
    const view = render(tree());
    try {
      await screen.findByRole("button", { name: "Save recent read details" });
      const [, row] = await downloadHistoryCsv("Save recent read details");
      expect(row).toContain(from.toISOString());
      expect(row).toContain("This list skips waiting orders and orders that were rolled back.");
      expect(screen.getByText("This list skips waiting orders and orders that were rolled back.")).toBeVisible();
    } finally { view.unmount(); vi.mocked(useOrderHistory).mockReset(); }
  });

  it("saves the observed sources for an empty orders range without creating a history row", async () => {
    wallet.trade = "5Trade";
    const recent = through.getTime() + 2000;
    vi.mocked(useOrderHistory).mockReturnValue({ orderHistory: [], isLoading: false, isError: false,
      hasUndated: false, checkedAt: recent } as unknown as ReturnType<typeof useOrderHistory>);
    try {
      open([page([], null)]);
      expect(screen.queryByRole("button", { name: "Save details for these dates" })).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByText("The index returned no orders for these dates.");
      const indexTime = screen.getByText("Last read from the index").nextElementSibling?.getAttribute("datetime");
      expect(indexTime).toBeTruthy();
      const row = await emptyRangeReport();
      expect(row).toMatchObject({
        "History list": "Order History", "Matching records": "0", "Wallet for this file": first.account,
        "Network genesis hash": healthFixture.data._metadata.genesisHash,
        "Range start (UTC)": from.toISOString(), "Range end (UTC)": through.toISOString(),
        "Exchange last read (UTC)": new Date(recent).toISOString(), "Index last read (UTC)": indexTime,
        "Index height": "4840", "Index target height": "4842", "Index height gap": "2",
      });
      expect(row["Rows shown"]).toMatch(/index/i);
      expect(row["Rows shown"]).toMatch(/exchange/i);
      expect(screen.queryByRole("button", { name: combinedOrders })).toBeNull();
    } finally { vi.mocked(useOrderHistory).mockReset(); }
  });

  it("keeps a failed exchange read out of the empty orders report even when the hook retains its old timestamp", async () => {
    wallet.trade = "5Trade";
    vi.mocked(useOrderHistory).mockReturnValue({ orderHistory: [], isLoading: false, isError: true,
      checkedAt: through.getTime() } as unknown as ReturnType<typeof useOrderHistory>);
    try {
      open([page([], null)]);
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByText("The index returned no orders for these dates.");
      const row = await emptyRangeReport();
      expect(row["Exchange last read (UTC)"]).toBe("");
      expect(row["Rows shown"]).toMatch(/only (?:the )?index|index only/i);
      expect(row["Rows shown"]).toMatch(/could not read|read failed/i);
      expect(screen.queryByRole("button", { name: combinedOrders })).toBeNull();
    } finally { vi.mocked(useOrderHistory).mockReset(); }
  });

  it("uses the actual index page observation in an empty orders report after the cache timestamp changes", async () => {
    open([page([], null)]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByText("The index returned no orders for these dates.");
    const original = (await emptyRangeReport())["Index last read (UTC)"];
    expect(Date.parse(original)).toBeGreaterThan(0);
    const key = ["account-order-range", "/history-index", healthFixture.data._metadata.genesisHash, wallet.main, from.getTime(), through.getTime()];
    type Cached = { pages: { readAt?: number }[] };
    act(() => {
      client.setQueryData<Cached>(key, old => old && { ...old }, { updatedAt: Date.parse(original) + 60000 });
    });
    expect((await emptyRangeReport())["Index last read (UTC)"]).toBe(original);
    act(() => {
      client.setQueryData<Cached>(key, old => old && { ...old, pages: old.pages.map(page => ({ ...page, readAt: undefined })) });
    });
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save details for these dates" })).toBeNull());
  });

  it.each(["offline", "loading", "no read time"] as const)("identifies index-only empty orders while the exchange has %s", async problem => {
    wallet.trade = "5Trade";
    vi.mocked(useOrderHistory).mockReturnValue({ orderHistory: [], isLoading: problem === "loading", isError: false,
      waitingForConnection: problem === "offline", checkedAt: problem === "no read time" ? undefined : through.getTime(),
    } as unknown as ReturnType<typeof useOrderHistory>);
    try {
      open([page([], null)]);
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByText("The index returned no orders for these dates.");
      const row = await emptyRangeReport();
      expect(row["Exchange last read (UTC)"]).toBe("");
      expect(row["Rows shown"]).toMatch(/only (?:the )?index|index only/i);
    } finally { vi.mocked(useOrderHistory).mockReset(); }
  });

  it("drops empty order details when changing wallet or dates and when the next index read fails", async () => {
    const view = open([page([], null), { errors: [{ message: "offline" }] }]);
    const name = "Save details for these dates";
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByRole("button", { name })).toBeVisible();
    view.rerender(tree(through, through));
    expect(screen.queryByRole("button", { name })).toBeNull();
    view.rerender(tree());
    expect(screen.getByRole("button", { name })).toBeVisible();
    wallet.main = "0x" + "12".repeat(32);
    view.rerender(tree());
    expect(screen.queryByRole("button", { name })).toBeNull();
    wallet.main = first.account;
    view.rerender(tree());
    await userEvent.click(screen.getByRole("button", { name: read }));
    await waitFor(() => expect(screen.queryByRole("button", { name })).toBeNull());
    expect(screen.queryByText("The index returned no orders for these dates.")).toBeNull();
  });

  it("names the missing observation in a legacy empty order page and keeps known heights visible", async () => {
    open([page([], null)]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByRole("button", { name: "Save details for these dates" });
    const key = ["account-order-range", "/history-index", healthFixture.data._metadata.genesisHash, wallet.main, from.getTime(), through.getTime()];
    type Cached = { pages: { readAt?: number; source?: unknown }[] };
    act(() => {
      client.setQueryData<Cached>(key, old => old && { ...old, pages: old.pages.map(page => ({ ...page, readAt: undefined })) });
    });
    expect(await screen.findByText("A read time is missing for this range.")).toBeVisible();
    expect(screen.queryByText("The index's read time and heights are unknown.")).toBeNull();
    expect(screen.getByText("The index was 2 behind its target height.")).toBeVisible();
    act(() => {
      client.setQueryData<Cached>(key, old => old && { ...old, pages: old.pages.map(page => ({ ...page, readAt: Date.now(), source: undefined })) });
    });
    await screen.findByText("Last read from the index");
    expect(screen.queryByRole("button", { name: "Save details for these dates" })).toBeNull();
    expect(screen.queryByText("The index's read time and heights are unknown.")).toBeNull();
  });

  it("records the observed recent order window even when all recent orders fall outside the selected dates", async () => {
    wallet.trade = "5Trade";
    vi.mocked(useOrderHistory).mockImplementation(readOrders);
    const before = new Date(from.getTime() - 1000), after = new Date(through.getTime() + 1000);
    lists = { ...ROWS, orderHistory: [
      { ...ROWS.orderHistory[0], timestamp: after }, { ...ROWS.orderHistory[1], timestamp: before },
    ] };
    const view = open([page([], null)]);
    try {
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByText("Last read from the exchange");
      const row = await emptyRangeReport();
      expect(row["Earliest record read (UTC)"]).toBe(before.toISOString());
      expect(row["Latest record read (UTC)"]).toBe(after.toISOString());
      expect(row["Range start (UTC)"]).toBe(from.toISOString());
      expect(row["Range end (UTC)"]).toBe(through.toISOString());
      expect(row["Rows shown"]).toContain("Some past orders may be left out.");
    } finally { view.unmount(); vi.mocked(useOrderHistory).mockReset(); }
  });

  it("exports one order per ID across both date-range sources with the latest indexed outcome and separate read times", async () => {
    wallet.trade = "5Trade";
    const readAt = through.getTime() + 2500;
    const older = { ...first, outcome: "resting", reason: null, lots: "90071992547409930001" };
    const final = { ...older, snapshotId: second.snapshotId, tsMs: second.tsMs, outcome: "closed", filledLots: "90071992547409929999" };
    const base = { id: "native", ticker: "UNIT", name: "Unit", decimal: 8 };
    const quote = { id: "local:1", ticker: "Q", name: "Quote", decimal: 6 };
    const { terms, market } = toMarket({ id: first.market, base: base.id, quote: quote.id, tick: "1", lot: "1",
      min_notional: "1", maker_fee_bps: 10, taker_fee_bps: 20, enabled: true }, base, quote);
    const overlapWire = { order_id: Number(first.id), ts_ms: from.getTime(), market: first.market, side: "buy",
      price: first.price, qty: older.lots, tif: "gtc", post_only: false, outcome: "resting",
      filled_lots: "0", client_id: "0x" + "00".repeat(16) } as const;
    const overlap = toPastOrder({ ...overlapWire, outcome: "closed" }, terms, market, wallet.trade);
    const exchangeOnly = toPastOrder({ ...overlapWire, order_id: 111, ts_ms: from.getTime() + 1, side: "sell",
      qty: "900719925474099300000001", outcome: "closed", filled_lots: "1" }, terms, market, wallet.trade);
    vi.mocked(useOrderHistory).mockReturnValue({ orderHistory: [overlap, exchangeOnly], checkedAt: readAt,
      hasUndated: false, isLoading: false, isError: false } as unknown as ReturnType<typeof useOrderHistory>);
    try {
      open([page([older], "next", true), page([final], "last")], [final.snapshotId]);
      expect(screen.queryByRole("button", { name: combinedOrders })).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByRole("button", { name: save });
      const [indexHead, indexLine] = await downloadHistoryCsv(save);
      const indexTime = indexLine.split(",")[indexHead.split(",").indexOf("Last read (UTC)")];
      const [header, ...lines] = await downloadHistoryCsv(combinedOrders);
      const columns = header.split(",");
      const rows = lines.map(line => Object.fromEntries(line.split(",").map((value, i) => [columns[i], value])));
      expect(rows.map(row => row["Order ID"])).toEqual([first.id, exchangeOnly.orderId]);
      expect(rows[0]).toMatchObject({ "Record source": "Index record", "Recorded outcome": "Closed",
        "Lots traded": final.filledLots, "Network record": "Network record withdrawn" });
      expect(rows[1]).toMatchObject({ "Record source": "Exchange record", Amount: exchangeOnly.quantity,
        "Date (UTC)": exchangeOnly.timestamp.toISOString(), "Size (lots)": "" });
      for (const row of rows) {
        expect(row["Range start (UTC)"]).toBe(from.toISOString());
        expect(row["Range end (UTC)"]).toBe(through.toISOString());
        expect(row["Exchange last read (UTC)"]).toBe(new Date(readAt).toISOString());
        expect(row["Index last read (UTC)"]).toBe(indexTime);
        expect(row["Rows shown"]).toContain("Some past orders may be left out.");
        expect(row["Rows shown"]).toContain("Shared order IDs use the latest record from the index for these dates.");
        expect(row["Index height"]).toBe(String(healthFixture.data._metadata.lastProcessedHeight));
        expect(row["Index target height"]).toBe(String(healthFixture.data._metadata.targetHeight));
        expect(row["Index height gap"]).toBe("2");
        expect(row["Withdrawn records"]).toBe("Checked the index for withdrawn records.");
      }
    } finally { vi.mocked(useOrderHistory).mockReset(); }
  });

  it("exports an index-only order after a successful empty exchange read and withholds the combined file on exchange failure", async () => {
    wallet.trade = "5Trade";
    vi.mocked(useOrderHistory).mockReturnValue({ orderHistory: [], isLoading: false, isError: false } as ReturnType<typeof useOrderHistory>);
    try {
      const view = open([page([first], "done")]);
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByRole("button", { name: save });
      expect(await downloadHistoryCsv(combinedOrders)).toHaveLength(2);
      vi.mocked(useOrderHistory).mockReturnValue({ orderHistory: [], isLoading: false, isError: true } as ReturnType<typeof useOrderHistory>);
      view.rerender(tree());
      expect(screen.queryByRole("button", { name: combinedOrders })).toBeNull();
      expect(screen.getByRole("button", { name: save })).toBeEnabled();
    } finally { vi.mocked(useOrderHistory).mockReset(); }
  });

  it("scopes recent order history to the funding wallet when a device key is shared", async () => {
    vi.mocked(useOrderHistory).mockImplementation(readOrders);
    wallet.trade = "shared-device-key";
    lists = { ...ROWS, orderHistory: [{ ...ROWS.orderHistory[0], timestamp: from, status: "CLOSED" }] };
    const view = open([]);
    try {
      expect(await screen.findByText(MARKET.name)).toBeVisible();
      wallet.main = fillsFixture.data.venueTrades.nodes[1].taker;
      lists = { ...ROWS, orderHistory: [] };
      view.rerender(tree());
      expect(screen.queryByText(MARKET.name)).toBeNull();
      expect(await screen.findByText(/^No recent orders (on|from) 20/)).toBeVisible();
    } finally {
      view.unmount();
      vi.mocked(useOrderHistory).mockReset();
    }
  });

  it("retains exact exchange-only order amounts, skips unkeyed records and names missing coverage in the dated CSV", async () => {
    wallet.trade = "5Trade";
    const order = { ...ROWS.orderHistory[0], orderId: "9007199254740993", priceText: "9007199254740993.00014",
      quantity: "9007199254740993.00012", filledQuantity: "0.00011", timestamp: from, type: "LIMIT",
      market: { ...MARKET, baseAsset: { ticker: "UNIT" }, quoteAsset: { ticker: "Q" } } };
    const sameTime = { ...order, orderId: "9007199254740992", type: "MARKET", price: Number.NaN, priceText: null };
    vi.mocked(useOrderHistory).mockReturnValue({ orderHistory: [sameTime, order, { ...order }, { ...order, orderId: "" }],
      hasUndated: true, isError: false, isLoading: false } as unknown as ReturnType<typeof useOrderHistory>);
    try {
      open([page([], null)]);
      await userEvent.click(screen.getByRole("button", { name: read }));
      expect(await screen.findByText("The index returned no orders for these dates.")).toBeVisible();
      const [head, ...lines] = await downloadHistoryCsv(combinedOrders);
      const columns = head.split(",");
      const records = lines.map(line => Object.fromEntries(line.split(",").map((value, i) => [columns[i], value])));
      expect(records.map(row => row["Order ID"])).toEqual([order.orderId, sameTime.orderId]);
      expect(records[0]).toMatchObject({ Amount: order.quantity, Price: order.priceText, "Amount traded": order.filledQuantity,
        "Order type": "Limit", Status: "FILLED", "Base coin": "UNIT", "Quote coin": "Q", "Price (quote units per lot)": "",
        "Fee (smallest units)": "", "Amount note": "Blank fees and trade totals mean the amounts are unknown.",
        "Exchange last read (UTC)": "", "Network record": "Network record not checked" });
      expect(records[1]).toMatchObject({ "Order type": "Market", Price: "" });
      expect(records[0]["Rows shown"]).toContain("Some records had no date");
      expect(records[0]["Rows shown"]).toContain("See the recent orders CSV");
      expect(await downloadHistoryCsv("Export recent orders")).toHaveLength(5);
    } finally { vi.mocked(useOrderHistory).mockReset(); }
  });

  it.each(["market", "amount"] as const)("withholds the combined download for conflicting recent order %s records", async difference => {
    wallet.trade = "5Trade";
    const order = { ...ROWS.orderHistory[0], orderId: "73", timestamp: from };
    const conflict = difference === "market" ? { ...order, market: { ...MARKET, id: "other" } } : { ...order, filledQuantity: "0" };
    lists = { ...ROWS, orderHistory: [order, conflict] };
    open([page([first], "one")]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("The same order has two sets of details. Check the files from each source.")).toBeVisible();
    expect(screen.queryByRole("button", { name: combinedOrders })).toBeNull();
    expect(await downloadHistoryCsv("Export recent orders")).toHaveLength(3);
    expect(await downloadHistoryCsv(save)).toHaveLength(2);
  });

  it.each(["market", "side", "type"] as const)("preserves the source downloads when an overlapping order has a different %s", async difference => {
    wallet.trade = "5Trade";
    const market = { ...MARKET, id: first.market.replace("_", "-") };
    const order = { ...ROWS.orderHistory[0], orderId: first.id, side: "Bid", type: "LIMIT", market, timestamp: from };
    const conflict = difference === "market" ? { ...order, market: { ...market, id: "native-local:42" } }
      : difference === "type" ? { ...order, type: "MARKET", priceText: null } : { ...order, side: "Ask" };
    lists = { ...ROWS, orderHistory: [conflict] };
    open([page([first], "one")]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("The same order has two sets of details. Check the files from each source.")).toBeVisible();
    expect(screen.queryByRole("button", { name: combinedOrders })).toBeNull();
    expect(await downloadHistoryCsv("Export recent orders")).toHaveLength(2);
    expect(await downloadHistoryCsv(save)).toHaveLength(2);
  });

  it("keeps the exchange side unknown in both order files when a legacy record lacks it", async () => {
    wallet.trade = "5Trade";
    const order = { ...ROWS.orderHistory[0], timestamp: from, side: undefined, market: undefined, symbol: "OLD/Q" };
    lists = { ...ROWS, orderHistory: [order] };
    open([page([], null)]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByRole("button", { name: combinedOrders });
    for (const [label, pair] of [[combinedOrders, "Market"], ["Export recent orders", "Pair"]]) {
      const [head, line] = await downloadHistoryCsv(label);
      const row = Object.fromEntries(head.split(",").map((header, i) => [header, line.split(",")[i]]));
      expect(row[pair]).toBe("OLD/Q");
      expect(row.Side).toBe("");
    }
    expect(screen.queryByText("Sell", { exact: true })).toBeNull();
  });

  it("waits for the first exchange read when offline before combining a completed order index", async () => {
    wallet.trade = "5Trade";
    vi.mocked(useOrderHistory).mockImplementation(readOrders);
    onlineManager.setOnline(false);
    lists = { ...ROWS, orderHistory: [] };
    const view = open([page([first], "one")]);
    try {
      await userEvent.click(screen.getByRole("button", { name: read }));
      await screen.findByRole("button", { name: save });
      expect(screen.queryByRole("button", { name: combinedOrders })).toBeNull();
      expect(screen.queryByText(/^No recent orders (on|from) 20/)).toBeNull();
      expect(screen.getByText("Your orders will load when you are back online.")).toBeVisible();
      await act(async () => onlineManager.setOnline(true));
      expect(await screen.findByRole("button", { name: combinedOrders })).toBeEnabled();
    } finally {
      view.unmount();
      onlineManager.setOnline(true);
      vi.mocked(useOrderHistory).mockReset();
    }
  });

  it("names the source download when every exchange order lacks a usable ID", async () => {
    wallet.trade = "5Trade";
    lists = { ...ROWS, orderHistory: [{ ...ROWS.orderHistory[0], orderId: "18446744073709551616", timestamp: from }] };
    open([page([], null)]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("The index returned no orders for these dates.")).toBeVisible();
    expect(screen.getByText("See the recent orders CSV for rows without a usable ID or date.")).toBeVisible();
    expect(screen.queryByRole("button", { name: combinedOrders })).toBeNull();
    expect(await downloadHistoryCsv("Export recent orders")).toHaveLength(2);
  });

  it("marks only orders with withdrawn snapshots across account pages and exports the list check", async () => {
    open([page([first], "next", true), page([second], "last")], [first.snapshotId]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    const shown = await screen.findByRole("list", { name: "Indexed orders" });
    const [latest, older] = within(shown).getAllByRole("listitem");
    expect(older).toHaveTextContent("Network record withdrawn");
    expect(latest).toHaveTextContent("Network record not checked");
    const checked = "Checked the index for withdrawn records.";
    expect(screen.getByText(checked)).toBeVisible();
    const [head, ...rows] = await downloadHistoryCsv(save);
    const records = rows.map(row => Object.fromEntries(head.split(",").map((name, i) => [name, row.split(",")[i]])));
    expect(records.map(row => [row["Order ID"], row["Network record"], row["Withdrawn records"]])).toEqual([
      [second.id, "Network record not checked", checked], [first.id, "Network record withdrawn", checked],
    ]);
  });
  it("shows the indexed orders in the selected dates with exact terms and visible UTC times", async () => {
    const size = "90071992547409930001";
    open([page([{ ...first, lots: size }], "next", true), page([second], "last")]);
    expect(screen.queryByRole("list", { name: "Indexed orders" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: read }));
    const shown = await screen.findByRole("list", { name: "Indexed orders" });
    const items = within(shown).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items.map(item => item.querySelector("time")?.dateTime)).toEqual([through.toISOString(), from.toISOString()]);
    for (const item of items) {
      const time = item.querySelector("time");
      expect(time).toBeVisible();
      expect(time?.textContent?.trim()).toBeTruthy();
    }
    expect(within(items[0]).getByText(second.id, { exact: true })).toBeVisible();
    expect(items[0]).toHaveTextContent("Done");
    expect(items[0]).toHaveTextContent("Market");
    expect(within(items[1]).getByText(first.id, { exact: true })).toBeVisible();
    expect(items[1]).toHaveTextContent(first.market);
    expect(items[1]).toHaveTextContent("Limit");
    expect(items[1]).toHaveTextContent("Buy");
    expect(items[1]).toHaveTextContent(first.price!);
    expect(items[1]).toHaveTextContent(size);
    expect(items[1]).toHaveTextContent(first.reason!);
    expect(items[1]).toHaveTextContent("Network record not checked");
    expect(calls).toHaveBeenCalledTimes(2);
  });

  it("shows one indexed order's latest recorded outcome and keeps its withdrawn mark on screen", async () => {
    const executed = "90071992547409930001";
    const initial = { ...first, lots: "90071992547409930002", reason: null, outcome: "resting" };
    const last = { ...initial, filledLots: executed, tsMs: second.tsMs, snapshotId: second.snapshotId,
      revoked: true, reason: "closed by the exchange", outcome: "closed" };
    open([page([initial], "next", true), page([last, last], "last")]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    const shown = await screen.findByRole("list", { name: "Indexed orders" });
    const items = within(shown).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("Closed");
    expect(items[0]).toHaveTextContent(executed);
    expect(items[0]).toHaveTextContent(last.reason);
    expect(items[0]).toHaveTextContent("Network record withdrawn");
    expect(items[0].querySelector("time")?.dateTime).toBe(through.toISOString());
    expect(await downloadHistoryCsv(save)).toHaveLength(2);
  });

  it("clears the displayed indexed orders when the wallet, date range or tab changes", async () => {
    const view = open([page([first], "one")]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByRole("list", { name: "Indexed orders" })).toBeVisible();
    view.rerender(tree(through, through));
    expect(screen.queryByRole("list", { name: "Indexed orders" })).toBeNull();
    view.rerender(tree());
    expect(await screen.findByRole("list", { name: "Indexed orders" })).toBeVisible();
    await userEvent.click(screen.getByRole("link", { name: "Trade History" }));
    expect(screen.queryByRole("list", { name: "Indexed orders" })).toBeNull();
    await userEvent.click(screen.getByRole("link", { name: "Order History" }));
    expect(await screen.findByRole("list", { name: "Indexed orders" })).toBeVisible();
    wallet.main = "0x" + "11".repeat(32);
    view.rerender(tree());
    expect(screen.queryByRole("list", { name: "Indexed orders" })).toBeNull();
    expect(calls).toHaveBeenCalledTimes(1);
  });

  it("labels exact indexed order terms, units and evidence and omits fields absent from a market order", async () => {
    const limit = { ...first, price: "90071992547409930005", lots: "90071992547409930004", filledLots: "90071992547409930003" };
    open([page([limit, second], "last")]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    const list = await screen.findByRole("list", { name: "Indexed orders" });
    const [market, order] = within(list).getAllByRole("listitem");
    const fields = (item: HTMLElement) => Object.fromEntries(Array.from(item.querySelectorAll("dt")).map(term =>
      [term.textContent, term.nextElementSibling?.textContent]));
    expect(fields(order)).toMatchObject({
      "Order ID": first.id, Market: first.market, Side: "Buy", "Order type": "Limit",
      "Price (quote units per lot)": limit.price, "Size (lots)": limit.lots, "Lots traded": limit.filledLots,
      "Recorded outcome": "Cancelled", Reason: first.reason, "Network record ID": first.snapshotId,
      "Network record": "Network record not checked",
    });
    expect(fields(market)).toMatchObject({ "Order ID": second.id, "Order type": "Market", "Recorded outcome": "Done" });
    expect(fields(market)).not.toHaveProperty("Price (quote units per lot)");
    expect(fields(market)).not.toHaveProperty("Reason");
    expect(within(order).getByText("Date (UTC)")).toBeVisible();
    expect(order.querySelector("time")?.textContent).toContain(from.toISOString().slice(11, 19));
    expect(order.querySelector("time")?.textContent).toContain(from.toISOString().slice(0, 10));
  });

  it("pages indexed order details locally and still exports the whole selected range", async () => {
    const records = Array.from({ length: 12 }, (_, i) => ({ ...first, id: String(1000 + i), tsMs: String(Number(first.tsMs) + i) }));
    open([page(records, "last")]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    const list = await screen.findByRole("list", { name: "Indexed orders" });
    const items = () => within(list).getAllByRole("listitem");
    const forward = screen.getByRole("button", { name: "Older orders" });
    const back = screen.getByRole("button", { name: "Newer orders" });
    expect(items()).toHaveLength(10);
    expect(within(items()[0]).getByText("1011")).toBeVisible();
    expect(back).toBeDisabled();
    expect(screen.getByText("Orders 1 to 10 of 12")).toBeVisible();
    await userEvent.click(forward);
    expect(items()).toHaveLength(2);
    expect(within(items()[0]).getByText("1001")).toBeVisible();
    expect(within(items()[1]).getByText("1000")).toBeVisible();
    expect(forward).toBeDisabled();
    expect(screen.getByText("Orders 11 to 12 of 12")).toBeVisible();
    expect(await downloadHistoryCsv(save)).toHaveLength(13);
    await userEvent.click(back);
    expect(within(items()[0]).getByText("1011")).toBeVisible();
    expect(calls).toHaveBeenCalledTimes(1);
  });

  it("shows when the index range was read and ages it independently of the order dates", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-11T11:00:00.000Z"));
    const view = open([page([first], "only")]);
    try {
      fireEvent.click(screen.getByRole("button", { name: read }));
      await act(async () => { await vi.advanceTimersByTimeAsync(20); });
      const age = screen.getByText("Last read from the index").parentElement!;
      expect(within(age).getByText("Less than a minute ago")).toBeVisible();
      expect(age.querySelector("time")?.dateTime).toMatch(/^2026-12-11T11:00:00/);
      await act(async () => { await vi.advanceTimersByTimeAsync(120_000); });
      expect(within(age).getByText("2 min ago")).toBeVisible();
      expect(screen.getByRole("list", { name: "Indexed orders" }).querySelector("time")?.dateTime).toBe(from.toISOString());
      expect(calls).toHaveBeenCalledTimes(1);
    } finally { view.unmount(); vi.useRealTimers(); }
  });

  it("starts on the newest page when switching between two already-read order ranges", async () => {
    const records = Array.from({ length: 12 }, (_, i) => ({ ...first, id: String(1100 + i), tsMs: String(Number(first.tsMs) + i) }));
    const narrowerEnd = new Date(through.getTime() - 1);
    const view = open([page(records, "one"), page(records, "two")]);
    const older = () => screen.getByRole("button", { name: "Older orders" });
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByRole("list", { name: "Indexed orders" });
    view.rerender(tree(from, narrowerEnd));
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByRole("list", { name: "Indexed orders" });
    await userEvent.click(older());
    expect(screen.getByText("Orders 11 to 12 of 12")).toBeVisible();
    view.rerender(tree());
    expect(screen.getByText("Orders 1 to 10 of 12")).toBeVisible();
    expect(screen.getByRole("button", { name: "Newer orders" })).toBeDisabled();
    expect(calls).toHaveBeenCalledTimes(2);
  });

  it("reads both inclusive boundaries for the wallet and exports the exact indexed order values", async () => {
    const lots = "90071992547409930001";
    open([page([{ ...first, lots }], "one", true), page([second], "two")]);
    expect(calls).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByRole("button", { name: save })).toBeVisible();
    expect(calls.mock.calls.map(([v]) => [v.account, v.after, v.fromMs, v.throughMs])).toEqual(
      [null, "one"].map(after => [first.account, after, first.tsMs, second.tsMs]));
    const [header, ...lines] = await downloadHistoryCsv(save);
    const fields = header.split(",");
    const records = lines.map(line => Object.fromEntries(line.split(",").map((value,i) => [fields[i],value])));
    expect(records).toHaveLength(2);
    expect(records.find(row => row["Order ID"] === first.id)).toMatchObject({
      "Date (UTC)": from.toISOString(), Market: first.market, "Size (lots)": lots,
      "Price (quote units per lot)": first.price, "Network record ID": first.snapshotId,
    });
    expect(records.find(row => row["Order ID"] === second.id)).toMatchObject({
      "Date (UTC)": through.toISOString(), "Price (quote units per lot)": "", "Order type": "Market",
      "Recorded outcome": "Done", "Network record": "Network record not checked",
    });
  });
  it("exports each order once using the latest outcome in the range, exact fills and source coverage", async () => {
    const size = "90071992547409930001", executed = "90071992547409929999";
    const initial = { ...first, outcome: "resting", reason: null, lots: size };
    const final = { ...initial, snapshotId: second.snapshotId, tsMs: second.tsMs,
      filledLots: executed, outcome: "closed", reason: "some lots stayed open", revoked: true };
    const last = page([final, final], "last");
    last.data._metadata = { ...last.data._metadata, lastProcessedHeight: 4900, targetHeight: 4903 };
    open([page([initial], "next", true), last]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByRole("button", { name: save })).toBeVisible();
    expect(screen.getByText("Blank fees and trade totals mean the amounts are unknown.")).toBeVisible();
    const [header, line, ...others] = await downloadHistoryCsv(save);
    expect(others).toHaveLength(0);
    const values = line.split(",");
    const row = Object.fromEntries(header.split(",").map((k,i) => [k,values[i]]));
    expect(row).toMatchObject({
      "Order ID": first.id, "Date (UTC)": through.toISOString(), Side: "Buy", "Order type": "Limit",
      "Size (lots)": size, "Lots traded": executed, "Recorded outcome": "Closed", Reason: final.reason,
      "Network record ID": second.snapshotId, "Network record": "Network record withdrawn",
      "Range start (UTC)": from.toISOString(), "Range end (UTC)": through.toISOString(),
      "Rows shown": "Latest order per ID returned by the index for these dates.",
      "Amount note": "Blank fees and trade totals mean the amounts are unknown.",
    });
    expect(row["Index height"]).toBe("4900");
    expect(row["Index target height"]).toBe("4903");
    expect(row["Index height gap"]).toBe("3");
    expect(screen.getByText("The index was 3 behind its target height.")).toBeVisible();
    expect(row["Fee (smallest units)"]).toBe("");
    expect(row["Gross in the coin's smallest units"]).toBe("");
    expect(row["Net in the coin's smallest units"]).toBe("");
    expect(Number.isFinite(Date.parse(row["Last read (UTC)"]))).toBe(true);
    expect(screen.getByText("1 indexed order.")).toBeVisible();
  });
  it.each([
    ["same snapshot outcome", { outcome: "rejected" }],
    ["same snapshot date", { tsMs: String(Number(first.tsMs)+1) }],
    ["same snapshot lots traded", { filledLots: "1" }],
    ["same snapshot reason", { reason: "a different reason" }],
    ["same snapshot revocation", { revoked: true }],
    ["market", { snapshotId: "14", market: "native_local:2" }],
    ["side", { snapshotId: "14", side: "sell" }],
    ["size", { snapshotId: "14", lots: "29" }],
    ["price", { snapshotId: "14", price: "12" }],
    ["type", { snapshotId: "14", type: "market", price: null }],
  ])("withholds conflicting %s records until the entire range is read again", async (_label, change) => {
    open([page([first], "next", true), page([{ ...first, ...(change as object) }], "last"), page([second], "new")]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("The order records do not match. Try the read again.")).toBeVisible();
    expect(screen.queryByRole("list", { name: "Indexed orders" })).toBeNull();
    expect(screen.queryByRole("button", { name: save })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByRole("button", { name: save })).toBeVisible();
    expect(calls.mock.calls.map(([v]) => v.after)).toEqual([null, "next", null]);
  });
  it("keeps a partial order range out of CSV and resumes at its last cursor", async () => {
    open(Array.from({ length: 21 }, (_, i) => page([{ ...first, id: String(100+i), snapshotId: String(20+i) }], String(i+1), i<20)));
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("This read paused. Read again for more records.")).toBeVisible();
    expect(screen.queryByRole("list", { name: "Indexed orders" })).toBeNull();
    expect(screen.queryByRole("button", { name: save })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByRole("button", { name: save })).toBeVisible();
    expect(await downloadHistoryCsv(save)).toHaveLength(22);
    expect(calls.mock.lastCall?.[0].after).toBe("20");
  });
  it("does not export an index failure or present it as an empty order range", async () => {
    open([{ errors: [{ message: "offline" }] }]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText(/could not read.*try again/i)).toBeVisible();
    expect(screen.queryByRole("list", { name: "Indexed orders" })).toBeNull();
    expect(screen.getByRole("button", { name: read })).toBeEnabled();
    expect(screen.queryByRole("button", { name: save })).toBeNull();
    expect(screen.queryByText("The index returned no orders for these dates.")).toBeNull();
  });
  it("clears the last wallet or date range download when the selected context changes", async () => {
    const view = open([page([first], "one"), page([second], "two")]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByRole("button", { name: save });
    view.rerender(tree(through, through));
    expect(screen.queryByRole("button", { name: save })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByRole("button", { name: save });
    wallet.main = "0x" + "11".repeat(32);
    view.rerender(tree(through, through));
    expect(screen.queryByRole("button", { name: save })).toBeNull();
    expect(calls).toHaveBeenCalledTimes(2);
  });

  it("keeps an order range separate from another end date and from Trade History", async () => {
    const view = open([page([first], "one")]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByRole("button", { name: save });
    view.rerender(tree(from, from));
    expect(screen.queryByRole("button", { name: save })).toBeNull();
    view.rerender(tree());
    expect(await screen.findByRole("button", { name: save })).toBeVisible();
    await userEvent.click(screen.getByRole("link", { name: "Trade History" }));
    expect(screen.getByRole("button", { name: "Read indexed trades for these dates" })).toBeVisible();
    expect(screen.queryByText(/All trade pages returned by the index/)).toBeNull();
    await userEvent.click(screen.getByRole("link", { name: "Order History" }));
    expect(await screen.findByRole("button", { name: save })).toBeVisible();
    expect(calls).toHaveBeenCalledTimes(1);
  });

  it("withholds an order export when the deployment changes across pages and restarts with a fresh cursor", async () => {
    const changed = page([second], "last");
    changed.data._metadata = { ...healthFixture.data._metadata, deployments: { "1": "new" } };
    open([page([first], "one", true), changed, page([second], "new")]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("The history source changed. Read the list again.")).toBeVisible();
    expect(screen.queryByRole("list", { name: "Indexed orders" })).toBeNull();
    expect(screen.queryByRole("button", { name: save })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByRole("button", { name: save })).toBeVisible();
    expect(calls.mock.calls.map(([v]) => v.after)).toEqual([null, "one", null]);
  });

  it("names the partial coverage after a stopped read and never exports an unfinished range", async () => {
    let started = false;
    const view = open([]);
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      const { query, variables } = JSON.parse(init.body);
      if (!query.includes("venueOrders")) return new Response(JSON.stringify(healthFixture));
      if (!variables.after) return new Response(JSON.stringify(page([first], "next", true)));
      started = true;
      return new Promise<Response>((_resolve, reject) => init.signal.addEventListener("abort", () => reject(new Error("stopped")), { once: true }));
    }));
    await userEvent.click(screen.getByRole("button", { name: read }));
    await waitFor(() => expect(started).toBe(true));
    await userEvent.click(screen.getByRole("button", { name: "Stop reading" }));
    expect(await screen.findByText("Read more pages to get all orders.")).toBeVisible();
    expect(screen.queryByRole("list", { name: "Indexed orders" })).toBeNull();
    expect(screen.queryByRole("button", { name: save })).toBeNull();
    view.unmount();
  });
  it("says in both order files that the index was catching up", async () => {
    wallet.trade = "5Trade"; lists = { ...ROWS, orderHistory: [] };
    const rows = page([first], "last");
    rows.data._metadata = { ...rows.data._metadata, lastProcessedHeight: 4840, targetHeight: 4846 };
    open([rows]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    for (const name of [save, combinedOrders]) {
      await screen.findByRole("button", { name });
      const [header, row] = await downloadHistoryCsv(name), shown = row.split(",")[header.split(",").indexOf("Rows shown")];
      expect(shown, name).toContain(HISTORY.indexCatchingUp); expect(shown, name).not.toContain(HISTORY.indexedOrdersComplete);
    }
  });
  it.each([[4846, false], [4845, true]])("offers an empty order file only when the index is near the network (%i)", async (targetHeight, offered) => {
    const empty = page([], null);
    empty.data._metadata = { ...empty.data._metadata, lastProcessedHeight: 4840, targetHeight };
    open([empty]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    await screen.findByText("The index returned no orders for these dates.");
    expect(screen.queryAllByText(HISTORY.indexCatchingUp)).toHaveLength(offered ? 0 : 1);
    expect(screen.queryAllByText(HISTORY.indexedOrdersComplete)).toHaveLength(offered ? 1 : 0);
    expect(screen.queryAllByRole("button", { name: "Save details for these dates" })).toHaveLength(offered ? 1 : 0);
  });
  it("names a successfully read empty order range", async () => {
    const empty = page([], null);
    empty.data._metadata = { ...empty.data._metadata, lastProcessedHeight: 4903, targetHeight: 4900 };
    open([empty]);
    await userEvent.click(screen.getByRole("button", { name: read }));
    expect(await screen.findByText("The index returned no orders for these dates.")).toBeVisible();
    expect(screen.queryByRole("list", { name: "Indexed orders" })).toBeNull();
    expect(screen.getByText("The index had reached its target.")).toBeVisible();
    expect(screen.queryByRole("button", { name: save })).toBeNull();
  });
});
