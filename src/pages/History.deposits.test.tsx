import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { History } from "./History";

// The pallet logs an account's deposits only until the next snapshot (venue api.md §11), so an
// empty deposits list says they are recent ones, and where the older ones are.
vi.mock("@orderbook/core/hooks", () => ({
  useOpenOrders: () => ({ openOrders: [], isLoading: false, isError: false }),
  useOrderHistory: () => ({ orderHistory: [], isLoading: false, isError: false }),
  useTradeHistory: () => ({ trades: [], isLoading: false, isError: false }),
  useTransactions: () => ({
    deposits: [],
    allWithdrawals: [],
    loading: false,
    isDepositError: false,
    isWithdrawError: false,
  }),
}));

// Its wallet extension assets do not load under jsdom, and no tab here reaches a wallet.
vi.mock("@aksumite/react-providers", () => ({}));

vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress: "5Main", tradeAddress: "5Trade" } }),
}));

vi.mock("@orderbook/core/providers/public/settings", () => ({
  useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }),
}));

describe("the deposits tab", () => {
  it("says no recent deposits and that older ones are on chain, never no deposits", async () => {
    render(
      <MemoryRouter>
        <History />
      </MemoryRouter>
    );
    await userEvent.click(screen.getByRole("button", { name: "Deposits" }));
    expect(screen.getByText("No recent deposits. Older deposits are on chain.")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/No deposits/);
  });
});
