import { describe, expect, it } from "vitest";
import { confirmedStop, waitingTradeCurrent } from "./stopTrade";
import type { WriteReply } from "@/venue/wire";
import type { WaitingTrades } from "./waitingTrades";

// The gateway's render_effect for apply_cancel, also used by service.test.ts.
const reply: WriteReply = { seq: 32, logged: true, rejected: null, outcome: [{ closed: 13, reason: "Cancelled" }] };
describe("exact stop evidence", () => {
  it("accepts only a logged cancellation of this exact order", () => {
    expect(confirmedStop(reply, 13)).toBe(true);
    expect(confirmedStop(reply, 14)).toBe(false);
  });
  it.each([
    { logged: false }, { rejected: "OrderNotFound" }, { seq: 13 }, { seq: NaN },
    { outcome: [] }, { outcome: [{ closed: 13, reason: "Filled" }] },
    { outcome: [{ closed: 13, reason: "Expired" }] }, { outcome: [{ effect: "future" }] },
    { outcome: [{ closed: 13, reason: "Cancelled" }, { closed: 14, reason: "Cancelled" }] },
  ])("does not infer cancellation from %j", change => {
    expect(confirmedStop({ ...reply, ...change }, 13)).toBe(false);
  });
  const snapshot: WaitingTrades = { seq: 30, checkedAt: 1000, complete: false,
    rows: [{ id: 13, side: "buy", remaining: "2", price: "1.5", held: "3" }] };
  it("allows a known row in a partial read but rejects missing, old or future data", () => {
    expect(waitingTradeCurrent(13, snapshot, 1000)).toBe(true);
    expect(waitingTradeCurrent(13, snapshot, 30_999)).toBe(true);
    expect(waitingTradeCurrent(13, snapshot, 31_000)).toBe(false);
    expect(waitingTradeCurrent(13, snapshot, 999)).toBe(false);
    expect(waitingTradeCurrent(14, snapshot, 1000)).toBe(false);
    expect(waitingTradeCurrent(13, undefined, 1000)).toBe(false);
    expect(waitingTradeCurrent(13, { ...snapshot, rows: [...snapshot.rows, ...snapshot.rows] }, 1000)).toBe(false);
    expect(waitingTradeCurrent(13, { ...snapshot, seq: 12 }, 1000)).toBe(false);
    expect(waitingTradeCurrent(13, { ...snapshot, checkedAt: NaN }, 1000)).toBe(false);
  });
});
