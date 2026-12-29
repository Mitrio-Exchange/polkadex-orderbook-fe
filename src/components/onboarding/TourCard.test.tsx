import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { TourCard } from "./TourCard";

vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({}) }));
vi.mock("@orderbook/core/providers/public/nativeApi", () => ({ useNativeApi: () => ({ api: null }) }));

it("names the close action for readers and dismisses the first-run guide", async () => {
  const dismiss = vi.fn();
  const facts = { isConnected: false, hasTradingAccount: false, hasBalance: false, hasTraded: false };
  render(<MemoryRouter><TourCard facts={facts} onDismissed={dismiss} /></MemoryRouter>);
  await userEvent.click(screen.getByRole("button", { name: "Close this guide" }));
  expect(dismiss).toHaveBeenCalledOnce();
  expect(screen.queryByRole("button", { name: "Close this guide" })).toBeNull();
});

it("counts the step a person is on, not the steps behind them", () => {
  const facts = { isConnected: false, hasTradingAccount: false, hasBalance: false, hasTraded: false };
  render(<MemoryRouter><TourCard facts={facts} onDismissed={() => {}} /></MemoryRouter>);
  expect(screen.getByText(/^Step 1 of [23]$/)).toBeInTheDocument();
});

it("marks completed guide steps in violet and keeps the step number visible", () => {
  const facts = { isConnected: true, hasTradingAccount: true, hasBalance: false, hasTraded: false };
  render(<MemoryRouter><TourCard facts={facts} /></MemoryRouter>);
  const step = screen.getByText(/^Step 2 of [23]$/);
  const bars = step.nextElementSibling!;
  expect(bars.firstElementChild).toHaveClass("bg-structure");
  expect(bars.lastElementChild).toHaveClass("bg-border");
});
