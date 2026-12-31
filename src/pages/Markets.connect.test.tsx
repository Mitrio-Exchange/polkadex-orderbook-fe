import { beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { TERMS } from "@/copy/terms";
import { SHELL } from "@/copy/shell";
import { TOUR } from "@/copy/tour";
import { TOUR_STORAGE_KEY, loadPreferences } from "@/lib/onboarding/tourStorage";
import { Markets } from "./Markets";

const state = vi.hoisted(() => ({ account: "", api: undefined as unknown, open: vi.fn() }));
vi.mock("@orderbook/core/hooks", () => ({
  useMarkets: () => ({ list: [], loading: false, isError: false, tickersRead: 0 }),
  useFunds: () => ({ balances: [] }),
  useOrderHistory: () => ({ orderHistory: [] }),
}));
vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress: state.account } }),
}));
vi.mock("@orderbook/core/providers/public/settings", () => ({
  useSettingsProvider: () => ({ onToogleConnectExtension: state.open }),
}));
vi.mock("@orderbook/core/providers/public/nativeApi", () => ({ useNativeApi: () => ({ api: state.api }) }));

const page = () => <MemoryRouter><Markets /></MemoryRouter>;
const button = (name: string) => screen.getByRole("button", { name, exact: true });
const connect = () => button(TERMS.connectWallet);

beforeEach(() => {
  state.open.mockClear();
  state.api = undefined;
  state.account = "";
});

it("leaves visual priority to the header and opens the chooser once from the first guide", async () => {
  render(page());
  expect(screen.getByRole("heading", { name: TOUR.connectTitle })).toBeVisible();
  expect(screen.queryByText(SHELL.connectPrompt)).toBeNull();
  connect().focus();
  await userEvent.keyboard("{Enter}");
  expect(state.open).toHaveBeenCalledExactlyOnceWith(true);
  expect(connect()).not.toHaveClass("primary-action");
  expect(connect()).toHaveClass("underline", "text-text");
  expect(loadPreferences().dismissed).toBe(false);
});

it.each([TOUR.close, TOUR.lookAround])("keeps a secondary way in after %s and a return visit", async name => {
  const view = render(page());
  await userEvent.click(button(name));
  expect(screen.queryByText(TOUR.connectTitle)).toBeNull();
  expect(screen.getByText(SHELL.connectPrompt)).toBeVisible();
  expect(loadPreferences().dismissed).toBe(true);
  expect(state.open).not.toHaveBeenCalled();
  expect(connect()).toHaveFocus();
  view.unmount();
  const next = render(page());
  expect(screen.queryByText(TOUR.connectTitle)).toBeNull();
  expect(connect()).not.toHaveClass("primary-action");
  expect(connect()).toHaveClass("underline", "text-text");
  await userEvent.click(connect());
  expect(state.open).toHaveBeenCalledExactlyOnceWith(true);
  state.account = "connected";
  next.rerender(page());
  expect(screen.queryByRole("button", { name: TERMS.connectWallet })).toBeNull();
  expect(screen.queryByText(SHELL.connectPrompt)).toBeNull();
});

it("keeps connection available if the browser cannot save guide dismissal", async () => {
  const original = Storage.prototype.setItem;
  const save = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (key === TOUR_STORAGE_KEY) throw new Error("Storage unavailable");
    original.call(this, key, value);
  });
  try {
    render(page());
    await userEvent.click(button(TOUR.lookAround));
    expect(screen.queryByText(TOUR.connectTitle)).toBeNull();
    expect(screen.getByText(TOUR.cannotSave)).toBeVisible();
    expect(connect()).toHaveFocus();
    await userEvent.keyboard(" ");
    expect(state.open).toHaveBeenCalledExactlyOnceWith(true);
    expect(loadPreferences().dismissed).toBe(false);
  } finally {
    save.mockRestore();
  }
});

it("can reopen the guide without opening a wallet or discarding saved progress", async () => {
  localStorage.setItem(TOUR_STORAGE_KEY, JSON.stringify({ dismissed: true, acknowledged: ["connect"] }));
  const view = render(page());
  expect(screen.queryByText(TOUR.connectTitle)).toBeNull();
  expect(connect()).not.toHaveFocus();
  const show = screen.getByRole("button", { name: TOUR.show, exact: true });
  show.focus();
  await userEvent.keyboard("{Enter}");
  expect(screen.getByRole("heading", { name: TOUR.connectTitle })).toBeVisible();
  expect(connect()).toHaveFocus();
  expect(screen.queryByText(SHELL.connectPrompt)).toBeNull();
  expect(state.open).not.toHaveBeenCalled();
  expect(loadPreferences()).toEqual({ dismissed: false, acknowledged: ["connect"] });
  view.unmount();
  render(page());
  expect(screen.getByRole("heading", { name: TOUR.connectTitle })).toBeVisible();
  expect(connect()).not.toHaveFocus();
});

it("keeps the reopened guide in this tab if storage rejects the change", async () => {
  localStorage.setItem(TOUR_STORAGE_KEY, JSON.stringify({ dismissed: true }));
  render(page());
  const save = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Storage unavailable"); });
  try {
    await userEvent.click(screen.getByRole("button", { name: TOUR.show, exact: true }));
    expect(connect()).toHaveFocus();
    expect(screen.getByText(TOUR.connectTitle)).toBeVisible();
    const notice = screen.getByText(TOUR.cannotSaveReopen);
    expect(notice).toHaveAttribute("role", "status");
    expect(notice).toBeVisible();
    expect(loadPreferences().dismissed).toBe(true);
    expect(state.open).not.toHaveBeenCalled();
  } finally {
    save.mockRestore();
  }
});

it("does not promise live prices in the wallet prompt when there are no markets", () => {
  localStorage.setItem(TOUR_STORAGE_KEY, JSON.stringify({ dismissed: true }));
  render(page());
  expect(screen.getByText(SHELL.connectPrompt)).not.toHaveTextContent(/prices.*live/i);
});

it("leaves the guide and prompt out of the connected page even before setup", () => {
  state.account = "connected";
  render(page());
  expect(screen.queryByText(TOUR.connectTitle)).toBeNull();
  expect(screen.queryByText(SHELL.connectPrompt)).toBeNull();
  expect(screen.queryByRole("button", { name: TERMS.connectWallet })).toBeNull();
  expect(state.open).not.toHaveBeenCalled();
});

it.each([undefined, { tx: {} }, { tx: { utility: { batchAll: vi.fn() } } }])(
  "does not infer how many confirmations a first visitor needs from the runtime alone (%#)",
  api => {
    state.api = api;
    render(page());
    const guidance = screen.getByText(TOUR.connectTitle).nextElementSibling!;
    expect(guidance).not.toHaveTextContent(/once|twice/i);
    expect(guidance).toHaveTextContent(/check.*wallet/i);
    expect(state.open).not.toHaveBeenCalled();
  },
);

it("keeps the step ahead of Close and lets the Markets title reflow when text grows", async () => {
  render(page());
  const step = screen.getByText(TOUR.step(1, 3));
  const close = button(TOUR.close);
  const heading = screen.getByRole("heading", { name: TERMS.markets });
  expect.soft(heading.closest(".flex-1")).toHaveClass("[overflow-wrap:anywhere]");
  expect.soft(step.parentElement).toHaveClass("text-xs");
  expect(step.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  close.focus();
  await userEvent.tab();
  expect(connect()).toHaveFocus();
  await userEvent.tab({ shift: true });
  expect(close).toHaveFocus();
  expect(state.open).not.toHaveBeenCalled();
});

it("balances the Markets heading and the guide count without changing their names or order", async () => {
  render(page());
  const heading = screen.getByRole("heading", { name: TERMS.markets, level: 1 });
  const checkStep = () => {
    const progress = screen.getByText(TOUR.step(1, 3));
    expect.soft(progress).toHaveClass("[text-wrap:balance]");
    expect(progress.compareDocumentPosition(button(TOUR.close)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(progress.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  };
  checkStep();
  await userEvent.click(button(TOUR.close));
  expect.soft(heading.closest(".flex-1")).toHaveClass("[&_h1]:[text-wrap:balance]");
  expect(heading).toHaveAccessibleName(TERMS.markets);
  expect(connect()).toHaveFocus();
  await userEvent.click(button(TOUR.show));
  checkStep();
  expect(state.open).not.toHaveBeenCalled();
});

it("keeps the balanced wallet instruction between its heading and the actions after reopening", async () => {
  render(page());
  const fullInstruction = (_: string, el: Element | null) =>
    el?.tagName === "P" && el.textContent === TOUR.beforeSetup;
  const checkInstruction = () => {
    const title = screen.getByRole("heading", { name: TOUR.connectTitle });
    const instruction = screen.getByText(fullInstruction);
    expect(instruction).toBeVisible();
    expect(instruction.textContent).toBe(TOUR.beforeSetup);
    expect.soft(instruction).toHaveClass("max-w-prose", "[text-wrap:balance]");
    expect(title.compareDocumentPosition(instruction) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(instruction.compareDocumentPosition(connect()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  };
  checkInstruction();
  await userEvent.click(button(TOUR.lookAround));
  expect(screen.queryByText(fullInstruction)).toBeNull();
  await userEvent.click(button(TOUR.show));
  checkInstruction();
  expect(connect()).toHaveFocus();
  expect(state.open).not.toHaveBeenCalled();
});
