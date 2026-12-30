import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { OrderRecovery } from "./OrderRecovery";
import { ORDER_RECOVERY as T } from "@/copy/orderRecovery";

const { state } = vi.hoisted(() => ({ state: {
  blocked: null as string | null, attempt: null as unknown, loading: false, failed: false, checking: false, checkFailed: false,
  check: vi.fn(async () => undefined), acknowledge: vi.fn(async () => undefined), refresh: vi.fn(),
} }));
vi.mock("@orderbook/core/hooks/useOrderRecovery", () => ({ useOrderRecovery: () => state }));
vi.mock("@/lib/account/useSigningGate", () => ({ useSigningGate: () => ({ run: (fn: () => Promise<void>) => fn(), unlockFor: null, blocked: state.blocked }) }));
vi.mock("@/components/account/UnlockModal", () => ({ UnlockModal: () => null }));
const pending = { state: "pending", acknowledged: false, body: { client_id: `0x${"11".repeat(16)}`, market: "native_local:7", side: "buy" } };
const open = () => render(<MemoryRouter><OrderRecovery /></MemoryRouter>);
beforeEach(() => { vi.clearAllMocks(); Object.assign(state, { blocked: null, attempt: null, loading: false, failed: false, checking: false, checkFailed: false }); });

describe("an unresolved trade after reopening the app", () => {
  it("describes the unresolved trade and limits of the check before keyboard activation", async () => {
    state.attempt = pending;
    const user = userEvent.setup();
    open();
    const check = screen.getByRole("button", { name: T.check });
    expect(check).toHaveAccessibleDescription([T.pending, T.blocked, T.missing, T.keepSite].join(" "));
    screen.getByText(T.details).focus();
    await user.tab();
    expect(check).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(state.check).toHaveBeenCalledTimes(1);
    expect(state.check).toHaveBeenCalledWith(pending.body.client_id);
    expect(state.acknowledge).not.toHaveBeenCalled();
  });

  it("includes the latest read failure in the check description", () => {
    state.attempt = pending;
    state.checkFailed = true;
    open();
    expect(screen.getByRole("button", { name: T.check })).toHaveAccessibleDescription(
      [T.pending, T.blocked, T.missing, T.keepSite, T.checkFailed].join(" "));
  });

  it("explains the limits of a missing trade in everyday words before a check", () => {
    state.attempt = pending;
    open();
    const check = screen.getByRole("button", { name: T.check });
    expect(check).toHaveAccessibleDescription(/recent trades only/i);
    expect(check).toHaveAccessibleDescription(/never sends the trade again/i);
    expect(check).toHaveAccessibleDescription(/does not prove the trade failed/i);
    expect(check).not.toHaveAccessibleDescription(/node|chain/i);
  });

  it("distinguishes the trading service's report from independent proof", () => {
    state.attempt = { ...pending, state: "matched", match: { outcome: "filled" } };
    open();
    const done = screen.getByRole("button", { name: T.done });
    expect(done).toHaveAccessibleDescription(/we found.*match.*trading service/i);
    expect(done).toHaveAccessibleDescription(/not proof from the network/i);
    expect(done).not.toHaveAccessibleDescription(/node|chain/i);
  });

  it("describes the matched outcome and its source before dismissal", () => {
    state.attempt = { ...pending, state: "matched", match: { order_id: 31, outcome: "closed", filled_lots: "1" } };
    open();
    expect(screen.getByRole("button", { name: T.done })).toHaveAccessibleDescription(
      [T.found, T.reports.closed, T.source].join(" "));
  });

  it("explains why saved details must be read again on the refresh control", () => {
    state.failed = true;
    open();
    expect(screen.getByRole("button", { name: T.refresh })).toHaveAccessibleDescription(T.readFailed);
  });

  it.each(["pending", "matched"])("returns focus to the %s action after a successful reread", async kind => {
    state.failed = true;
    const view = open();
    const refresh = screen.getByRole("button", { name: T.refresh });
    refresh.focus();
    await userEvent.keyboard("{Enter}");
    expect(state.refresh).toHaveBeenCalledTimes(1);
    state.failed = false;
    state.attempt = kind === "pending" ? pending : { ...pending, state: kind, match: { outcome: "closed" } };
    view.rerender(<MemoryRouter><OrderRecovery /></MemoryRouter>);
    expect(screen.getByRole("button", { name: kind === "pending" ? T.check : T.done })).toHaveFocus();
    expect(state.check).not.toHaveBeenCalled();
    expect(state.acknowledge).not.toHaveBeenCalled();
  });

  it("keeps the recovery path reachable when the saved trade becomes unreadable", () => {
    state.attempt = pending;
    const view = open();
    screen.getByRole("button", { name: T.check }).focus();
    state.failed = true;
    view.rerender(<MemoryRouter><OrderRecovery /></MemoryRouter>);
    expect(screen.getByRole("button", { name: T.refresh })).toHaveFocus();
  });

  it.each(["details", "history"])("redirects focus from disappearing %s to retry on a read error", control => {
    state.attempt = pending;
    const view = open();
    const target = control === "details" ? screen.getByText(T.details) : screen.getByRole("link", { name: T.history });
    target.focus();
    expect(target).toHaveFocus();
    state.failed = true;
    view.rerender(<MemoryRouter><OrderRecovery /></MemoryRouter>);
    expect(screen.getByRole("button", { name: T.refresh })).toHaveFocus();
  });

  it("leaves focus alone after the user blurs a recovery link before a background error", () => {
    state.attempt = pending;
    const view = open();
    const link = screen.getByRole("link", { name: T.history });
    link.focus();
    link.blur();
    state.failed = true;
    view.rerender(<MemoryRouter><OrderRecovery /></MemoryRouter>);
    expect(document.body).toHaveFocus();
  });

  it("discards focus from a removed trade before a later unrelated read error", () => {
    state.attempt = pending;
    const view = open();
    screen.getByText(T.details).focus();
    state.attempt = null;
    view.rerender(<MemoryRouter><OrderRecovery /></MemoryRouter>);
    expect(view.container).toBeEmptyDOMElement();
    state.failed = true;
    view.rerender(<MemoryRouter><OrderRecovery /></MemoryRouter>);
    expect(document.body).toHaveFocus();
  });

  it("does not focus retry after the user leaves the saved trade", () => {
    state.attempt = pending;
    const page = () => <MemoryRouter><OrderRecovery /><button>Next task</button></MemoryRouter>;
    const view = render(page());
    screen.getByText(T.details).focus();
    const next = screen.getByRole("button", { name: "Next task" });
    next.focus();
    state.failed = true;
    view.rerender(page());
    expect(next).toHaveFocus();
  });

  it("leaves focus outside recovery when the user moves on before the reread completes", async () => {
    state.failed = true;
    const page = () => <MemoryRouter><OrderRecovery /><button>Next task</button></MemoryRouter>;
    const view = render(page());
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: T.refresh }));
    await user.tab();
    const next = screen.getByRole("button", { name: "Next task" });
    expect(next).toHaveFocus();
    state.failed = false;
    state.attempt = pending;
    view.rerender(page());
    expect(next).toHaveFocus();
  });

  it("keeps keyboard focus while checking and prevents a second activation", async () => {
    state.attempt = pending;
    state.checking = true;
    open();
    const user = userEvent.setup();
    screen.getByText(T.details).focus();
    await user.tab();
    const checking = screen.getByRole("button", { name: T.checking });
    expect(checking).toHaveFocus();
    expect(checking).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{Enter} ");
    await user.click(checking);
    expect(state.check).not.toHaveBeenCalled();
  });

  it("describes a blocked device only while a check requires it", () => {
    state.blocked = "Device unavailable";
    state.attempt = pending;
    const view = open();
    expect(screen.getByRole("button", { name: T.check })).toHaveAccessibleDescription(/Device unavailable/);
    state.attempt = { ...pending, state: "matched", match: { outcome: "closed" } };
    view.rerender(<MemoryRouter><OrderRecovery /></MemoryRouter>);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the saved reference and checks status without a retry or dismiss action", async () => {
    state.attempt = pending;
    open();
    expect(screen.getByText(T.pending)).toBeInTheDocument();
    expect(screen.getByText(pending.body.client_id)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: T.done })).not.toBeInTheDocument();
    expect(state.check).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(state.check).toHaveBeenCalledWith(pending.body.client_id);
    expect(screen.getByRole("link", { name: T.history })).toHaveAttribute("href", "/wallet/activity?tab=orders&check=trade");
  });
  it("keeps failed reads distinct from a resolved trade", () => {
    state.attempt = pending;
    state.checkFailed = true;
    open();
    expect(screen.getByRole("alert")).toHaveTextContent(T.checkFailed);
    expect(screen.getByText(T.pending)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: T.done })).not.toBeInTheDocument();
  });
  it("lets the user dismiss a matching node report without claiming a verified receipt", async () => {
    state.attempt = { ...pending, state: "matched", match: { order_id: 31, outcome: "closed", filled_lots: "1" } };
    open();
    expect(screen.getByText(T.found)).toBeInTheDocument();
    expect(screen.getByText(T.source)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: T.done }));
    expect(state.acknowledge).toHaveBeenCalledWith(pending.body.client_id);
  });
  it("gives a next check for a matching refused request without guessing the cause or resending", async () => {
    state.attempt = { ...pending, state: "matched", match: { order_id: 31, outcome: "rejected", filled_lots: "0" } };
    open();
    expect(screen.getByText(T.source)).toBeVisible();
    expect(screen.getByText(T.reports.rejected)).toHaveTextContent(/check.*amount.*balance/i);
    expect(screen.queryByRole("button", { name: T.check })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: T.done }));
    expect(state.acknowledge).toHaveBeenCalledWith(pending.body.client_id);
    expect(state.check).not.toHaveBeenCalled();
  });

  it("shows an unreadable journal as a blocker, not an empty state", () => {
    state.failed = true;
    open();
    expect(screen.getByRole("alert")).toHaveTextContent(T.readFailed);
    expect(screen.queryByRole("button", { name: T.done })).not.toBeInTheDocument();
  });
  it.each(["done", "refresh"])("returns keyboard focus to the page after %s clears the last saved trade", async action => {
    const onEmpty = vi.fn(() => screen.getByRole("button", { name: "Page action" }).focus());
    const page = () => <MemoryRouter><OrderRecovery onEmpty={onEmpty} /><button>Page action</button></MemoryRouter>;
    state.failed = action === "refresh";
    state.attempt = state.failed ? null : { ...pending, state: "matched", match: { outcome: "closed" } };
    const view = render(page());
    const control = screen.getByRole("button", { name: state.failed ? T.refresh : T.done });
    control.focus();
    await userEvent.keyboard("{Enter}");
    expect(state.failed ? state.refresh : state.acknowledge).toHaveBeenCalledTimes(1);
    expect(onEmpty).not.toHaveBeenCalled();
    state.failed = false;
    state.attempt = null;
    view.rerender(page());
    expect(screen.getByRole("button", { name: "Page action" })).toHaveFocus();
    view.rerender(page());
    expect(onEmpty).toHaveBeenCalledTimes(1);
  });

  it("leaves keyboard focus alone when the user moves away before dismissal completes", async () => {
    const onEmpty = vi.fn();
    const page = () => <MemoryRouter><OrderRecovery onEmpty={onEmpty} /><button>Next task</button></MemoryRouter>;
    state.attempt = { ...pending, state: "matched", match: { outcome: "closed" } };
    const view = render(page());
    await userEvent.click(screen.getByRole("button", { name: T.done }));
    const next = screen.getByRole("button", { name: "Next task" });
    next.focus();
    state.attempt = null;
    view.rerender(page());
    expect(next).toHaveFocus();
    expect(onEmpty).not.toHaveBeenCalled();
  });

  it("shows nothing when there is no unresolved or unread result", () => {
    const view = open();
    expect(view.container).toBeEmptyDOMElement();
  });
});

it("underlines the saved trade history route without relying on pink", () => {
  state.attempt = pending;
  open();
  const history = screen.getByRole("link", { name: T.history });
  expect(history).toHaveClass("text-text", "underline", "min-h-[44px]");
  expect(state.check).not.toHaveBeenCalled();
});
