import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { ORDER_RECOVERY as T } from "@/copy/orderRecovery";
import { ORDER_JOURNAL_EVENT } from "@/venue/orderJournal";
import { OrderRecovery } from "@/components/trading/OrderRecovery";
import type { OrderAttempt } from "@/venue/orderJournal";

const { state } = vi.hoisted(() => ({ state: {
  main: "wallet-a", records: new Map<string, unknown>(), check: vi.fn(), place: vi.fn(),
  unreadable: false,
} }));
vi.mock("./venueQueries", () => ({ useTrader: () => ({ mainAddress: state.main, tradeAddress: "device", pair: () => undefined }) }));
vi.mock("../utils/orderbookService/venue/service", () => ({ venueService: () => ({ account: (trader: { mainAddress: string }) => ({
  orderAttempt: () => { if (state.unreadable) throw new Error("unreadable"); return state.records.get(trader.mainAddress) ?? null; },
  checkOrderAttempt: (id: string) => state.check(trader.mainAddress, id),
  acknowledgeOrderAttempt: async () => { state.records.set(trader.mainAddress, null); },
  place: state.place,
}) }) }));
vi.mock("@/lib/account/useSigningGate", () => ({ useSigningGate: () => ({ run: (fn: () => Promise<void>) => fn(), unlockFor: null, blocked: null }) }));
vi.mock("@/components/account/UnlockModal", () => ({ UnlockModal: () => null }));

const pending = { state: "pending", acknowledged: false, body: { client_id: `0x${"11".repeat(16)}`, market: "native_local:7", side: "buy" } } as OrderAttempt;
beforeEach(() => {
  vi.clearAllMocks();
  state.main = "wallet-a";
  state.unreadable = false;
  state.records.clear();
  state.check.mockImplementation(async (main) => state.records.get(main));
});
const open = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const ui = () => <QueryClientProvider client={client}><MemoryRouter><OrderRecovery /></MemoryRouter></QueryClientProvider>;
  const view = render(ui());
  return { ...view, redraw: () => view.rerender(ui()) };
};

describe("recovery panel with its real query and mutation hooks", () => {
  it("restores the saved pending request on a fresh mount and does not submit it", async () => {
    state.records.set(state.main, pending);
    const first = open();
    expect(await screen.findByText(T.pending)).toBeInTheDocument();
    first.unmount();
    open();
    expect(await screen.findByText(T.pending)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    await waitFor(() => expect(state.check).toHaveBeenCalledWith("wallet-a", pending.body.client_id));
    expect(state.place).not.toHaveBeenCalled();
    expect(screen.getByText(T.missing)).toBeInTheDocument();
  });
  it.each(["storage", ORDER_JOURNAL_EVENT])("refreshes after a %s change", async (event) => {
    const view = open();
    await act(async () => undefined);
    expect(view.container).toBeEmptyDOMElement();
    state.records.set(state.main, pending);
    act(() => { window.dispatchEvent(new Event(event)); });
    expect(await screen.findByText(T.pending)).toBeInTheDocument();
    expect(state.check).not.toHaveBeenCalled();
  });
  it("shows a failed history read without clearing the saved request", async () => {
    state.records.set(state.main, pending);
    state.check.mockRejectedValueOnce(new Error("offline"));
    open();
    await userEvent.click(await screen.findByRole("button", { name: T.check }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.checkFailed);
    expect(state.records.get(state.main)).toBe(pending);
    expect(state.place).not.toHaveBeenCalled();
  });
  it.each(["replacement", "match"])("drops the last check failure on %s", async mode => {
    state.records.set(state.main, pending);
    state.check.mockRejectedValueOnce(new Error("offline"));
    open();
    await userEvent.click(await screen.findByRole("button", { name: T.check }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.checkFailed);
    const client_id = "0x" + "22".repeat(16);
    state.records.set(state.main, mode === "replacement" ? { ...pending, body: { ...pending.body, client_id } }
      : { ...pending, state: "matched", match: { outcome: "closed" } });
    act(() => { window.dispatchEvent(new Event(ORDER_JOURNAL_EVENT)); });
    await screen.findByText(mode === "replacement" ? client_id : T.found);
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("does not show a late result under a different wallet", async () => {
    state.records.set(state.main, pending);
    let finish!: (value: unknown) => void;
    state.check.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const view = open();
    await userEvent.click(await screen.findByRole("button", { name: T.check }));
    state.main = "wallet-b";
    view.redraw();
    await act(async () => { finish({ ...pending, state: "matched" }); });
    await waitFor(() => expect(view.container).toBeEmptyDOMElement());
    expect(state.check).toHaveBeenCalledWith("wallet-a", pending.body.client_id);
  });
  it("keeps a storage read failure visible until a successful reread", async () => {
    state.unreadable = true;
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent(T.readFailed);
    state.unreadable = false;
    state.records.set(state.main, pending);
    await userEvent.click(screen.getByRole("button", { name: T.refresh }));
    expect(await screen.findByText(T.pending)).toBeInTheDocument();
  });
});
