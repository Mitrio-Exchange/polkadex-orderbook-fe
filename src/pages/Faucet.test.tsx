import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { CHAIN } from "@/config/brand";
import { WALLET } from "@/lib/routes/wallet";
import { Faucet } from "./Faucet";

const mode = vi.hoisted(() => ({ enabled: true }));
vi.mock("@/lib/faucet/api", () => ({ faucetEnabled: () => mode.enabled }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: {} }) }));

it("says test coins have no value and asks the visitor to choose a coin", () => {
  mode.enabled = true;
  render(<MemoryRouter><Faucet /></MemoryRouter>);
  expect(screen.getByText("These coins have no value. Use them only on test networks.")).toBeVisible();
  expect(screen.getByRole("option", { name: "Choose a coin" })).toBeInTheDocument();
});

it("offers a route check when test coins are unavailable", () => {
  mode.enabled = false;
  render(<MemoryRouter><Faucet /></MemoryRouter>);
  expect(screen.getByText(`Test coins only work on test networks. Check the bridge for routes to ${CHAIN.name}.`)).toBeVisible();
  expect(screen.getByRole("link", { name: "Check bridge routes" })).toHaveAttribute("href", WALLET.bridge);
});
