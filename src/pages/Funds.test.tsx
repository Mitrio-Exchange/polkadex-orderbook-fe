import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { Wallet } from "./Wallet";
import { Deposit } from "./Deposit";
import { ADD_FUNDS } from "@/copy/addFunds";
import { EXIT_RECOVERY } from "@/copy/exitRecovery";
import { FUNDS } from "@/copy/funds";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { TERMS } from "@/copy/terms";
import { TRADE, WALLET, transferLink } from "@/lib/routes/wallet";
import { UNKNOWN_FIGURE } from "@/lib/trading/tickerDisplay";

/*
 * Story A2, sprint 2: the words on the Funds page and on Send to wallet.
 *
 * The page said "Wallet", "Funding", "Trading", "Deposit", "Withdraw" and
 * "Your funding account holds deposits" (review 2026-11-18, 2.2 stuck point 7),
 * and Send to wallet said the only way out was a bridge (stuck point 9). It had
 * no test at all.
 */

type ReadState = "ready" | "loading" | "failed" | "stale";
const state = {
  connected: true,
  device: true,
  catalogue: "ready" as ReadState,
  balances: [] as unknown[],
  trading: "ready" as ReadState,
  wallet: "ready" as ReadState,
  asked: undefined as string | undefined,
  onTheWay: { toExchange: null, toWallet: null } as { toExchange: Map<string, string | null> | null; toWallet: Map<string, string | null> | null },
};

vi.mock("@orderbook/core/hooks", () => ({
  useFunds: (options?: { onTheWay?: string }) => (state.asked = options?.onTheWay, {
    balances: state.balances, assetsState: state.catalogue,
    tradingBalanceState: state.trading, walletBalanceState: state.wallet,
    loading: state.trading === "loading" || state.wallet === "loading",
    isError: state.trading === "failed" || state.wallet === "failed",
    onTheWay: state.onTheWay,
  }),
}));
vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress: state.connected ? "5Main" : "", tradeAddress: state.device ? "5Trade" : "" } }),
}));
vi.mock("@orderbook/core/providers/public/settings", () => ({
  useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }),
}));
vi.mock("@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService", () => ({
  useOrderbookService: () => ({ assets: [] }),
}));

const BALANCES = [
  { asset: { id: "1", ticker: "USDT", name: "Tether", decimal: 6 }, onChainBalance: "10", freeText: "5", reservedText: "1" },
];

const page = (path: string, element: JSX.Element) =>
  render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>);

/** Words that PRODUCT.md P1 keeps off every screen but Settings > This device. */
const TWO_ACCOUNT_WORDS = ["funding", "trading account", "deposit", "withdraw", "main account"];

beforeEach(() => {
  state.connected = true;
  state.device = true;
  state.catalogue = "ready";
  state.balances = BALANCES;
  state.trading = "ready";
  state.wallet = "ready";
  state.onTheWay = { toExchange: null, toWallet: null };
});

describe("the Funds page", () => {
  it("is called Funds and names the wallet, ready and held parts of a coin", () => {
    page(WALLET.root, <Wallet />);
    expect(screen.getByRole("heading", { name: FUNDS.title })).toBeInTheDocument();
    expect(FUNDS.title).toBe(TERMS.funds);
    expect(screen.getAllByText(FUNDS.inWallet).length).toBeGreaterThan(0);
    expect(screen.getAllByText(FUNDS.ready).length).toBeGreaterThan(0);
    expect(screen.getByText(FUNDS.inWaitingTrades)).toBeInTheDocument();
  });

  it("never shows the two-account words (PRODUCT.md P1)", () => {
    page(WALLET.root, <Wallet />);
    const text = (document.body.textContent ?? "").toLowerCase();
    // Positive twin: the probe reads the rendered page.
    expect(text).toContain(FUNDS.subtitle.toLowerCase());
    for (const word of TWO_ACCOUNT_WORDS) expect(text, word).not.toContain(word);
  });

  it("links Add funds, Send to wallet, Trade and History", () => {
    page(WALLET.root, <Wallet />);
    const href = (name: string) => screen.getByRole("link", { name }).getAttribute("href");
    const adds = screen.getAllByRole("link", { name: TERMS.addFunds }).map((l) => l.getAttribute("href"));
    expect(adds).toContain(WALLET.deposit);
    expect(screen.getByRole("link", { name: /^Add USDT/ })).toHaveAttribute("href", transferLink("to-trading", "1"));
    expect(screen.queryByRole("link", { name: "Move coins" })).toBeNull();
    expect(href(TERMS.sendToWallet)).toBe("/wallet/send");
    expect(href(TERMS.trade)).toBe(TRADE.markets);
    // History lives inside Funds now that the bar does not link it (UX.md 1),
    // and opens on the withdrawals tab, where sends are collected.
    expect(href(TERMS.history)).toBe(historyLink(HISTORY_TAB.withdrawals));
    expect(href(FUNDS.device)).toBe(WALLET.accounts);
  });

  it("gives each coin its own exchange total with the wallet amount on its own line", () => {
    state.balances = [...BALANCES, { asset: { id: "2", ticker: "VQ", name: "Quote", decimal: 6 }, onChainBalance: "3", freeText: "2", reservedText: "0.4" }];
    page(WALLET.root, <Wallet />);
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("6 USDT")).toBeVisible();
    expect(within(rows[0]).getByText("10")).toBeVisible();
    expect(within(rows[1]).getByText("2.4 VQ")).toBeVisible();
    expect(within(rows[1]).getByText("3")).toBeVisible();
    expect(screen.queryByText(UNKNOWN_FIGURE)).toBeNull();
  });

  it("shows a partial total for a read that supplied no exact amounts", () => {
    state.balances = [{ asset: { id: "1", ticker: "USDT", name: "Tether", decimal: 6 }, free: 5, reserved: 1 }];
    page(WALLET.root, <Wallet />);
    expect(screen.getByText(/total.*(?:unknown|not complete)|could not read.*total/i)).toBeVisible();
    expect(screen.queryByText("6 USDT")).toBeNull();
  });

  it("says why the list is empty in the deck's words", () => {
    state.balances = [];
    page(WALLET.root, <Wallet />);
    expect(screen.getByText(FUNDS.empty)).toBeInTheDocument();
  });

  it("asks to connect in the deck's words", () => {
    state.connected = false;
    page(WALLET.root, <Wallet />);
    expect(screen.getByText(FUNDS.connect)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: TERMS.connectWallet })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Connect Wallet" })).toBeNull();
  });
});

it("keeps the Add funds coin choice on its own screen", () => {
  page(WALLET.deposit + "?asset=native", <Deposit />);
  expect(screen.getByRole("heading", { name: TERMS.addFunds })).toBeVisible();
  expect(screen.getAllByRole("link").some(link => link.getAttribute("href") === transferLink("to-trading", "native"))).toBe(true);
});

it("offers direct recovery from Funds before connecting a wallet",()=>{
  state.connected=false;
  render(<MemoryRouter><Wallet /></MemoryRouter>);
  expect(screen.getByRole("link",{name:"Take coins out directly"})).toHaveAttribute("href","/exit");
});


describe("per-coin holdings on Funds", () => {
  const unit = {
    asset: { id: "native", ticker: "UNIT", name: "Native unit", decimal: 18 },
    freeText: "9007199254740993.000000000000000001", reservedText: "0.000000000000000009",
    free: 9007199254740992, reserved: 9e-18, onChainBalance: "5.000000000000000003",
  };
  const local = {
    asset: { id: "local:7", ticker: "UNIT", name: "Local unit", decimal: 6 },
    freeText: "1.2", reservedText: "0.23", free: 1.2, reserved: 0.23, onChainBalance: "99",
  };
  // Accept either grouped or ungrouped figures, with or without a ticker.
  const figure = (value: string) => (text: string) =>
    text.replace(/,/g, "").split(/\s+/)[0] === value;

  it("wraps exact holdings in triplets on either side of the decimal without inserting characters", () => {
    const walletTotalText = "1234567.000000000000000019";
    state.balances = [{ ...unit, walletTotalText }, local];
    page(WALLET.root, <Wallet />);
    const [native, second] = screen.getAllByRole("listitem");
    const check = (field: Element, parts: string[]) => {
      expect(field.textContent).toBe(parts.join(""));
      expect.soft(Array.from(field.childNodes).filter(node => node.nodeType === Node.TEXT_NODE)
        .map(node => node.textContent)).toEqual(parts);
      expect.soft(field.querySelectorAll("wbr")).toHaveLength(parts.length - 1);
    };
    const groups = ["9", "007", "199", "254", "740", "993", ".000", "000", "000", "000", "000"];
    check(native.querySelector("strong")!, [...groups, "01 UNIT"]);
    const [ready, held, wallet, unlocked] = native.querySelectorAll("dd");
    check(ready, [...groups, "001"]);
    check(held, ["0", ".000", "000", "000", "000", "000", "009"]);
    check(wallet, ["1", "234", "567", ".000", "000", "000", "000", "000", "019"]);
    check(unlocked, ["5", ".000", "000", "000", "000", "000", "003"]);
    expect(second.querySelector("strong")!.textContent).toBe("1.43 UNIT");
    expect(within(second).getByRole("link", { name: FUNDS.addCoin("UNIT (local:7)") }))
      .toHaveAttribute("href", transferLink("to-trading", "local:7"));
  });

  it("groups incoming and outgoing amounts separately and leaves the unit and guidance intact", () => {
    state.onTheWay = { toExchange: new Map([["1", "123456.789012"]]), toWallet: new Map([["1", "0.000001"]]) };
    page(WALLET.root, <Wallet />);
    const incoming = screen.getByText(FUNDS.toExchange("123456.789012", "USDT"));
    const outgoing = screen.getByText(FUNDS.toWallet("0.000001", "USDT"));
    expect.soft(incoming.querySelectorAll("wbr")).toHaveLength(3);
    expect.soft(outgoing.querySelectorAll("wbr")).toHaveLength(2);
    expect(screen.getByText("6 USDT")).toBeVisible();
  });

  it("restores grouping after a stale read without showing cached digits as current", () => {
    state.balances = [{ ...unit, walletTotalText: "1000" }];
    state.wallet = state.trading = "stale";
    const view = page(WALLET.root, <Wallet />);
    const row = screen.getByRole("listitem");
    expect(row.querySelector("strong")!.textContent).toBe(UNKNOWN_FIGURE);
    expect(row.querySelectorAll("wbr")).toHaveLength(0);
    expect(row).not.toHaveTextContent(unit.freeText);
    expect(row).toHaveTextContent(FUNDS.stale);
    state.wallet = state.trading = "ready";
    view.rerender(<MemoryRouter initialEntries={[WALLET.root]}><Wallet /></MemoryRouter>);
    expect(row.querySelector("strong wbr")).toBeInTheDocument();
    expect(row).not.toHaveTextContent(FUNDS.stale);
    expect(row).toHaveTextContent(unit.freeText);
  });

  it("shows the full exchange total and its exact ready and held parts", () => {
    state.balances = [unit, local];
    page(WALLET.root, <Wallet />);
    expect(screen.getByText(figure("9007199254740993.00000000000000001"))).toBeVisible();
    expect(screen.getByText(figure(unit.freeText))).toBeVisible();
    expect(screen.getByText(figure(unit.reservedText))).toBeVisible();
    expect(screen.getByText(figure(unit.onChainBalance))).toBeVisible();
    expect(screen.getByText(figure("1.43"))).toBeVisible();
    expect(screen.queryAllByText(figure("100.43"))).toHaveLength(0);
  });

  it("distinguishes the native wallet total from its exact unlocked amount", () => {
    const walletTotalText = "9007199254740993.000000000000000009";
    state.balances = [{ ...unit, walletTotalText }];
    page(WALLET.root, <Wallet />);
    const coin = screen.getByRole("listitem");
    expect(within(coin).getByText(figure(walletTotalText))).toBeVisible();
    expect(within(coin).getByText(figure(unit.onChainBalance))).toBeVisible();
    expect(within(coin).getByText("Unlocked in wallet")).toBeVisible();
    expect(within(coin).getByText(FUNDS.inWallet)).toBeVisible();
  });

  it("keeps fully locked native coins visible with Hide zero selected", () => {
    state.balances = [{ ...unit, freeText: "0", reservedText: "0", onChainBalance: "0", walletTotalText: "27" }];
    page(WALLET.root, <Wallet />);
    expect(screen.getByRole("checkbox", { name: FUNDS.hideZero })).toBeChecked();
    expect(screen.getByText(figure("27"))).toBeVisible();
    expect(screen.queryByText(FUNDS.allZero)).toBeNull();
  });

  it("keeps a native coin visible when its total is unknown and spendable funds are zero", () => {
    state.balances = [{ ...unit, freeText: "0", reservedText: "0", onChainBalance: "0" }];
    page(WALLET.root, <Wallet />);
    expect(screen.getByText(unit.asset.name)).toBeVisible();
    expect(screen.queryByText(FUNDS.allZero)).toBeNull();
  });

  it("labels the wallet total and unlocked amount independently of the exchange", () => {
    state.balances = [{ ...unit, walletTotalText: "84" }, local];
    page(WALLET.root, <Wallet />);
    const [nativeRow, localRow] = screen.getAllByRole("listitem");
    expect(within(nativeRow).getByText(FUNDS.inWallet).nextElementSibling).toHaveTextContent(/^84$/);
    expect(within(nativeRow).getByText("Unlocked in wallet").nextElementSibling).toHaveTextContent(unit.onChainBalance);
    expect(within(localRow).getByText(FUNDS.inWallet).nextElementSibling).toHaveTextContent(/^99$/);
    expect(within(localRow).queryByText("Unlocked in wallet")).toBeNull();
  });

  it("explains a missing native wallet total without hiding unlocked funds", () => {
    state.balances = [unit];
    page(WALLET.root, <Wallet />);
    expect(screen.getByText("Could not read the wallet total.")).toBeVisible();
    expect(screen.getByText(FUNDS.inWallet).nextElementSibling).toHaveTextContent(UNKNOWN_FIGURE);
    expect(screen.getByText("Unlocked in wallet").nextElementSibling).toHaveTextContent(unit.onChainBalance);
  });

  it.each(["stale", "failed"] as const)("withholds a cached native wallet total on a %s read", status => {
    state.wallet = status;
    state.balances = [{ ...unit, walletTotalText: "83", onChainBalance: undefined }];
    page(WALLET.root, <Wallet />);
    expect(screen.queryByText(figure("83"))).toBeNull();
    expect(screen.getByText(status === "stale" ? "Out of date" : "Could not refresh")).toBeVisible();
    expect(screen.getByText(figure(unit.freeText))).toBeVisible();
  });

  it("opens Add for each wallet coin by its own id even when tickers match", () => {
    state.balances = [unit, local];
    page(WALLET.root, <Wallet />);
    const links = screen.getAllByRole("link", { name: /^Add(?: |$)/ });
    for (const coin of [unit, local]) {
      const add = links.filter(link => link.getAttribute("href") === transferLink("to-trading", coin.asset.id));
      expect(add, coin.asset.name).toHaveLength(1);
      expect(add[0]).toBeVisible();
    }
  });

  it("keeps a partially unknown coin visible with Hide zero on", () => {
    state.balances = [{ ...local, free: 0, freeText: "0", reserved: NaN, reservedText: undefined, onChainBalance: "0" }];
    page(WALLET.root, <Wallet />);
    expect(screen.getByText(local.asset.name)).toBeVisible();
    expect(screen.getByText(/total.*(?:unknown|not complete)|could not read.*total/i)).toBeVisible();
    expect(screen.queryByText(FUNDS.allZero)).toBeNull();
  });

  it("keeps the healthy wallet amount separate when a trading refresh fails", () => {
    state.trading = "failed";
    state.balances = [local];
    page(WALLET.root, <Wallet />);
    expect(screen.queryAllByText(figure("1.2"))).toHaveLength(0);
    expect(screen.queryAllByText(figure("1.43"))).toHaveLength(0);
    expect(screen.getByText(figure("99"))).toBeVisible();
  });

  it("keeps the exchange total when a wallet refresh fails", () => {
    state.wallet = "failed";
    state.balances = [local];
    page(WALLET.root, <Wallet />);
    expect(screen.getByText(figure("1.43"))).toBeVisible();
    expect(screen.queryAllByText(figure("99"))).toHaveLength(0);
  });
});

it.each(["loading", "failed"] as const)("does not claim an empty wallet when the coin list is %s", status => {
  state.catalogue = status;
  state.balances = [];
  page(WALLET.root, <Wallet />);
  expect(screen.queryByText(FUNDS.empty)).toBeNull();
  expect(screen.getByText(status === "loading" ? "Checking coins..." : "Could not read the coin list.")).toBeVisible();
});

it.each([
  ["loading", undefined, "Checking..."],
  ["failed", undefined, "Could not read"],
  ["failed", "12", "Could not refresh"],
  ["stale", "12", "Out of date"],
] as const)("names a %s wallet read with cached value %s", (status, saved, message) => {
  state.wallet = status;
  state.balances = [{ ...BALANCES[0], onChainBalance: saved }];
  page(WALLET.root, <Wallet />);
  expect(screen.getByText(message)).toBeVisible();
  expect(screen.getByText("6 USDT")).toBeVisible();
});

it("keeps exchange figures unknown without promising a read when the device is absent", () => {
  state.device = false;
  state.trading = "loading";
  page(WALLET.root, <Wallet />);
  expect(screen.getByText("Set up this device to see your exchange balance.")).toBeVisible();
  expect(screen.queryByText("Checking...")).toBeNull();
  expect(screen.queryByText("6 USDT")).toBeNull();
});

it("hides only a fully known zero and reveals its measured zero total on request", () => {
  state.balances = [{ ...BALANCES[0], freeText: "0", reservedText: "0", onChainBalance: "0" }];
  page(WALLET.root, <Wallet />);
  expect(screen.getByText(FUNDS.allZero)).toBeVisible();
  expect(screen.getByText("Some wallet coins may be locked.")).toBeVisible();
  expect(screen.queryByText(/you have zero of each coin/i)).toBeNull();
  fireEvent.click(screen.getByRole("checkbox", { name: FUNDS.hideZero }));
  expect(screen.getByText("0 USDT")).toBeVisible();
});

it("shows the coin IDs and names Add unambiguously when coin names collide", () => {
  state.balances = [
    { ...BALANCES[0], asset: { ...BALANCES[0].asset, id: "native" } },
    { ...BALANCES[0], asset: { ...BALANCES[0].asset, id: "local:7" } },
  ];
  page(WALLET.root, <Wallet />);
  for (const id of ["native", "local:7"]) {
    const row = screen.getByText(id).closest("li")!;
    expect(within(row).getByRole("link", { name: `Add USDT (${id})` })).toHaveAttribute("href", transferLink("to-trading", id));
  }
});

it.each(["wallet", "trading"] as const)("marks the silent %s source out of date and preserves the other amount", source => {
  state[source] = "stale";
  page(WALLET.root, <Wallet />);
  expect(screen.getByText("Out of date")).toBeVisible();
  const total = "6 USDT", wallet = "10";
  expect(screen.getByText(source === "wallet" ? total : wallet)).toBeVisible();
  expect(screen.queryByText(source === "wallet" ? wallet : total)).toBeNull();
  expect(screen.queryByText("Checking...")).toBeNull();
});

describe("coins on their way", () => {
  it("names what left one side and has not reached the other, without adding it to a balance", () => {
    state.onTheWay = { toExchange: new Map([["1", "7.5"]]), toWallet: new Map([["1", "2"]]) };
    page(WALLET.root, <Wallet />);
    expect(screen.getByText(FUNDS.toExchange("7.5", "USDT"))).toBeVisible();
    expect(screen.getByText(FUNDS.toWallet("2", "USDT"))).toBeVisible();
    // A send can wait for a check or for the user, so nothing says that it moves.
    expect(FUNDS.toWallet("2", "USDT")).toBe("2 USDT sent, but not in your wallet yet. See History.");
    expect(screen.getByText("6 USDT")).toBeVisible(); expect(screen.getByText("10")).toBeVisible();
  });
  it("says that something is on its way when the amount cannot be read, and nothing when that is unknown", () => {
    state.onTheWay = { toExchange: new Map([["1", null]]), toWallet: null };
    page(WALLET.root, <Wallet />);
    expect(screen.getByText(FUNDS.toExchangeUnknown)).toBeVisible(); expect(state.asked).toBe("all");
    expect(screen.queryByText(/not in your wallet yet/i)).toBeNull();
  });
  it("keeps a coin on the list while all of it is on its way", () => {
    state.balances = [{ ...BALANCES[0], freeText: "0", reservedText: "0", onChainBalance: "0" }];
    state.onTheWay = { toExchange: new Map([["1", "7.5"]]), toWallet: null };
    page(WALLET.root, <Wallet />);
    expect(screen.getByText(FUNDS.toExchange("7.5", "USDT"))).toBeVisible();
  });
});

it("identifies the Funds routes even before hover", () => {
  page(WALLET.root, <Wallet />);
  for (const name of [FUNDS.history, EXIT_RECOVERY.title, /^Add USDT/, FUNDS.device]) {
    expect.soft(screen.getByRole("link", { name })).toHaveClass("text-text", "underline", "trade-focus");
  }
});

it("distinguishes the two Add funds routes from the receiving address", () => {
  page(WALLET.deposit, <Deposit />);
  for (const name of [ADD_FUNDS.inWallet, ADD_FUNDS.anotherNetwork, ADD_FUNDS.otherWallet]) {
    const label = screen.getByText(name);
    expect.soft(label.parentElement?.previousElementSibling).toHaveClass("text-muted");
    if (name !== ADD_FUNDS.otherWallet) {
      expect.soft(label).toHaveClass("text-text", "underline");
      expect.soft(label.closest("a")).toHaveClass("trade-focus");
    } else expect(label.closest("a")).toBeNull();
  }
  expect.soft(screen.getByRole("link", { name: ADD_FUNDS.toTrading })).toHaveClass("text-text", "underline", "trade-focus");
});
