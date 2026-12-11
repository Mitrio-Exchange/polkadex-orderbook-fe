import { render, screen, within } from "@testing-library/react";
import { readTrade } from "@/lib/indexer/rows";
import fixture from "@/lib/indexer/fixtures/myTrades.page1.json";
import { walletTradeLegs } from "@/lib/indexer/tradeReceipts";
import { IndexedTradeList } from "./IndexedTradeList";

const fill = readTrade(fixture.data.venueTrades.nodes[0], "trade");

it("keeps the two receipts in their own labelled groups when the maker buys", () => {
  const both = { ...fill, makerSide: "buy" as const, maker: fill.taker, makerFee: "0", takerFee: fill.quoteAmount };
  const rows = walletTradeLegs([both], both.maker)!;
  render(<IndexedTradeList rows={rows} />);
  const item = screen.getByRole("listitem");
  const buy = within(item).getByRole("group", { name: "Order on the book" });
  const sell = within(item).getByRole("group", { name: "Order that matched it" });
  const value = (group: HTMLElement, label: string) => within(group).getByText(label).nextElementSibling?.textContent;
  expect(value(buy, "Side")).toBe("Buy");
  expect(value(buy, "Coin received")).toBe("native");
  expect(value(buy, "Fee (smallest units)")).toBe("0");
  expect(within(buy).queryByText("Net in the coin's smallest units")).toBeNull();
  expect(value(sell, "Side")).toBe("Sell");
  expect(value(sell, "Coin received")).toBe("local:1");
  expect(value(sell, "Fee (smallest units)")).toBe(fill.quoteAmount);
  expect(value(sell, "Net in the coin's smallest units")).toBe("0");
});

it("withholds a fill for the wrong wallet and rejects conflicting or unaffordable sell receipts", () => {
  expect(walletTradeLegs([fill], "0x" + "11".repeat(32))).toBeNull();
  expect(walletTradeLegs([fill, fill], fill.maker)).toBeNull();
  expect(walletTradeLegs([{ ...fill, makerFee: (BigInt(fill.quoteAmount) + 1n).toString() }], fill.maker)).toBeNull();
});

it("sorts equal trade times by exact sequence and fill position", () => {
  const fills = [
    { ...fill, seq: "9007199254740992", fill: 9, id: "9007199254740992:97:100" },
    { ...fill, seq: "9007199254740993", fill: 1, id: "9007199254740993:97:100" },
    { ...fill, seq: "9007199254740993", makerOrder: "98", fill: 2, id: "9007199254740993:98:100" },
  ];
  render(<IndexedTradeList rows={walletTradeLegs(fills, fill.maker)!} />);
  const rows = screen.getAllByRole("listitem");
  expect(rows.map(row => within(row).getByText("Trade ID").nextElementSibling?.textContent)).toEqual(fills.map(f => f.id).reverse());
});

it("announces changes in the trade evidence while leaving numeric fields quiet", () => {
  render(<IndexedTradeList rows={walletTradeLegs([fill], fill.maker)!} />);
  expect(screen.getByText("Network record not checked").closest('[aria-live="polite"],[role="status"]')).not.toBeNull();
  expect(screen.getByText(fill.id).closest('[aria-live],[role="status"]')).toBeNull();
});
