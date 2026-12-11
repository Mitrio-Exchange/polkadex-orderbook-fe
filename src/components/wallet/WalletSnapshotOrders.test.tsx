import { fireEvent, render, screen } from "@testing-library/react";
import { WalletSnapshotOrders } from "./WalletSnapshotOrders";

it("accepts only a canonical record number and keeps an already withdrawn order file visible as withdrawn", () => {
  const check = vi.fn();
  render(<WalletSnapshotOrders genesis="network" account="wallet" from={new Date(0)} through={new Date(1)}
    indexed={null} withdrawn={new Set(["47"])} scope={{ reads: new Map(), check }} />);
  const input = screen.getByLabelText("Network record number");
  const submit = screen.getByRole("button", { name: "Read orders from this record" });
  for (const value of ["", "047", "18446744073709551616"]) {
    fireEvent.change(input, { target: { value } }); expect(submit).toBeDisabled();
  }
  fireEvent.change(input, { target: { value: "47" } }); fireEvent.click(submit);
  expect(screen.getByText("Network record withdrawn")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Export wallet orders from the checked file" })).toBeNull();
});
