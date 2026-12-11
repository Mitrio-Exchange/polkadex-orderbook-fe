import { fireEvent, render, screen, within } from "@testing-library/react";
import { checkedOrder, IndexedOrderList } from "./IndexedOrderList";
import { readOrder } from "@/lib/indexer/rows";
import orders from "@/lib/indexer/fixtures/myOrders.json";

const order = readOrder(orders.data.venueOrders.nodes[0], "order");
const byId = (length: number) => Array.from({ length }, (_, index) => ({ ...order, id: String(1000 + index) }));

it("keeps a shortened list on a valid page without paging controls for ten or fewer records", () => {
  const view = render(<IndexedOrderList rows={byId(21)} />);
  const list = screen.getByRole("list", { name: "Indexed orders" });
  fireEvent.click(screen.getByRole("button", { name: "Older orders" }));
  fireEvent.click(screen.getByRole("button", { name: "Older orders" }));
  expect(within(list).getByText("1020")).toBeVisible();
  view.rerender(<IndexedOrderList rows={byId(10)} />);
  expect(within(list).getAllByRole("listitem")).toHaveLength(10);
  expect(within(list).getByText("1000")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Older orders" })).toBeNull();
  view.rerender(<IndexedOrderList rows={[]} />);
  expect(screen.queryByRole("list", { name: "Indexed orders" })).toBeNull();
});

it("keeps a plain-text reason intact and names a sell order's side", () => {
  render(<IndexedOrderList rows={[{ ...order, side: "sell", reason: "Price < 2 & size > 5" }]} />);
  const item = screen.getByRole("listitem");
  expect(within(item).getByText("Sell")).toBeVisible();
  expect(within(item).getByText("Price < 2 & size > 5")).toBeVisible();
});

it("keeps the order labels and page count independent of trade paging", () => {
  render(<IndexedOrderList rows={byId(11)} />);
  expect(screen.getByText("Orders 1 to 10 of 11")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Older trades" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Older orders" }));
  expect(screen.getByText("Orders 11 to 11 of 11")).toBeVisible();
});

it("shows the file result for this record only, including a refusal with unproved terms", () => {
  const anchor = { snapshotId: order.snapshotId, blockNumber: "300", finalizedHeight: "4850", finalizedHash: "0x" + "33".repeat(32),
    outcomesRoot: "0x" + "44".repeat(32), status: "accepted" as const, governance: false as const };
  const file = { orderEvidence: () => "refused" as const, matchingBaseAmount: () => null, walletFills: () => [] };
  const same = checkedOrder(order, { anchor, file });
  const other = checkedOrder({ ...order, id: "62", snapshotId: "45" }, { anchor, file });
  render(<IndexedOrderList rows={[same, other]} />);
  const [first, second] = screen.getAllByRole("listitem");
  expect(within(first).getByText("The file shows the order was refused. Its terms are unknown.")).toBeVisible();
  expect(within(first).getByText(anchor.finalizedHash)).toBeVisible();
  expect(within(second).getByText("Network record not checked")).toBeVisible();
  expect(within(second).queryByText(anchor.finalizedHash)).toBeNull();
});
