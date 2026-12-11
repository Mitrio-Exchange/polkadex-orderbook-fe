import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { Wallet } from "./Wallet";
import { Deposit } from "./Deposit";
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

const state = { connected: true, balances: [] as unknown[] };

vi.mock("@orderbook/core/hooks", () => ({
  useFunds: () => ({ balances: state.balances, loading: false, isError: false }),
}));
vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress: state.connected ? "5Main" : "" } }),
}));
vi.mock("@orderbook/core/providers/public/settings", () => ({
  useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }),
}));
vi.mock("@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService", () => ({
  useOrderbookService: () => ({ assets: [] }),
}));

const BALANCES = [
  { asset: { id: "1", ticker: "USDT", name: "Tether" }, onChainBalance: "10", free: "5", inOrders: "1" },
];

const page = (path: string, element: JSX.Element) =>
  render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>);

/** Words that PRODUCT.md P1 keeps off every screen but Settings > This device. */
const TWO_ACCOUNT_WORDS = ["funding", "trading account", "deposit", "withdraw", "main account"];

beforeEach(() => {
  state.connected = true;
  state.balances = BALANCES;
});

describe("the Funds page", () => {
  it("is called Funds and names both panels as docs/UX.md does", () => {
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
    // The panel's button opens the choices; the one between the panels goes
    // straight to the form. Both are Add funds (review of sprint 2).
    const adds = screen.getAllByRole("link", { name: TERMS.addFunds }).map((l) => l.getAttribute("href"));
    expect(adds).toContain(WALLET.deposit);
    expect(adds).toContain(transferLink("to-trading"));
    expect(screen.queryByRole("link", { name: "Move coins" })).toBeNull();
    expect(href(TERMS.sendToWallet)).toBe("/wallet/send");
    expect(href(TERMS.trade)).toBe(TRADE.markets);
    // History lives inside Funds now that the bar does not link it (UX.md 1),
    // and opens on the withdrawals tab, where sends are collected.
    expect(href(TERMS.history)).toBe(historyLink(HISTORY_TAB.withdrawals));
    expect(href(FUNDS.device)).toBe(WALLET.accounts);
  });

  it("says a total of more than one coin in words, never as the unknown mark (review of #42)", () => {
    state.balances = [...BALANCES, { asset: { id: "2", ticker: "VQ", name: "Test coin" }, onChainBalance: "3", free: "2", inOrders: "0" }];
    page(WALLET.root, <Wallet />);
    expect(screen.getAllByText(FUNDS.mixed)).toHaveLength(2);
    expect(screen.queryByText(UNKNOWN_FIGURE)).toBeNull();
  });

  it("gives one coin's total as a figure with its ticker", () => {
    // Positive twin of the sentence: one coin has a total.
    page(WALLET.root, <Wallet />);
    expect(screen.getByText("10 USDT")).toBeInTheDocument();
    expect(screen.queryByText(FUNDS.mixed)).toBeNull();
  });

  it("shows the unknown mark for a total it could not read", () => {
    // Positive twin of the mark's absence above: the query finds it when it is drawn.
    state.balances = [{ asset: { id: "1", ticker: "USDT", name: "Tether" } }];
    page(WALLET.root, <Wallet />);
    expect(screen.getAllByText(UNKNOWN_FIGURE).length).toBeGreaterThan(0);
    expect(screen.queryByText(FUNDS.mixed)).toBeNull();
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
