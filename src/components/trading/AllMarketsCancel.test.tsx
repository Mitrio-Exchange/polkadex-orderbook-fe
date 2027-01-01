import { TRADE_VIEW } from "@/copy/tradeView";
import { refusal } from "@/venue/errors";
import { TERMINAL } from "@/copy/terminal";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AllMarketsCancel } from "./AllMarketsCancel";

const bulk = vi.hoisted(() => vi.fn());
const held = vi.hoisted(() => ({ active: false, blocked: null as string | null }));
vi.mock("@orderbook/core/hooks", () => ({ useCancelAllOrders: () => ({mutateAsync: bulk, isPending: false}) }));
vi.mock("@/lib/account/useSigningGate", () => ({ useSigningGate: () => ({
  run: (action: () => Promise<void>) => held.active ? undefined : action(), unlockFor: null, blocked: held.blocked,
}) }));
vi.mock("@/components/account/UnlockModal", () => ({ UnlockModal: () => null }));

it("sends one approved account-wide request and retains the actual result as the book changes", async () => {
  bulk.mockResolvedValue(1);
  const view = render(<AllMarketsCancel count={3} />);
  await userEvent.click(screen.getByRole("button", {name:"Cancel all on all markets (3)"}));
  expect(bulk).not.toHaveBeenCalled();
  await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", {name:"Cancel all on all markets (3)"}));
  expect(bulk).toHaveBeenCalledTimes(1);
  expect(bulk).toHaveBeenCalledWith({allMarkets:true});
  view.rerender(<AllMarketsCancel count={0} />);
  expect(screen.getByText("Orders cancelled: 1.")).toBeVisible();
  expect(screen.queryByRole("button", { name:/Cancel all on all/ })).toBeNull();
});

it("discloses an unknown response and a failed request without retrying either", async () => {
  bulk.mockReset().mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("connection lost"));
  render(<AllMarketsCancel count={1} />);
  for (const role of ["status", "alert"]) {
    const name = "Cancel all on all markets (1)";
    await userEvent.click(screen.getByRole("button", {name}));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button",{name}));
    expect(await screen.findByRole(role)).toHaveTextContent("Check your waiting orders. The cancelled count is unknown.");
    expect(screen.queryByText("connection lost")).toBeNull();
  }
  expect(bulk).toHaveBeenCalledTimes(2);
});

it("requires a fresh confirmation if the open-order read becomes unavailable", async () => {
  const view = render(<AllMarketsCancel count={2} />);
  await userEvent.click(screen.getByRole("button",{name:"Cancel all on all markets (2)"}));
  view.rerender(<AllMarketsCancel count={null} />);
  view.rerender(<AllMarketsCancel count={2} />);
  expect(screen.queryByText("Across all markets, 2 orders still wait.")).toBeNull();
});

it("keeps all-market actions touch sized and restores focus on dismissal", async () => {
  bulk.mockReset();
  render(<AllMarketsCancel count={3} />);
  const action = { name: TERMINAL.bulk(3) };
  const trigger = screen.getByRole("button", action);
  expect.soft(trigger).toHaveClass("min-h-[44px]");
  await userEvent.click(trigger);
  const dialog = within(screen.getByRole("dialog"));
  const keep = dialog.getByRole("button", { name: TERMINAL.keep });
  expect.soft(keep).toHaveClass("min-h-[44px]");
  expect.soft(dialog.getByRole("button", action)).toHaveClass("min-h-[44px]");
  await userEvent.click(keep);
  expect(trigger).toHaveFocus();
  expect(bulk).not.toHaveBeenCalled();
});

it("keeps conflicting account-wide refusals unknown", async () => {
  bulk.mockReset().mockRejectedValueOnce(refusal(403, { reason: "bad_nonce", error: "private" }, "DELETE /v1/orders"));
  render(<AllMarketsCancel count={3} />);
  const action = { name: TERMINAL.bulk(3) };
  await userEvent.click(screen.getByRole("button", action));
  await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", action));
  expect(screen.getByRole("alert")).toHaveTextContent(TERMINAL.unchecked);
  expect(bulk).toHaveBeenCalledOnce();
});

it("updates the account-wide confirmation description when the visible count changes", async () => {
  bulk.mockReset();
  const view = render(<AllMarketsCancel count={3} />);
  await userEvent.click(screen.getByRole("button", { name: TERMINAL.bulk(3) }));
  view.rerender(<AllMarketsCancel count={1} />);
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByRole("button", { name: TERMINAL.bulk(1) })).toHaveAccessibleDescription(
    [TERMINAL.waiting(1), TERMINAL.scope, TRADE_VIEW.losePlace].join(" "),
  );
  expect(bulk).not.toHaveBeenCalled();
});

it("describes an unresolved account-wide cancellation on its trigger", async () => {
  bulk.mockReset().mockRejectedValueOnce(new Error("offline"));
  render(<AllMarketsCancel count={2} />);
  const action = { name: TERMINAL.bulk(2) };
  await userEvent.click(screen.getByRole("button", action));
  await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", action));
  expect(screen.getByRole("button", action)).toHaveAccessibleDescription(TERMINAL.unchecked);
});

it("keeps the prior count through dismissal and replaces it after a new cancellation", async () => {
  bulk.mockReset().mockResolvedValueOnce(2).mockResolvedValueOnce(null);
  render(<AllMarketsCancel count={3} />);
  const action = { name: TERMINAL.bulk(3) };
  const trigger = screen.getByRole("button", action);
  const confirm = () => userEvent.click(within(screen.getByRole("dialog")).getByRole("button", action));
  await userEvent.click(trigger); await confirm();
  await userEvent.click(trigger);
  await userEvent.click(screen.getByRole("button", { name: TERMINAL.keep }));
  expect(trigger).toHaveFocus();
  expect(trigger).toHaveAccessibleDescription(TERMINAL.cancelled(2));
  expect(bulk).toHaveBeenCalledTimes(1);
  await userEvent.click(trigger); await confirm();
  expect(trigger).toHaveAccessibleDescription(TERMINAL.unchecked);
  expect(screen.queryByText(TERMINAL.cancelled(2))).toBeNull();
});

it("retains the prior result if the account-wide gate does not run the next request", async () => {
  bulk.mockReset().mockResolvedValueOnce(null);
  render(<AllMarketsCancel count={2} />);
  const action = { name: TERMINAL.bulk(2) };
  const trigger = screen.getByRole("button", action);
  const confirm = () => userEvent.click(within(screen.getByRole("dialog")).getByRole("button", action));
  await userEvent.click(trigger); await confirm();
  held.active = true;
  try {
    await userEvent.click(trigger); await confirm();
    expect(trigger).toHaveAccessibleDescription(TERMINAL.unchecked);
    expect(bulk).toHaveBeenCalledOnce();
  } finally { held.active = false; }
});

it("describes a new device block before any older account-wide result", async () => {
  bulk.mockReset().mockResolvedValueOnce(1);
  const view = render(<AllMarketsCancel count={2} />);
  const action = { name: TERMINAL.bulk(2) };
  const trigger = screen.getByRole("button", action);
  await userEvent.click(trigger);
  await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", action));
  held.blocked = "Check this device";
  try {
    view.rerender(<AllMarketsCancel count={2} />);
    expect(trigger).toHaveAccessibleDescription(held.blocked);
    expect(screen.queryByRole("status")).toBeNull();
  } finally { held.blocked = null; }
});

it("identifies the all-markets action as a review and keeps the latest count through keyboard dismissal", async () => {
  bulk.mockReset();
  const user = userEvent.setup();
  const view = render(<AllMarketsCancel count={1} />);
  const trigger = screen.getByRole("button", { name: TERMINAL.bulk(1) });
  await user.tab();
  expect(trigger).toHaveFocus();
  expect.soft(trigger).toHaveAttribute("aria-haspopup", "dialog");
  expect(screen.queryByRole("dialog")).toBeNull();
  await user.keyboard("{Enter}");
  const dialog = screen.getByRole("dialog", { name: TRADE_VIEW.cancelWaiting });
  await user.tab();
  const keep = within(dialog).getByRole("button", { name: TERMINAL.keep });
  expect(keep).toHaveFocus();
  view.rerender(<AllMarketsCancel count={123} />);
  expect(keep).toHaveFocus();
  expect(within(dialog).getByRole("button", { name: TERMINAL.bulk(123) })).toHaveAccessibleDescription(
    [TERMINAL.waiting(123), TERMINAL.scope, TRADE_VIEW.losePlace].join(" "),
  );
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(trigger).toHaveAccessibleName(TERMINAL.bulk(123));
  expect(trigger).toHaveFocus();
  expect(bulk).not.toHaveBeenCalled();
});
