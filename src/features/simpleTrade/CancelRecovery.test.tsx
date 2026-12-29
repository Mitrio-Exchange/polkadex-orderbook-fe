import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CancelRecovery } from "./CancelRecovery";
import { CANCEL_RECOVERY as T } from "@/copy/cancelRecovery";
import { STOP_TRADE as C } from "@/copy/stopTrade";
import { CANCEL_JOURNAL_EVENT, type CancelAttempt } from "@/venue/cancelJournal";

const mock = vi.hoisted(() => ({ read: vi.fn(), check: vi.fn(), acknowledge: vi.fn(), settle: vi.fn(), gate: vi.fn(),
  trader: { mainAddress: "wallet-a", tradeAddress: "key-a", pair: () => undefined },
  held: null as null | (() => Promise<void>), defer: false, issue: null as null | "missingKey",
}));
const config = vi.hoisted(() => ({ genesisHash: "chain", venueId: 0, gatewayUrl: "https://node-a.test" }));
vi.mock("@/config/venue", () => ({ venueConfig: { ok: true, config } }));
vi.mock("@orderbook/core/hooks/venueQueries", () => ({ useTrader: () => mock.trader }));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({ venueService: () => ({ account: (owner: unknown) => ({
  cancelAttempts: () => mock.read(owner), checkCancelAttempt: (...args: unknown[]) => mock.check(owner, ...args),
  acknowledgeCancelAttempt: (...args: unknown[]) => mock.acknowledge(owner, ...args),
  settleCancelAttempt: (...args: unknown[]) => mock.settle(owner, ...args),
}) }) }));
vi.mock("@/lib/account/useSigningGate", () => ({ useSigningGate: () => ({ issue: mock.issue, unlockFor: null,
  run: async (fn: () => Promise<void>) => { mock.gate(); if (mock.defer) mock.held = fn; else await fn(); }, onDismiss: vi.fn(),
}) }));
vi.mock("@/components/account/UnlockModal", () => ({
  UnlockModal: ({ onClose }: { onClose: () => void }) =>
    mock.defer ? <button onClick={onClose}>Dismiss prompt</button> : null,
}));
let client: QueryClient;
const a: CancelAttempt = { id: "attempt-a", orderId: 13, createdAt: 1000, state: "pending", reply: null, acknowledged: false };
const tree = (disabled = false, onEmpty?: () => void) => <QueryClientProvider client={client}><MemoryRouter><CancelRecovery disabled={disabled} onEmpty={onEmpty} /></MemoryRouter></QueryClientProvider>;
beforeEach(() => {
  client = new QueryClient(); mock.read.mockReset().mockReturnValue([a]); mock.check.mockReset(); mock.acknowledge.mockReset(); mock.settle.mockReset(); mock.gate.mockReset();
  mock.trader = { mainAddress: "wallet-a", tradeAddress: "key-a", pair: () => undefined };
  mock.held = null; mock.defer = false; mock.issue = null; config.gatewayUrl = "https://node-a.test";
});
afterEach(() => { client.clear(); });

it.each([0, 1, 2])("moves focus to the next saved stop or the previous one after closing row %i", async index => {
  const rows = [13, 14, 15].map(orderId => ({ ...a, orderId, id: String(orderId),
    state: orderId === 13 + index ? "stopped" : "pending" }));
  mock.read.mockReturnValue(rows);
  mock.acknowledge.mockImplementationOnce(async () => {
    mock.read.mockReturnValue(rows.filter((_, i) => i !== index));
  });
  render(tree());
  const close = await screen.findByRole("button", { name: T.done });
  close.focus();
  fireEvent.click(close);
  await waitFor(() => expect(close).not.toBeInTheDocument());
  const target = screen.getAllByRole("button", { name: T.check })[Math.min(index, 1)];
  await waitFor(() => expect(target).toHaveFocus());
  expect(mock.acknowledge).toHaveBeenCalledWith(mock.trader, rows[index].id);
  expect(mock.check).not.toHaveBeenCalled();
});

it("moves focus from a successful saved stop retry to the first available action", async () => {
  mock.read.mockImplementation(() => { throw Error("denied"); });
  render(tree());
  const retry = await screen.findByRole("button", { name: T.refresh });
  retry.focus();
  mock.read.mockReturnValue([a]);
  fireEvent.click(retry);
  const check = await screen.findByRole("button", { name: T.check });
  expect(check).toHaveFocus();
  expect(mock.check).not.toHaveBeenCalled();
});

it("skips a blocked check after closing a saved result", async () => {
  mock.issue = "missingKey";
  const keep = [{ ...a, id: "pending" }, { ...a, id: "last", orderId: 17, state: "stopped" }];
  mock.read.mockReturnValue([{ ...a, state: "stopped" }, ...keep]);
  mock.acknowledge.mockImplementationOnce(async () => { mock.read.mockReturnValue(keep); });
  render(tree());
  const [close, last] = await screen.findAllByRole("button", { name: T.done });
  close.focus();
  fireEvent.click(close);
  await waitFor(() => expect(close).not.toBeInTheDocument());
  expect(last).toHaveFocus();
  expect(mock.check).not.toHaveBeenCalled();
});

it("does not take focus back from another control during a close", async () => {
  mock.read.mockReturnValue([{ ...a, state: "stopped" }, { ...a, id: "pending" }]);
  let finish!: () => void;
  mock.acknowledge.mockImplementationOnce(() => new Promise<void>(resolve => {
    finish = () => { mock.read.mockReturnValue([{ ...a, id: "pending" }]); resolve(); };
  }));
  render(<><button>Other</button>{tree()}</>);
  const close = await screen.findByRole("button", { name: T.done });
  close.focus();
  fireEvent.click(close);
  const other = screen.getByRole("button", { name: "Other" });
  other.focus();
  await act(async () => finish());
  await waitFor(() => expect(close).not.toBeInTheDocument());
  expect(other).toHaveFocus();
});

it("offers device recovery when every remaining check is blocked", async () => {
  mock.issue = "missingKey";
  const pending = { ...a, id: "pending" };
  mock.read.mockReturnValue([{ ...a, state: "stopped" }, pending]);
  mock.acknowledge.mockImplementationOnce(async () => { mock.read.mockReturnValue([pending]); });
  render(tree());
  const close = await screen.findByRole("button", { name: T.done });
  close.focus();
  fireEvent.click(close);
  await waitFor(() => expect(close).not.toBeInTheDocument());
  expect.soft(screen.getByRole("link")).toHaveClass("text-text", "underline");
  expect(screen.getByRole("link")).toHaveFocus();
});

it("focuses the retry when local history cannot be reread after closing", async () => {
  mock.read.mockReturnValue([{ ...a, state: "stopped" }]);
  mock.acknowledge.mockImplementationOnce(async () => {
    mock.read.mockImplementation(() => { throw Error("denied"); });
  });
  render(tree());
  const close = await screen.findByRole("button", { name: T.done });
  close.focus();
  fireEvent.click(close);
  expect(await screen.findByRole("button", { name: T.refresh })).toHaveFocus();
});

it("does not move focus into another wallet when its saved requests replace a closing row", async () => {
  mock.read.mockReturnValue([{ ...a, state: "stopped" }]);
  mock.acknowledge.mockReturnValueOnce(new Promise(() => {}));
  const empty = vi.fn();
  const view = render(tree(false, empty));
  const close = await screen.findByRole("button", { name: T.done });
  close.focus();
  fireEvent.click(close);
  mock.trader = { ...mock.trader, mainAddress: "wallet-b" };
  mock.read.mockReturnValue([a]);
  view.rerender(tree(false, empty));
  expect(await screen.findByRole("button", { name: T.check })).not.toHaveFocus();
  expect(empty).not.toHaveBeenCalled();
});

it("restores the action after a failed close even when disabling it caused blur", async () => {
  mock.read.mockReturnValue([{ ...a, state: "stopped" }]);
  let reject!: () => void;
  mock.acknowledge.mockImplementationOnce(() => new Promise<void>((_, fail) => {
    reject = () => fail(Error("failed"));
  }));
  render(tree());
  const close = await screen.findByRole("button", { name: T.done });
  close.focus();
  fireEvent.click(close);
  expect(close).toBeDisabled();
  // jsdom skips blur on disabled controls. Simulate Chrome moving focus to the body.
  close.removeAttribute("disabled");
  close.blur();
  close.disabled = true;
  expect(document.body).toHaveFocus();
  await act(async () => reject());
  await screen.findByRole("alert");
  expect(close).toHaveFocus();
});

it("restores focus on retry even after a failed check", async () => {
  mock.check.mockRejectedValueOnce(Error("offline"));
  render(tree());
  fireEvent.click(await screen.findByRole("button", { name: T.check }));
  await screen.findByRole("alert");
  mock.read.mockImplementation(() => { throw Error("denied"); });
  act(() => { window.dispatchEvent(new Event("storage")); });
  const retry = await screen.findByRole("button", { name: T.refresh });
  retry.focus();
  mock.read.mockReturnValue([a]);
  fireEvent.click(retry);
  expect(await screen.findByRole("button", { name: T.check })).toHaveFocus();
});

it("keeps stop observations separate from proof that a stop worked", () => {
  expect(T.reports.waiting).toMatch(/do not know if the stop worked/i);
  expect(T.reports.filled).toMatch(/all coins traded.*does not prove the stop request worked/i);
  expect(T.reports.closed).toMatch(/trade closed.*does not say why/i);
  expect(T.storageAfterSend).toMatch(/may have reached the trading service/i);
  expect(T.storageAfterSend).toMatch(/check.*before/i);
});

it("describes each pending action with its own trade, uncertainty and read-only scope", async () => {
  mock.read.mockReturnValue([a, { ...a, id: "attempt-b", orderId: 14 }]);
  mock.check.mockRejectedValueOnce(Error("offline"));
  render(tree());
  const [first, second] = await screen.findAllByRole("button", { name: T.check });
  expect(first).toHaveAccessibleDescription(/Trade 13.*still do not know.*never sends the stop again/i);
  expect(second).toHaveAccessibleDescription(/Trade 14.*still do not know.*never sends the stop again/i);
  fireEvent.click(second);
  await screen.findByRole("alert");
  expect(second).toHaveAccessibleDescription(/could not check this trade/i);
  expect(first).not.toHaveAccessibleDescription(/could not check this trade|Trade 14/i);
  mock.check.mockResolvedValue({ state: "waiting", seq: 32, checkedAt: Date.now() });
  fireEvent.click(second);
  await screen.findByText(T.reports.waiting);
  expect(second).toHaveAccessibleDescription(/still lists the trade as waiting.*last check/i);
  expect(second).toHaveAccessibleDescription(/missing rows do not prove a stop/i);
  expect(second).toHaveAccessibleDescription(/trading service.*not proof from the network/i);
  expect(first).not.toHaveAccessibleDescription(/still lists the trade as waiting/i);
  mock.read.mockReturnValue([{ ...a, id: "attempt-b", orderId: 14 }]);
  act(() => { window.dispatchEvent(new Event("storage")); });
  await waitFor(() => expect(first).not.toBeInTheDocument());
  expect(second).toHaveAccessibleDescription(/Trade 14.*still lists the trade as waiting/i);
  expect(second).not.toHaveAccessibleDescription(/could not check this trade/i);
});

it("describes the known result and any close error on the matching action", async () => {
  mock.read.mockReturnValue([{ ...a, state: "stopped" }]);
  mock.acknowledge.mockRejectedValueOnce(Error("offline"));
  render(tree());
  const close = await screen.findByRole("button", { name: T.done });
  expect(close).toHaveAccessibleDescription(/Trade 13.*rest of this trade has stopped/i);
  expect(close).not.toHaveAccessibleDescription(/still do not know/i);
  expect(close).toHaveAccessibleDescription(/trading service.*not proof from the network/i);
  fireEvent.click(close);
  await screen.findByRole("alert");
  expect(close).toHaveAccessibleDescription(/could not close this result/i);
});

it("links the local read warning to the refresh action", async () => {
  mock.read.mockImplementation(() => { throw Error("denied"); });
  render(tree());
  expect(await screen.findByRole("button", { name: T.refresh })).toHaveAccessibleDescription(/no new stop can be sent/i);
});

it("describes device recovery only for blocked pending checks", async () => {
  mock.issue = "missingKey";
  mock.read.mockReturnValue([a, { ...a, id: "attempt-b", orderId: 14, state: "stopped" }]);
  render(tree());
  const check = await screen.findByRole("button", { name: T.check });
  const close = screen.getByRole("button", { name: T.done });
  expect(check).toBeDisabled();
  expect(check).toHaveAccessibleDescription(/check this device/i);
  expect(close).toBeEnabled();
  expect(close).not.toHaveAccessibleDescription(/check this device|never sends the stop again/i);
  expect(screen.getByRole("link", { name: "Check this device" })).toHaveClass("min-h-[44px]");
});

it("shows the saved request after remount without sending any check automatically", async () => {
  const view = render(tree()); expect(await screen.findByText(T.pending)).toBeVisible();
  expect(screen.getByRole("button", { name: T.check })).toBeEnabled();
  expect(screen.getByText(T.keep)).toBeVisible(); expect(mock.check).not.toHaveBeenCalled();
  view.unmount(); render(tree()); expect(await screen.findByText(T.pending)).toBeVisible();
  expect(mock.check).not.toHaveBeenCalled();
});
it.each(["waiting", "closed", "filled", "unknown"] as const)("labels the node's %s observation while preserving the unknown request", async state => {
  mock.check.mockResolvedValue({ state, seq: 32, checkedAt: Date.now() }); render(tree());
  fireEvent.click(await screen.findByRole("button", { name: T.check }));
  expect(await screen.findByText(T.reports[state])).toBeVisible(); expect(screen.getByText(T.pending)).toBeVisible();
  expect(screen.queryByText(C.stopped)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: T.done })).not.toBeInTheDocument();
  expect(mock.check).toHaveBeenCalledTimes(1); expect(mock.acknowledge).not.toHaveBeenCalled();
});
it("shows exact saved receipts and closes known results without unlocking", async () => {
  mock.read.mockReturnValue([{ ...a, state: "stopped", reply: { seq: 32, logged: true, rejected: null, outcome: [{ closed: 13, reason: "Cancelled" }] } }]);
  mock.acknowledge.mockImplementation(async () => { mock.read.mockReturnValue([{ ...a, state: "stopped", acknowledged: true }]); });
  render(tree()); expect(await screen.findByText(C.stopped)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: T.done }));
  await waitFor(() => expect(screen.queryByText(C.stopped)).not.toBeInTheDocument());
  expect(mock.gate).not.toHaveBeenCalled(); expect(mock.check).not.toHaveBeenCalled();
});
it("explains how to retry closing a known result without checking or stopping the trade", async () => {
  mock.read.mockReturnValue([{ ...a, state: "stopped", reply: { seq: 32, logged: true, rejected: null,
    outcome: [{ closed: 13, reason: "Cancelled" }] } }]);
  mock.acknowledge.mockRejectedValueOnce(Error("private storage error")).mockImplementationOnce(async () => {
    mock.read.mockReturnValue([]);
  });
  render(tree());
  fireEvent.click(await screen.findByRole("button", { name: T.done }));
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent(/close saved result/i);
  expect(alert).not.toHaveTextContent(/check this trade|private storage error/i);
  expect(screen.getByText(C.stopped)).toBeVisible();
  expect(mock.acknowledge).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: T.done }));
  await waitFor(() => expect(screen.queryByText(C.stopped)).toBeNull());
  expect(mock.acknowledge).toHaveBeenCalledTimes(2);
  expect(mock.gate).not.toHaveBeenCalled();
  expect(mock.check).not.toHaveBeenCalled();
});

it("shows failed local reads and retries them without pretending there are no requests", async () => {
  mock.read.mockImplementation(() => { throw Error("denied"); }); render(tree());
  expect(await screen.findByText(/could not read saved stop requests/i)).toHaveTextContent(/read saved requests again/i);
  expect(mock.check).not.toHaveBeenCalled();
  mock.read.mockReturnValue([a]); fireEvent.click(screen.getByRole("button", { name: T.refresh }));
  expect(await screen.findByText(T.pending)).toBeVisible();
});
it("keeps a failed node check distinct from an empty or cancelled result", async () => {
  mock.check.mockRejectedValue(Error("offline")); render(tree()); fireEvent.click(await screen.findByRole("button", { name: T.check }));
  expect(await screen.findByText(T.checkFailed)).toHaveTextContent(/try.*check this trade|check this trade.*again/i);
  expect(screen.getByText(T.pending)).toBeVisible();
  expect(mock.check).toHaveBeenCalledTimes(1);
  mock.check.mockResolvedValue({ state: "waiting", seq: 32, checkedAt: Date.now() });
  fireEvent.click(screen.getByRole("button", { name: T.check }));
  expect(await screen.findByText(T.reports.waiting)).toBeVisible();
  expect(screen.getByText(T.pending)).toBeVisible();
  expect(mock.check).toHaveBeenCalledTimes(2);
  expect(mock.acknowledge).not.toHaveBeenCalled();
});
it.each(["wallet", "key", "node", "disabled", "unmount"])("does not resume a held read after %s changes", async changed => {
  mock.defer = true; const view = render(tree()); fireEvent.click(await screen.findByRole("button", { name: T.check }));
  const held = mock.held!;
  if (changed === "wallet") mock.trader = { ...mock.trader, mainAddress: "wallet-b" };
  if (changed === "key") mock.trader = { ...mock.trader, tradeAddress: "key-b" };
  if (changed === "node") config.gatewayUrl = "https://node-b.test";
  if (changed === "unmount") view.unmount(); else view.rerender(tree(changed === "disabled"));
  await act(async () => held()); expect(mock.check).not.toHaveBeenCalled();
});
it.each(["receipt", "removed", "unreadable", "replacement"])(
  "discards the held check when another tab changes the saved stop (%s)", async change => {
    mock.defer = true;
    render(tree());
    const check = await screen.findByRole("button", { name: T.check });
    fireEvent.click(check);
    const held = mock.held!;
    if (change === "unreadable") mock.read.mockImplementation(() => { throw Error("offline"); });
    else if (change === "receipt") mock.read.mockReturnValue([{ ...a, state: "stopped" }]);
    else if (change === "replacement") mock.read.mockReturnValue([{ ...a, id: "new", orderId: 24 }]);
    else mock.read.mockReturnValue([]);
    act(() => { window.dispatchEvent(new Event("storage")); });
    if (change === "receipt") await screen.findByRole("button", { name: T.done });
    else await waitFor(() => expect(check).not.toBeInTheDocument());
    await act(async () => held());
    expect(mock.check).not.toHaveBeenCalled();
    expect(mock.acknowledge).not.toHaveBeenCalled();
  },
);

it.each(["order", "time", "acknowledged", "removed and restored"])(
  "does not revive a held read when a saved ID is reused after a change to %s", async change => {
    mock.defer = true;
    render(tree());
    fireEvent.click(await screen.findByRole("button", { name: T.check }));
    const held = mock.held!;
    const update = async (rows: CancelAttempt[]) => {
      mock.read.mockReturnValue(rows);
      act(() => { window.dispatchEvent(new Event("storage")); });
      await waitFor(() => expect(client.getQueriesData({})[0][1]).toEqual(rows));
    };
    if (change === "removed and restored") {
      await update([]);
      await waitFor(() => expect(screen.queryByText(T.pending)).toBeNull());
      await update([a]);
      await screen.findByText(T.pending);
    } else {
      await update([{ ...a, ...(change === "order" ? { orderId: 17 } :
        change === "time" ? { createdAt: 2000 } : { acknowledged: true }) }]);
    }
    await act(async () => held());
    expect(mock.check).not.toHaveBeenCalled();
  },
);

it("keeps the held check on its own request when another row moves ahead of it", async () => {
  mock.defer = true;
  render(tree());
  fireEvent.click(await screen.findByRole("button", { name: T.check }));
  const held = mock.held!;
  mock.read.mockReturnValue([{ ...a, id: "other", orderId: 24 }, { ...a }]);
  act(() => { window.dispatchEvent(new Event("storage")); });
  await screen.findByText("Trade 24");
  await act(async () => held());
  expect(mock.check).toHaveBeenCalledTimes(1);
  expect(mock.check).toHaveBeenCalledWith(mock.trader, a.id, expect.any(AbortSignal));
});

it("ignores a late unlock after dismissal", async () => {
  mock.defer = true;
  render(tree());
  fireEvent.click(await screen.findByRole("button", { name: T.check }));
  const held = mock.held!;
  fireEvent.click(screen.getByRole("button", { name: "Dismiss prompt" }));
  await act(async () => held());
  expect(mock.check).not.toHaveBeenCalled();
});

it.each(["success", "failure"])("keeps the active stop check focused and prevents duplicate checks through %s", async outcome => {
  let finish!: () => void;
  mock.check.mockReturnValue(new Promise((resolve, reject) => {
    finish = () => outcome === "failure" ? reject(Error("offline")) :
      resolve({ state: "waiting", seq: 32, checkedAt: Date.now() });
  }));
  mock.read.mockReturnValue([a, { ...a, id: "attempt-b", orderId: 14 }]);
  render(tree());
  const [first, second] = await screen.findAllByRole("button", { name: T.check });
  first.focus();
  fireEvent.click(first);
  await screen.findByText(T.checking);
  expect(first).toHaveFocus();
  expect(first).toBeEnabled();
  expect(first).toHaveAttribute("aria-disabled", "true");
  expect(first).toHaveAttribute("aria-busy", "true");
  expect(second).toBeDisabled();
  fireEvent.click(first);
  fireEvent.click(second);
  expect(mock.gate).toHaveBeenCalledTimes(1);
  expect(mock.check).toHaveBeenCalledTimes(1);
  await act(async () => finish());
  await screen.findByText(outcome === "failure" ? T.checkFailed : T.reports.waiting);
  expect(first).toHaveFocus();
  expect(first).not.toHaveAttribute("aria-disabled", "true");
  expect(first).not.toHaveAttribute("aria-busy", "true");
  expect(second).toBeEnabled();
  expect(mock.acknowledge).not.toHaveBeenCalled();
});

it.each(["removed", "unreadable", "receipt", "replacement", "order", "time"] as const)(
  "retires a busy read and keeps a reachable action on %s", async change => {
    let finish!: (value: unknown) => void;
    mock.check.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const onEmpty = vi.fn();
    render(tree(false, onEmpty));
    const first = await screen.findByRole("button", { name: T.check });
    first.focus();
    fireEvent.click(first);
    await screen.findByText(T.checking);
    const signal = mock.check.mock.calls[0][2] as AbortSignal;
    if (change === "unreadable") mock.read.mockImplementation(() => { throw Error("offline"); });
    else if (change === "removed") mock.read.mockReturnValue([]);
    else if (change === "receipt") mock.read.mockReturnValue([{ ...a, state: "stopped" }]);
    else mock.read.mockReturnValue([{ ...a, ...(
      change === "order" ? { orderId: 88 } : change === "time" ? { createdAt: 2000 } : { id: "new" }) }]);
    act(() => { window.dispatchEvent(new Event("storage")); });
    await waitFor(() => expect(signal.aborted).toBe(true));
    if (change === "removed") expect(onEmpty).toHaveBeenCalledTimes(1);
    else {
      const name = change === "unreadable" ? T.refresh : change === "receipt" ? T.done : T.check;
      const next = await screen.findByRole("button", { name });
      expect(next).toBeEnabled();
      expect(next).toHaveFocus();
    }
    await act(async () => finish({ state: "closed", seq: 32, checkedAt: 1000 }));
    expect(screen.queryByText(T.reports.closed)).toBeNull();
    expect(mock.acknowledge).not.toHaveBeenCalled();
    expect(mock.check).toHaveBeenCalledTimes(1);
  }
);

it("does not show a completed check against another trade with the same request ID", async () => {
  mock.check.mockResolvedValue({ state: "waiting", seq: 32, checkedAt: 1000 });
  render(tree());
  fireEvent.click(await screen.findByRole("button", { name: T.check }));
  await screen.findByText(T.reports.waiting);
  mock.read.mockReturnValue([{ ...a, orderId: 88 }]);
  act(() => { window.dispatchEvent(new Event("storage")); });
  await screen.findByText("Trade 88");
  expect(screen.queryByText(T.reports.waiting)).toBeNull();
  mock.read.mockReturnValue([a]);
  act(() => { window.dispatchEvent(new Event("storage")); });
  await screen.findByText("Trade 13");
  expect(screen.queryByText(T.reports.waiting)).toBeNull();
});

it("does not redirect focus after a user blurs the running check before removal", async () => {
  mock.check.mockReturnValue(new Promise(() => {}));
  const onEmpty = vi.fn();
  render(tree(false, onEmpty));
  const check = await screen.findByRole("button", { name: T.check });
  check.focus();
  fireEvent.click(check);
  await screen.findByText(T.checking);
  check.blur();
  mock.read.mockReturnValue([]);
  act(() => { window.dispatchEvent(new Event("storage")); });
  await waitFor(() => expect(check).not.toBeInTheDocument());
  expect(onEmpty).not.toHaveBeenCalled();
});

it("lets a replacement start its own check before the original settles", async () => {
  let finish!: (value: unknown) => void;
  mock.check.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ state: "waiting", seq: 34, checkedAt: 2000 });
  render(tree());
  fireEvent.click(await screen.findByRole("button", { name: T.check }));
  await screen.findByText(T.checking);
  mock.read.mockReturnValue([{ ...a, id: "new" }]);
  act(() => { window.dispatchEvent(new Event("storage")); });
  fireEvent.click(await screen.findByRole("button", { name: T.check }));
  expect(mock.check).toHaveBeenCalledTimes(2);
  await screen.findByText(T.reports.waiting);
  await act(async () => finish({ state: "closed", seq: 32, checkedAt: 1000 }));
  expect(screen.getByText(T.reports.waiting)).toBeVisible();
  expect(screen.queryByText(T.reports.closed)).toBeNull();
});

it("does not keep an old focus target once the check has become a receipt", async () => {
  mock.check.mockReturnValue(new Promise(() => {}));
  const onEmpty = vi.fn();
  render(tree(false, onEmpty));
  const check = await screen.findByRole("button", { name: T.check });
  check.focus();
  fireEvent.click(check);
  await screen.findByText(T.checking);
  mock.read.mockReturnValue([{ ...a, state: "stopped" }]);
  act(() => { window.dispatchEvent(new Event("storage")); });
  const close = await screen.findByRole("button", { name: T.done });
  close.blur();
  mock.read.mockReturnValue([]);
  act(() => { window.dispatchEvent(new Event("storage")); });
  await waitFor(() => expect(close).not.toBeInTheDocument());
  expect(onEmpty).not.toHaveBeenCalled();
});

it("aborts a running check on wallet change and ignores its late response", async () => {
  let finish!: (value: unknown) => void; mock.check.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const view = render(tree()); fireEvent.click(await screen.findByRole("button", { name: T.check }));
  expect(await screen.findByText(T.checking)).toBeVisible(); const signal = mock.check.mock.calls[0][2];
  mock.trader = { ...mock.trader, mainAddress: "wallet-b" }; mock.read.mockReturnValue([]); view.rerender(tree());
  expect(signal.aborted).toBe(true);
  await act(async () => finish({ state: "closed", seq: 32, checkedAt: Date.now() }));
  expect(screen.queryByText(T.reports.closed)).not.toBeInTheDocument();
});
it("refreshes saved results from this tab and other tabs", async () => {
  mock.read.mockReturnValue([]); render(tree()); await waitFor(() => expect(mock.read).toHaveBeenCalled());
  mock.read.mockReturnValue([a]); act(() => { window.dispatchEvent(new Event(CANCEL_JOURNAL_EVENT)); });
  expect(await screen.findByText(T.pending)).toBeVisible();
  mock.read.mockReturnValue([]); act(() => { window.dispatchEvent(new Event("storage")); });
  await waitFor(() => expect(screen.queryByText(T.pending)).not.toBeInTheDocument());
});
it("can retry after disabling aborts an active check", async () => {
  mock.check.mockReturnValue(new Promise(() => {})); const view = render(tree());
  fireEvent.click(await screen.findByRole("button", { name: T.check })); await screen.findByText(T.checking);
  view.rerender(tree(true)); view.rerender(tree());
  expect(screen.getByRole("button", { name: T.check })).toBeEnabled();
});
it("discards held reads even if the user changes nodes and returns", async () => {
  mock.defer = true; const view = render(tree()); fireEvent.click(await screen.findByRole("button", { name: T.check }));
  const held = mock.held!;
  config.gatewayUrl = "https://node-b.test"; view.rerender(tree());
  config.gatewayUrl = "https://node-a.test"; view.rerender(tree());
  await act(async () => held()); expect(mock.check).not.toHaveBeenCalled();
});

it.each(["before", "after"])("gives a saved receipt precedence when a check finishes %s a cross-tab update", async timing => {
  let finish!: (result: unknown) => void;
  mock.check.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  render(tree());
  fireEvent.click(await screen.findByRole("button", { name: T.check }));
  const completeCheck = () => act(async () => finish({ state: "waiting", seq: 30, checkedAt: 1000 }));
  if (timing === "before") {
    await completeCheck();
    expect(await screen.findByText(T.reports.waiting)).toBeVisible();
  }
  mock.read.mockReturnValue([{ ...a, state: "stopped", reply: { seq: 32, logged: true, rejected: null, outcome: [{ closed: 13, reason: "Cancelled" }] } }]);
  act(() => { window.dispatchEvent(new Event("storage")); });
  expect(await screen.findByText(C.stopped)).toBeVisible();
  if (timing === "after") await completeCheck();
  expect(screen.queryByText(T.reports.waiting)).toBeNull();
  expect(screen.queryByText(T.checked, { exact: false })).toBeNull();
  expect(mock.acknowledge).not.toHaveBeenCalled();
});

it("names the local close action while it is in progress", async () => {
  mock.read.mockReturnValue([{ ...a, state: "stopped" }]);
  mock.acknowledge.mockReturnValue(new Promise(() => {}));
  render(tree());
  fireEvent.click(await screen.findByRole("button", { name: T.done }));
  expect(screen.getByRole("button")).toHaveAccessibleName(/closing saved result/i);
  expect(screen.getByRole("button")).toBeDisabled();
  expect(mock.check).not.toHaveBeenCalled();
});

it.each(["before", "after"])("drops a failed check %s a receipt arrives from another tab", async timing => {
  let fail!: () => void;
  mock.check.mockReturnValue(new Promise((_, reject) => { fail = () => reject(Error("offline")); }));
  render(tree());
  fireEvent.click(await screen.findByRole("button", { name: T.check }));
  if (timing === "before") {
    await act(async () => fail());
    expect(await screen.findByRole("alert")).toBeVisible();
  }
  mock.read.mockReturnValue([{ ...a, state: "stopped" }]);
  act(() => { window.dispatchEvent(new Event("storage")); });
  expect(await screen.findByText(C.stopped)).toBeVisible();
  if (timing === "after") await act(async () => fail());
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("button", { name: T.done })).toBeEnabled();
  expect(mock.acknowledge).not.toHaveBeenCalled();
});

it("says that the trade was no longer waiting, with where to look, for a stop that came too late", async () => {
  mock.read.mockReturnValue([{ ...a, state: "refused", settled: "missing" }]);
  render(tree());
  expect(await screen.findByText(C.missing)).toBeVisible();
  expect(screen.getByText(C.missingHelp)).toBeVisible();
  expect(screen.queryByText(C.refused)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: T.done })).toHaveAccessibleDescription(/could not find a waiting trade.*may have traded, stopped, or ended/i);
});

it.each([
  ["a trade that still waits", { state: "waiting", ended: false }, T.allow, T.allowHelp, T.reports.waiting, T.allowed],
  ["a trade that filled", { state: "filled", ended: true }, T.close, T.closeHelp, T.reports.filled, T.closed],
  ["a trade that left the list", { state: "unknown", ended: true }, T.close, T.closeHelp, T.reports.gone, T.closed],
] as const)("lets the user settle a stop without a reply after a check finds %s", async (_name, found, action, help, report, after) => {
  mock.check.mockResolvedValue({ ...found, seq: 32, checkedAt: Date.now() });
  mock.settle.mockImplementation(async () => { mock.read.mockReturnValue([{ ...a, state: "refused", acknowledged: true }]); return { ...found, seq: 33, checkedAt: Date.now() }; });
  render(tree());
  fireEvent.click(await screen.findByRole("button", { name: T.check }));
  const settle = await screen.findByRole("button", { name: action });
  expect(screen.getByText(report)).toBeVisible();
  expect(screen.getByText(help)).toHaveAttribute("role", "status");
  expect(screen.getByRole("button", { name: T.check }).compareDocumentPosition(settle)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(settle).toHaveAccessibleDescription(new RegExp("Trade 13.*" + help.slice(0, 30)));
  expect(mock.settle).not.toHaveBeenCalled();
  fireEvent.click(settle);
  expect(await screen.findByText(after)).toHaveAttribute("role", "status");
  await waitFor(() => expect(screen.queryByText(T.pending)).not.toBeInTheDocument());
  expect(mock.settle).toHaveBeenCalledTimes(1);
  expect(mock.settle.mock.calls[0][1]).toBe(a.id);
});

it("says that a request cannot be settled here when the check cannot tell", async () => {
  mock.check.mockResolvedValue({ state: "unknown", ended: false, seq: 32, checkedAt: Date.now() });
  render(tree());
  fireEvent.click(await screen.findByRole("button", { name: T.check }));
  expect(await screen.findByText(T.cannotSettle)).toBeVisible();
  expect(screen.queryByRole("button", { name: T.allow })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: T.close })).not.toBeInTheDocument();
});

it("keeps the request and says so when settling fails or finds something else", async () => {
  mock.check.mockResolvedValue({ state: "waiting", ended: false, seq: 32, checkedAt: Date.now() });
  mock.settle.mockRejectedValueOnce(Error("private detail")).mockResolvedValueOnce({ state: "unknown", ended: false, seq: 34, checkedAt: Date.now() });
  render(tree());
  fireEvent.click(await screen.findByRole("button", { name: T.check }));
  fireEvent.click(await screen.findByRole("button", { name: T.allow }));
  expect(await screen.findByRole("alert")).toHaveTextContent(T.settleFailed);
  expect(screen.getByText(T.pending)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: T.check }));
  fireEvent.click(await screen.findByRole("button", { name: T.allow }));
  expect(await screen.findByText(T.cannotSettle)).toBeVisible();
  expect(screen.queryByRole("button", { name: T.allow })).not.toBeInTheDocument();
});

it("says what the second check found, not what the button promised", async () => {
  mock.check.mockResolvedValue({ state: "waiting", ended: false, seq: 32, checkedAt: Date.now() });
  mock.settle.mockImplementation(async () => { mock.read.mockReturnValue([]); return { state: "filled", ended: true, seq: 33, checkedAt: Date.now() }; });
  render(tree());
  fireEvent.click(await screen.findByRole("button", { name: T.check }));
  fireEvent.click(await screen.findByRole("button", { name: T.allow }));
  expect(await screen.findByText(T.closed)).toBeVisible();
  expect(screen.queryByText(T.allowed)).not.toBeInTheDocument();
});

it("does not carry the note of one wallet to another", async () => {
  mock.check.mockResolvedValue({ state: "waiting", ended: false, seq: 32, checkedAt: Date.now() });
  mock.settle.mockImplementation(async () => { mock.read.mockReturnValue([]); return { state: "waiting", ended: false, seq: 33, checkedAt: Date.now() }; });
  const view = render(tree());
  fireEvent.click(await screen.findByRole("button", { name: T.check }));
  fireEvent.click(await screen.findByRole("button", { name: T.allow }));
  expect(await screen.findByText(T.allowed)).toBeVisible();
  mock.trader = { mainAddress: "wallet-b", tradeAddress: "key-b", pair: () => undefined };
  view.rerender(tree());
  await waitFor(() => expect(screen.queryByText(T.allowed)).not.toBeInTheDocument());
});
