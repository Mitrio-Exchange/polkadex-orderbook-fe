import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { WalletSnapshotTrades } from "./WalletSnapshotTrades";

it("accepts the largest exact snapshot number and leaves other snapshot numbers unread", async () => {
  const check = vi.fn();
  render(<WalletSnapshotTrades genesis={"0x" + "aa".repeat(32)} account={"0x" + "11".repeat(32)} from={new Date(0)} through={new Date(1)}
    scope={{ check, reads: new Map() }} indexed={null} withdrawn={new Set()} />);
  const input = screen.getByLabelText("Network record number");
  const submit = screen.getByRole("button", { name: "Read trades from this record" });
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

it.each(["maker", "taker", "both"])("labels the wallet role independently for a rebuilt %s trade", position => {
  const account = "0x" + "11".repeat(32), other = "0x" + "22".repeat(32);
  const maker = position === "taker" ? other : account, taker = position === "maker" ? other : account;
  const anchor = { snapshotId: "47", blockNumber: "300", outcomesRoot: "0x" + "af".repeat(32), status: "accepted" as const,
    finalizedHeight: "415", finalizedHash: "0x" + "fe".repeat(32), governance: false as const };
  const fill = { id: "21:20:21", seq: "21", fill: 0, maker, taker, tsMs: 1, makerSide: "sell" as const,
    makerOrder: "20", takerOrder: "21", snapshotId: "47", blockNumber: "300", market: "native_local:1",
    price: "250", baseAmount: "400", lots: "4", quoteAmount: "1000", makerFee: "1", takerFee: "2" };
  const read = { anchor, file: { walletFills: () => [fill], matchingBaseAmount: () => "400" } };
  render(<WalletSnapshotTrades account={account} genesis={"0x" + "aa".repeat(32)} from={new Date(0)} through={new Date(1)}
    scope={{ check: vi.fn(), reads: new Map(), selected: { snapshotId: "47", manual: true, read } }}
    indexed={[]} withdrawn={new Set()} />);
  expect(screen.getByText("Role").nextElementSibling).toHaveTextContent(position === "both" ? "Both sides" :
    position === "maker" ? "Order on the book" : "Order that matched it");
  expect(screen.getByText("Wallet for the order on the book").nextElementSibling).toHaveTextContent(maker);
  expect(screen.getByText("Wallet for the order that matched it").nextElementSibling).toHaveTextContent(taker);
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
});

it("hides a discovered file choice after a newer individual check finds a dispute", async () => {
  const anchor = { snapshotId: "47", blockNumber: "300", finalizedHeight: "400", finalizedHash: "0x" + "ab".repeat(32),
    outcomesRoot: "0x" + "cd".repeat(32), status: "accepted" as const, governance: false as const };
  const page = { first: "47", last: "40", finalizedHeight: anchor.finalizedHeight, finalizedHash: anchor.finalizedHash, records: [anchor] };
  const scope = { discover: vi.fn().mockResolvedValue(page), reads: new Map(), check: vi.fn() };
  const props = { genesis: "network", account: "wallet", from: new Date(0), through: new Date(1), indexed: null, withdrawn: new Set<string>() };
  const view = render(<WalletSnapshotTrades {...props} scope={scope} />);
  fireEvent.click(screen.getByRole("button", { name: "Find network records" }));
  expect(await screen.findByRole("button", { name: "Read record 47" })).toBeVisible();
  const latest = { ...anchor, finalizedHeight: "401", finalizedHash: "0x" + "ef".repeat(32), status: "disputed" as const };
  view.rerender(<WalletSnapshotTrades {...props} scope={{ ...scope, reads: new Map([["47/", { anchor: latest }]]) }} />);
  expect(screen.queryByRole("button", { name: "Read record 47" })).toBeNull();
  expect(screen.getByText("Record 47. This network record is in dispute.")).toBeVisible();
});
