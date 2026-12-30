import { TRADE_VIEW } from "@/copy/tradeView";
import { refusal } from "@/venue/errors";
import { TERMINAL } from "@/copy/terminal";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { CancelAllOrdersButton } from "./CancelAllOrdersButton";

const bulk = vi.hoisted(() => vi.fn());
let pending = false;
const pair = { isLocked: true, unlock: vi.fn(() => { throw new Error("Password required"); }) };
vi.mock("@orderbook/core/hooks", () => ({ useCancelAllOrders: () => ({ mutateAsync: bulk, isPending: pending }) }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({ wallet: { getPair: () => pair } }) }));
vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress: "5Main", tradeAddress: "5Trade" } }),
}));

beforeEach(() => {
  bulk.mockReset().mockResolvedValue(1);
  pending = false;
  pair.isLocked = true;
});

function control(market = "PDEX-2", marketLabel = "PDEX/USDT") {
  return <CancelAllOrdersButton orders={[{ orderId: "61", status: "OPEN", market }]} market={market} marketLabel={marketLabel} />;
}
const action = { name: "Cancel all on PDEX/USDT" };
const review = () => userEvent.click(screen.getByRole("button", action));
const confirm = () => userEvent.click(within(screen.getByRole("dialog")).getByRole("button", action));

it("keeps the named action disabled while waiting for unlock", async () => {
  render(control());
  await review(); await confirm();
  expect(screen.getByRole("button", action)).toBeDisabled();
  expect(bulk).not.toHaveBeenCalled();
});

it("uses the shared pending label while cancellation is in flight", () => {
  pending = true;
  render(control());
  expect(screen.getByRole("button", { name: TERMINAL.cancelling })).toBeDisabled();
});

it("keeps market cancellation actions touch sized and returns focus without sending", async () => {
  render(control());
  const trigger = screen.getByRole("button", action);
  expect.soft(trigger).toHaveClass("min-h-[44px]");
  await review();
  const dialog = within(screen.getByRole("dialog"));
  const keep = dialog.getByRole("button", { name: TERMINAL.keep });
  expect.soft(keep).toHaveClass("min-h-[44px]");
  expect.soft(dialog.getByRole("button", action)).toHaveClass("min-h-[44px]");
  await userEvent.click(keep);
  expect(trigger).toHaveFocus();
  expect(bulk).not.toHaveBeenCalled();
});

it("names the reviewed market when unlocking", async () => {
  render(control());
  await review(); await confirm();
  expect(await screen.findByText(/password to cancel .*PDEX\/USDT/i)).toBeVisible();
  expect(bulk).not.toHaveBeenCalled();
});

it.each(["review", "unlock"])("drops the old %s when switching to a different market", async step => {
  const view = render(control());
  await review();
  if (step === "unlock") await confirm();
  expect(screen.getByRole("dialog")).toBeVisible();
  view.rerender(control("UNIT-2", "UNIT/USDT"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(bulk).not.toHaveBeenCalled();
});

it("does not revive confirmation when orders return", async () => {
  const view = render(control());
  await review();
  view.rerender(<CancelAllOrdersButton orders={null} market="PDEX-2" />);
  view.rerender(control());
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(bulk).not.toHaveBeenCalled();
});

it("sends only the market ID after explicit approval", async () => {
  pair.isLocked = false;
  render(control());
  await review();
  expect(bulk).not.toHaveBeenCalled();
  await confirm();
  expect(bulk).toHaveBeenCalledTimes(1);
  expect(bulk).toHaveBeenCalledWith({ market: "PDEX-2" });
});

it("shows a waiting order check instead of raw market cancellation diagnostics", async () => {
  pair.isLocked = false;
  bulk.mockRejectedValueOnce(new Error("DELETE /v1/orders: connection lost"));
  render(control());
  await review(); await confirm();
  expect(await screen.findByRole("alert")).toHaveTextContent(TERMINAL.unchecked);
  expect(screen.queryByText(/DELETE/)).toBeNull();
  expect(bulk).toHaveBeenCalledTimes(1);
});

it("keeps an unknown market count visible until another confirmed attempt", async () => {
  pair.isLocked = false;
  bulk.mockResolvedValueOnce(null).mockResolvedValueOnce(0);
  render(control());
  await review(); await confirm();
  expect(screen.getByRole("status")).toHaveTextContent(TERMINAL.unchecked);
  await review();
  expect(screen.getByRole("status")).toHaveTextContent(TERMINAL.unchecked);
  await confirm();
  expect(screen.getByRole("status")).toHaveTextContent(TERMINAL.cancelled(0));
  expect(bulk).toHaveBeenCalledTimes(2);
});

it("explains a rate limit without exposing diagnostics or resending", async () => {
  pair.isLocked = false;
  bulk.mockRejectedValueOnce(refusal(429, { reason: "rate_limited", error: "private" }, "DELETE /v1/orders"));
  render(control());
  await review(); await confirm();
  expect(screen.getByRole("alert")).toHaveTextContent(/wait.*check.*waiting orders/i);
  expect(screen.getByRole("alert")).not.toHaveTextContent(/private/i);
  expect(screen.getByRole("alert")).toHaveClass("text-xs");
  expect(bulk).toHaveBeenCalledOnce();
});

it("describes the single market, scope and loss of place on confirmation", async () => {
  render(control());
  await review();
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByRole("button", action)).toHaveAccessibleDescription(
    [TERMINAL.marketCount(1, "PDEX/USDT"), TERMINAL.marketScope, TRADE_VIEW.losePlace].join(" "),
  );
  expect(dialog.getByRole("button", { name: TERMINAL.keep })).not.toHaveAccessibleDescription(/lose their place/i);
  expect(bulk).not.toHaveBeenCalled();
});

it("associates the latest unknown count with its market trigger", async () => {
  pair.isLocked = false;
  bulk.mockResolvedValueOnce(null);
  render(control());
  await review(); await confirm();
  expect(screen.getByRole("button", action)).toHaveAccessibleDescription(TERMINAL.unchecked);
});

it("replaces a market refusal with a confirmed zero only on the matching trigger", async () => {
  pair.isLocked = false;
  bulk.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(0);
  render(<>{control()}{control("UNIT-2", "UNIT/USDT")}</>);
  const trigger = screen.getByRole("button", action);
  const other = screen.getByRole("button", { name: TERMINAL.marketCancel("UNIT/USDT") });
  await review(); await confirm();
  expect(trigger).toHaveAccessibleDescription(TERMINAL.unchecked);
  expect(other).not.toHaveAccessibleDescription();
  await review(); await confirm();
  expect(trigger).toHaveAccessibleDescription(TERMINAL.cancelled(0));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(other).not.toHaveAccessibleDescription();
});

it("preserves an unresolved market count when the next unlock is dismissed", async () => {
  pair.isLocked = false;
  bulk.mockResolvedValueOnce(null);
  const view = render(control());
  await review(); await confirm();
  pair.isLocked = true;
  view.rerender(control());
  await review(); await confirm();
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
  const trigger = screen.getByRole("button", action);
  expect.soft(trigger).toHaveFocus();
  expect(trigger).toHaveAccessibleDescription(TERMINAL.unchecked);
  expect(bulk).toHaveBeenCalledOnce();
});

it.each([false, true])("restores focus after pending unless the user moved elsewhere (%s)", async moved => {
  pair.isLocked = false;
  let finish!: (value: number) => void;
  bulk.mockReturnValueOnce(new Promise<number>(resolve => { finish = resolve; }));
  const tree = () => <>{control()}<button>Elsewhere</button></>;
  const view = render(tree());
  const trigger = screen.getByRole("button", action);
  const other = screen.getByRole("button", { name: "Elsewhere" });
  await review(); await confirm();
  pending = true; view.rerender(tree());
  other.focus();
  if (!moved) other.blur();
  finish(1);
  await screen.findByText(TERMINAL.cancelled(1));
  pending = false; view.rerender(tree());
  expect(moved ? other : trigger).toHaveFocus();
});

it("announces the market review and never sends on focus, resize or dismissal", async () => {
  pair.isLocked = false;
  const market = "LONGASSETNAME/LONGQUOTENAME";
  render(control("UNIT-2", market));
  const name = TERMINAL.marketCancel(market);
  const trigger = screen.getByRole("button", { name });
  await userEvent.tab();
  expect(trigger).toHaveFocus();
  expect.soft(trigger).toHaveAttribute("aria-haspopup", "dialog");
  window.dispatchEvent(new Event("resize"));
  expect(screen.queryByRole("dialog")).toBeNull();
  await userEvent.keyboard("{Enter}");
  const dialog = screen.getByRole("dialog", { name: TRADE_VIEW.cancelWaiting });
  expect(within(dialog).getByRole("heading", { name: TRADE_VIEW.cancelWaiting })).toBeVisible();
  const approve = within(dialog).getByRole("button", { name });
  expect(approve).toHaveAccessibleDescription(
    [TERMINAL.marketCount(1, market), TERMINAL.marketScope, TRADE_VIEW.losePlace].join(" "),
  );
  expect(approve).not.toHaveAttribute("aria-haspopup");
  await userEvent.tab({ shift: true });
  expect(approve).toHaveFocus();
  window.dispatchEvent(new Event("resize"));
  expect(dialog).toBeVisible();
  await userEvent.keyboard("{Escape}");
  expect(trigger).toHaveFocus();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(bulk).not.toHaveBeenCalled();
});
