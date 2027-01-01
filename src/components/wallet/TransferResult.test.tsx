import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { TRANSFER_PROGRESS as T } from "@/copy/transferProgress";
import type { TransferOutcome } from "@/lib/wallet/transferProgress";
import { TransferResult } from "./TransferResult";

vi.mock("@orderbook/core/hooks/useDepositProgress", () => ({ useDepositProgress: () => ({ state: "waiting", checking: false }) }));

const show = (outcome: TransferOutcome) => render(<MemoryRouter>
  <TransferResult result={{ outcome, amount: "2", ticker: "Unit", context: null }} />
</MemoryRouter>);

it.each([
  ["a closure", { state: "refused", closed: true }, T.sendsClosed, T.refused],
  ["a refusal", { state: "refused" }, T.refused, T.sendsClosed],
  ["a deposit during a halt", { state: "failed", hash: "0x1", why: "halted" }, T.why.halted, T.failed],
  ["a deposit into a full pool", { state: "failed", hash: "0x1", why: "full" }, T.why.full, T.failed],
  ["too many deposits at once", { state: "failed", hash: "0x1", why: "waiting" }, T.why.waiting, T.failed],
  ["a coin that is closed", { state: "failed", hash: "0x1", why: "closed" }, T.why.closed, T.failed],
  ["an unnamed failure", { state: "failed", hash: "0x1" }, T.failed, T.why.halted],
] as const)("says %s in its own words", (_name, outcome, said, other) => {
  show(outcome);
  expect(screen.getAllByRole("status").map(e => e.textContent)).toContain(said);
  expect(screen.queryByText(other)).not.toBeInTheDocument();
});

it("keeps both routes out of an uncertain transfer identifiable without colour", () => {
  show({ state: "unknown", hash: "0x1" });
  expect(screen.getByText(T.noRepeat)).toBeVisible();
  for (const name of [T.funds, T.activity]) {
    expect.soft(screen.getByRole("link", { name })).toHaveClass("text-text", "underline", "trade-focus");
  }
});

it("leads with the clipboard result and explains where to select the reference", () => {
  expect(T.copyFailed).toBe("Not copied. Select the reference above to copy it.");
  expect(T.copied).toBe("Reference copied");
});

it("reserves space for the copy label and keeps the reference available after an uncertain transfer", () => {
  const hash = "0x" + "ab12".repeat(16);
  render(<MemoryRouter>
    <TransferResult result={{ outcome: { state: "unknown", hash }, amount: "2", ticker: "Unit", context: null }}
      back={vi.fn()} />
  </MemoryRouter>);
  const copy = screen.getByRole("button", { name: T.copy });
  expect(copy).toHaveAccessibleDescription(hash);
  expect(copy).toHaveClass("min-h-[44px]", "max-sm:!px-[8px]", "trade-focus");
  expect(screen.getByText(hash)).toHaveClass("select-all", "break-all");
  expect(screen.queryByRole("button", { name: T.again })).not.toBeInTheDocument();
});
