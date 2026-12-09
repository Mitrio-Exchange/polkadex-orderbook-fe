import { render, screen } from "@testing-library/react";
import { MemoryRouter, Outlet, useLocation } from "react-router-dom";
import { App } from "./App";

vi.mock("@aksumite/react-providers", () => ({}));
vi.mock("@/pages/Legal", () => ({ Legal: () => null, Terms: () => null, Privacy: () => null, Risks: () => <h1>Risk reference</h1> }));
vi.mock("@/components/layout/Maintenance", () => ({ Maintenance: () => null }));
vi.mock("@/components/layout/AppShell", () => ({ AppShell: () => <main><Outlet /></main> }));
vi.mock("@/pages/Home", () => ({ Home: () => <h1>Home entry</h1> }));
vi.mock("@/pages/Markets", () => ({ Markets: () => <h1>Market directory</h1> }));
vi.mock("@/pages/Trade", () => ({ Trade: () => null }));
vi.mock("@/pages/Deposit", () => ({ Deposit: () => null }));
vi.mock("@/pages/Transfer", () => ({ Transfer: () => null }));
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
