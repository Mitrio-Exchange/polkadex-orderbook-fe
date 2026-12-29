import { beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { TERMS } from "@/copy/terms";
import { SHELL } from "@/copy/shell";
import { TOUR } from "@/copy/tour";
import { TOUR_STORAGE_KEY, loadPreferences } from "@/lib/onboarding/tourStorage";
import { Markets } from "./Markets";

const state = vi.hoisted(() => ({ account: "", open: vi.fn() }));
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
vi.mock("@orderbook/core/providers/public/nativeApi", () => ({ useNativeApi: () => ({ api: null }) }));

const page = () => <MemoryRouter><Markets /></MemoryRouter>;
const button = (name: string) => screen.getByRole("button", { name, exact: true });
const connect = () => button(TERMS.connectWallet);

beforeEach(() => {
  state.open.mockClear();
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
