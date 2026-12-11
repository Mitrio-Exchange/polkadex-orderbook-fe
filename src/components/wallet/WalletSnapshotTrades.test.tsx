import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { WalletSnapshotTrades } from "./WalletSnapshotTrades";

it("accepts the largest exact snapshot number and leaves other snapshot numbers unread", async () => {
  const check = vi.fn();
  render(<WalletSnapshotTrades account={"0x" + "11".repeat(32)} from={new Date(0)} through={new Date(1)}
    scope={{ check, reads: new Map() }} indexed={null} withdrawn={new Set()} />);
  const input = screen.getByLabelText("Snapshot number");
  const submit = screen.getByRole("button", { name: "Read wallet trades from snapshot" });
  for (const invalid of ["01", "-1", "1.5", "18446744073709551616"]) {
    await userEvent.clear(input);
    await userEvent.type(input, invalid);
    expect(submit).toBeDisabled();
  }
  await userEvent.clear(input);
  await userEvent.type(input, "18446744073709551615");
  await userEvent.click(submit);
  expect(check.mock.calls).toEqual([[{ snapshotId: "18446744073709551615" }, "file"]]);
});
