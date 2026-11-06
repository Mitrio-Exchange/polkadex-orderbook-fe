import { expect, it } from "vitest";
import { parseWriteReply } from "@/venue/wire";
import { fillSummary, type Terms } from "@orderbook/core/utils/orderbookService/venue/mapping";
import { pricedResult } from "./pricedResult";

const terms: Terms = { venueId: "native_local:7", baseDecimals: 12, quoteDecimals: 6,
  lot: 100000000000n, tick: 10n, minNotional: 5000000n, enabled: true };
const coins = { base: "BASE", quote: "QUOTE", basePlaces: 38, quotePlaces: 38 };
// Flat gateway effect keys, string u128 quantities: mitra-venue
// engine/venue-engine/src/gateway/mod.rs render_effect and matching.rs apply_order.
const accepted = { accepted: 40, market: "native_local:7", side: "buy", lots: "100" };
const fill = { filled: { maker_order_id: 7, taker_order_id: 40, price: "80000", lots: "20",
  base_amount: "2000000000000", quote_amount: "1600000", maker_fee: "1600", taker_fee: "4000000000" } };
const reply = (effects: unknown[]) => parseWriteReply({ seq: 40, logged: true, rejected: null, outcome: effects });
it("keeps the accepted waiting quantity separate from coins already bought after fees", () => {
  const result = fillSummary(reply([accepted, fill, { resting: 40, remaining_lots: "80" }]), terms, "buy");
  expect(result).toMatchObject({ outcome: "resting", restingBase: "8", base: "2" });
  expect(pricedResult(result, "buy", coins)).toEqual({ tone: "good",
    headline: "You bought 1.996 BASE for 1.6 QUOTE.", detail: "8 BASE were left to buy at your price or less." });
});
it("does not claim a zero-coin purchase when the whole order waits", () => {
  const result = fillSummary(reply([accepted, { resting: 40, remaining_lots: "100" }]), terms, "buy");
  expect(pricedResult(result, "buy", coins)).toMatchObject({ headline: "Your trade was placed.", detail: "10 BASE were left to buy at your price or less." });
});
it("keeps sell fees in received quote and says which coins were left to sell", () => {
  const result = fillSummary(reply([{ ...accepted, side: "sell" },
    { filled: { ...fill.filled, taker_fee: "3200" } }, { resting: 40, remaining_lots: "80" }]), terms, "sell");
  expect(pricedResult(result, "sell", coins)).toMatchObject({ headline: "You sold 2 BASE for 1.5968 QUOTE.", detail: "8 BASE were left to sell at your price or more." });
});
it("never guesses the waiting amount when it is missing", () => {
  expect(pricedResult({ orderId: 40, base: "0", quote: "0", fee: "0", feeIn: "base", outcome: "resting" }, "buy", coins).tone).toBe("warn");
});
it("retains closed, complete, and uncertain result distinctions", () => {
  const none = fillSummary(reply([accepted, { closed: 40, reason: "Remainder" }]), terms, "buy");
  expect(pricedResult(none, "buy", coins).tone).toBe("warn");
  const part = fillSummary(reply([accepted, fill, { closed: 40, reason: "Remainder" }]), terms, "buy");
  expect(pricedResult(part, "buy", coins).detail).toMatch(/stop|stay|rest/i);
  expect(pricedResult({ ...part, outcome: "all" }, "buy", coins).detail).toBeNull();
  expect(pricedResult({ error: { kind: "network", message: "lost" } }, "buy", coins).tone).toBe("warn");
  expect(pricedResult({ error: { kind: "rejected", reason: "InsufficientBalance", message: "refused" } }, "buy", coins).tone).toBe("bad");
});
