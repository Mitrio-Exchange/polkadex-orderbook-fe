import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { TRADE_VIEW_KEY } from "@/lib/trade/viewPreference";
import { Trade } from "./Trade";
vi.mock("@orderbook/core/hooks/useOrderReadiness", () => ({ useOrderReadiness: () => ({
  state: "open", ready: true, checking: false, canSubmit: () => true, refresh: vi.fn(),
}) }));
vi.mock("@/components/trading/OrderRecovery", () => ({ OrderRecovery: () => null }));
import { marketUnavailableMessage } from "@/lib/trading/marketState";
import { MARKET_SWITCH } from "@/copy/marketSwitch";

/*
 * A link to a market that does not exist. Before 2026-10-02 the lookup fell
 * back to the first market in the list, so /trading/ETHUSDT on a list without
 * ETH opened PDEX/USDT, tradeable, under the wrong name. Simple mode (the
 * default) never had a "not found" state at all.
 */
let marketsLoading = false;
let cached = false;
let marketsFailed = false;
const PDEX = {
  id: "PDEX-1",
  name: "PDEX/USDT",
  baseAsset: { id: "PDEX", ticker: "PDEX" },
  quoteAsset: { id: "1", ticker: "USDT" },
};

vi.mock("@orderbook/core/hooks", () => ({
  useMarkets: () => ({ list: marketsFailed && !cached ? [] : [PDEX], loading: marketsLoading, isError: marketsFailed }),
  useOrderbook: () => ({}),
  useRecentTrades: () => ({ list: [] }),
  useOpenOrders: () => ({ data: [] }),
  useCreateOrder: () => ({ mutateAsync: vi.fn(), loading: false }),
  useSimpleOrder: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useBookLevels: () => null,
  useSimpleBook: () => ({ levels: null, readCurrent: () => null }),
  useFunds: () => ({ balances: [] }),
}));

// Wallet stack: imported by the page, never reached on the unknown path.
vi.mock("@aksumite/react-providers", () => ({
  useUserAccounts: () => ({
    wallet: {
      getPair: (address: string) => {
        throw new Error(`Unable to retrieve keypair '${address}'`);
      },
    },
  }),
}));
vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress: "", tradeAddress: "" } }),
}));
vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({
  useConnectWalletProvider: () => ({ localTradingAccounts: [], selectedWallet: undefined }),
}));
vi.mock("@orderbook/core/providers/public/settings", () => ({
  useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }),
}));

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/trading/:id" element={<Trade />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );

describe("Trade on a market that does not exist", () => {
  it("says so, offers the way out, and offers no order form", () => {
    marketsLoading = false;
    renderAt("/trading/ETHUSDT");
    expect(screen.getByRole("alert").textContent).toBe(marketUnavailableMessage("ETHUSDT"));
    expect(screen.getByRole("alert")).toHaveTextContent(/check the link or browse markets/i);
    expect(screen.getByRole("link", { name: /browse markets/i })).toHaveAttribute("href", "/markets");
    expect(screen.queryByRole("button", { name: /^buy/i })).toBeNull();
    // And it is not quietly showing the first market instead. The switcher
    // lists PDEX/USDT as a market to move to (review 3.1 C4), but the one
    // selected is the id that was asked for, and nothing else names PDEX.
    expect(screen.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveValue("ETHUSDT");
    expect(screen.getByRole("option", { name: "PDEX/USDT" })).not.toHaveProperty("selected", true);
    expect(screen.queryByText("PDEX/USDT", { ignore: "script, style, option" })).toBeNull();
  });

  it.each([["simple", false], ["simple", true], ["pro", false], ["pro", true]] as const)(
    "distinguishes failed reads in %s with cached list %s", (view, hasCache) => {
    cached = hasCache;
    marketsLoading = false;
    marketsFailed = true;
    try {
      localStorage.setItem(TRADE_VIEW_KEY, view);
      renderAt("/trading/ETHUSDT");
      expect(screen.queryByText(/you are still on this one/i)).toBeNull();
      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent(/could not check this market/i);
      expect(alert).toHaveTextContent(/check your connection/i);
      expect(alert).not.toHaveTextContent(/delisted|wrong link/i);
      expect(screen.getByRole("link", { name: /browse markets/i })).toHaveAttribute("href", "/markets");
      expect(screen.queryByRole("button", { name: /^buy/i })).toBeNull();
    } finally {
      localStorage.removeItem(TRADE_VIEW_KEY);
      cached = false;
      marketsFailed = false;
    }
  });

  it("names the page in a heading, with the market only once it is known (#89)", () => {
    marketsLoading = false;
    const known = renderAt("/trading/PDEX-1");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^Trade PDEX\/USDT$/);
    known.unmount();
    renderAt("/trading/ETHUSDT");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^Trade$/);
  });

  it("does not claim 'not found' while the list is still loading", () => {
    marketsLoading = true;
    renderAt("/trading/ETHUSDT");
    expect(screen.queryByText(marketUnavailableMessage("ETHUSDT"))).toBeNull();
  });
});

it("keeps the missing market recovery link recognisable without colour", () => {
  marketsLoading = false;
  renderAt("/trading/ETHUSDT");
  const link = screen.getByRole("link", { name: /browse markets/i });
  expect(link).toHaveAttribute("href", "/markets");
  expect(link).toHaveClass("text-text", "underline", "min-h-[44px]");
});
