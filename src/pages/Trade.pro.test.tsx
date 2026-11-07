import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { Trade } from "./Trade";
vi.mock("@orderbook/core/hooks/useOrderReadiness", () => ({ useOrderReadiness: () => ({
  state: "open", ready: true, checking: false, canSubmit: () => true, refresh: vi.fn(),
}) }));
vi.mock("@/components/trading/OrderRecovery", () => ({ OrderRecovery: () => <div data-testid="trade-recovery" /> }));

/*
 * The Pro terminal's book and open orders, as a trader reads them.
 *
 * Two defects found when the screens moved to the venue: the book showed the
 * twelve HIGHEST asks, lowest of them at the top, because useOrderbook lists
 * asks highest first and the panel cut the first twelve and reversed them; and
 * the open-orders Amount column read `qty ?? amount`, fields an order does not
 * have, so every amount showed 0.
 */
const MARKET = {
  id: "native-local:7",
  name: "Unit/VQ",
  baseAsset: { id: "native", ticker: "Unit" },
  quoteAsset: { id: "local:7", ticker: "VQ" },
  price_tick_size: 0.001,
  qty_step_size: 0.001,
};
// Twenty ask levels at 1..20, highest first, as useOrderbook gives them.
const ASKS = Array.from({ length: 20 }, (_, i) => [20 - i, 1]);
const ORDER = {
  orderId: "61",
  market: MARKET,
  side: "Bid",
  price: 0.5,
  quantity: "0.002",
  filledQuantity: "0",
  status: "OPEN",
};

vi.mock("@orderbook/core/hooks", () => ({
  useMarkets: () => ({ list: [MARKET], loading: false }),
  useOrderbook: () => ({ asks: ASKS, bids: [[0.4, 0.003]] }),
  useRecentTrades: () => ({ list: [] }),
  useOpenOrders: () => ({ openOrders: [ORDER], isLoading: false, isError: false }),
  useCreateOrder: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSimpleOrder: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useBookLevels: () => null,
  useFunds: () => ({ balances: [] }),
  useCancelOrder: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCancelAllOrders: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/components/trading/PriceChart", () => ({ PriceChart: () => null }));
vi.mock("@/features/simpleTrade/RecentPrices", () => ({ RecentPrices: () => null }));
vi.mock("@/features/simpleTrade/WaitingTrades", () => ({ WaitingTrades: () => null }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({ wallet: { getPair: () => undefined } }) }));
vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress: "5Main", tradeAddress: "5Trade" } }),
}));
vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({
  useConnectWalletProvider: () => ({ localTradingAccounts: [], selectedWallet: undefined }),
}));
vi.mock("@orderbook/core/providers/public/settings", () => ({
  useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }),
}));

const renderPro = async () => {
  render(
    <MemoryRouter initialEntries={["/trading/UnitVQ"]}>
      <Routes>
        <Route path="/trading/:id" element={<Trade />} />
      </Routes>
    </MemoryRouter>
  );
  await userEvent.click(screen.getByRole("button", { name: /advanced view/i }));
};

describe("the Pro terminal", () => {
  it("shows the twelve best asks, the best one next to the mid price", async () => {
    await renderPro();
    expect(screen.getByTestId("trade-recovery")).toBeInTheDocument();
    const asks = screen
      .getAllByRole("button", { name: /^Use ask price/ })
      .map((b) => Number(b.getAttribute("aria-label")?.match(/price ([\d.]+)/)?.[1]));
    expect(asks).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  });

  it("shows an open order's amount", async () => {
    await renderPro();
    const row = screen.getByText("0.002").closest("div")!;
    expect(within(row).getByText("0.5")).toBeInTheDocument();
    expect(within(row).getByText("Buy")).toBeInTheDocument();
  });
});
