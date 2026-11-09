// @vitest-environment node
import { expect, it } from "vitest";
import { toMarket } from "@orderbook/core/utils/orderbookService/venue/mapping";
import { orderFields } from "@orderbook/core/utils/orderbookService/venue/service";
import { priceDraft } from "./priceDraft";

// The GET /markets wire shape: quote smallest units per base lot, not per coin.
const wire = { id: "native_local:7", base: "native", quote: "local:7", lot: "1000000000", tick: "1", min_notional: "1", maker_fee_bps: 10, taker_fee_bps: 20, enabled: true };
const base = { id: "native", name: "Unit", ticker: "Unit", decimal: 12 };
const quote = { id: "local:7", name: "Quote", ticker: "VQ", decimal: 6 };
it.each(["buy", "sell"] as const)("a %s draft encodes the reviewed per-lot, GTC, non-post-only contract", side => {
  const { market, terms } = toMarket(wire, base, quote);
  const result = priceDraft({ side, amount: "1", price: "1.5", market });
  expect(result.kind).toBe("ready");
  if (result.kind !== "ready") throw Error("fixture should be tradable");
  expect(orderFields({ market, ...result.draft }, terms)).toEqual({ market: wire.id, side,
    order_type: { type: "limit", qty: side === "buy" ? 666_000_000_000n : 1_000_000_000_000n, price: 1500n, tif: "gtc", post_only: false } });
});
it("preserves raw terms even when a numeric display cannot represent the lot", () => {
  const { market, terms } = toMarket({ ...wire, lot: "9007199254740993" }, { ...base, decimal: 0 }, { ...quote, decimal: 0 });
  const result = priceDraft({ side: "sell", amount: "9007199254740993", price: "1", market });
  expect(result.kind).toBe("ready");
  if (result.kind !== "ready") throw Error("fixture should be tradable");
  expect(result.draft.amount).toBe("9007199254740993");
  expect(orderFields({ market, ...result.draft }, terms).order_type.qty).toBe(9007199254740993n);
});
