import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { TERMS } from "@/copy/terms";
import { SHELL } from "@/copy/shell";
import { TOUR } from "@/copy/tour";
import { TOUR_STORAGE_KEY } from "@/lib/onboarding/tourStorage";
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

it("offers the prompt only on Markets and hands focus back to the guide without connecting", async () => {
  const facts = { isConnected: false, hasTradingAccount: false, hasBalance: false, hasTraded: false };
  localStorage.setItem(TOUR_STORAGE_KEY, JSON.stringify({ dismissed: true }));
  const standalone = render(<MemoryRouter><TourCard facts={facts} /></MemoryRouter>);
  expect(screen.queryByText(SHELL.connectPrompt)).toBeNull();
  standalone.unmount();

  const props = { facts, withConnectPrompt: true };
  render(<MemoryRouter><TourCard {...props} /></MemoryRouter>);
  expect(screen.getByText(SHELL.connectPrompt)).toBeVisible();
  const connect = () => screen.getByRole("button", { name: TERMS.connectWallet });
  expect(connect()).not.toHaveFocus();
  await userEvent.click(screen.getByRole("button", { name: TOUR.show, exact: true }));
  expect(screen.getByText(TOUR.connectTitle)).toBeVisible();
  expect(screen.queryByText(SHELL.connectPrompt)).toBeNull();
  expect(connect()).toHaveFocus();
  await userEvent.click(screen.getByRole("button", { name: TOUR.close }));
  expect(screen.getByText(SHELL.connectPrompt)).toBeVisible();
  expect(connect()).toHaveFocus();
});

it("keeps the guide's phone gutters when the wallet prompt replaces it", async () => {
  const facts = { isConnected: false, hasTradingAccount: false, hasBalance: false, hasTraded: false };
  render(<MemoryRouter><TourCard facts={facts} withConnectPrompt /></MemoryRouter>);
  const guide = screen.getByText(TOUR.connectTitle).parentElement!;
  expect(guide).toHaveClass("px-[16px]");
  await userEvent.click(screen.getByRole("button", { name: TOUR.lookAround }));
  const prompt = screen.getByText(SHELL.connectPrompt).parentElement!;
  expect(prompt).toHaveClass("px-[16px]", "md:px-4");
  expect(prompt).toContainElement(screen.getByRole("button", { name: TERMS.connectWallet }));
  expect(prompt).toContainElement(screen.getByRole("button", { name: TOUR.show }));
});
