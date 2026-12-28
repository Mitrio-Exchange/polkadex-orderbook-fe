import { describe, expect, it } from "vitest";

import { copyProblems } from "@/copy/check";
import { ADVANCED_ORDER as A } from "@/copy/advancedOrder";
import { DEVICE_TRADE as D } from "@/copy/deviceTrade";
import { ORDER_READINESS } from "@/copy/orderReadiness";
import { ORDER_RECOVERY } from "@/copy/orderRecovery";
import { SIMPLE_TRADE as T } from "@/copy/simpleTrade";
import { VenueError, refusal, rejection } from "@/venue/errors";

import { orderFailureText } from "./orderFailure";

const refused = (status: number, error: string, reason: string) => orderFailureText(refusal(status, { error, reason }, "POST /v1/orders"));

describe("what the Advanced form says when an order is not placed", () => {
  it("says a refusal the gateway named in the copy deck's words, never the gateway's sentence", () => {
    expect(refused(429, "too many requests for this key", "rate_limited")).toBe(T.why.slowDown);
    expect(refused(503, "order entry is closed: the last snapshot has not been accepted", "order_entry_closed")).toBe(T.why.paused);
    expect(refused(409, "the nonce must be greater than the last one", "bad_nonce")).toBe(T.why.busy);
    const capped = refused(403, "the order's notional is over this proxy's single-order cap", "order_notional_exceeded");
    expect(capped).toBe(D.reason.perTrade);
    expect(capped).not.toMatch(/notional|proxy/);
  });

  it("does not promise a short wait for a closure, and names the long one the exchange names", () => {
    expect(refused(503, "x", "awaiting_recovery")).toBe(T.why.recovering);
    expect(refused(503, "x", "entry_budget_reached")).toBe(T.why.paused);
    expect(T.why.paused).not.toMatch(/moment|soon|minute/i);
    expect(T.why.recovering).toMatch(/day/);
  });

  it("says that the exchange has stopped, with the way out, during a halt", () => {
    const halted = new VenueError({ kind: "invalid", reason: "order_preflight_halted", message: "x" });
    expect(orderFailureText(halted)).toBe(ORDER_READINESS.notSentHalted);
    expect(orderFailureText(rejection("VenueHalted", "POST /v1/orders"))).toBe(T.why.halted);
    expect(refused(503, "x", "venue_stopped")).toBe(T.why.stopped);
  });

  it("says a verdict the core logged from the deck where the Simple words would not be true", () => {
    // The Advanced form does not check the balance first, so this is not "still updating".
    expect(orderFailureText(rejection("InsufficientFunds", "POST /v1/orders"))).toBe(A.refused.InsufficientFunds);
    expect(orderFailureText(rejection("BelowMinNotional", "POST /v1/orders"))).toBe(T.why.tooSmall);
  });

  it.each(["PostOnlyWouldCross", "FillOrKillUnfillable", "AlreadyExpired"] as const)(
    "says the options' refusal %s from the deck, never the venue's sentence (review of #44)",
    (reason) => {
      const refusedOrder = rejection(reason, "POST /v1/orders");
      expect(orderFailureText(refusedOrder)).toBe(A.refused[reason]);
      expect(orderFailureText(refusedOrder)).not.toBe(refusedOrder.message);
    }
  );

  it("never shows the core's name for a verdict it has no words for", () => {
    const unlisted = rejection("FutureReason", "POST /v1/orders");
    // Positive twin: the venue's own sentence does carry the name.
    expect(unlisted.message).toContain("FutureReason");
    expect(orderFailureText(unlisted)).toBe(T.why.other);
    expect(orderFailureText(unlisted)).toMatch(/check (your|the) order details/i);
    expect(copyProblems(orderFailureText(unlisted))).toEqual([]);
    expect(orderFailureText(unlisted)).not.toContain("FutureReason");
  });

  it.each([
    "native-local:999 is not a market of this venue",
    "the gateway verifies sr25519 signatures, and this key is ed25519",
    "client_id is not 16 bytes of 0x hex: bad",
  ])("hides a reasonless invalid diagnostic: %s", (message) => {
    expect(orderFailureText(new VenueError({ kind: "invalid", message }))).toBe(T.why.other);
  });

  it("does not trust a gateway message carrying the local form's reason", () => {
    const result = refused(400, "internal diagnostic", "order_form_input");
    expect(result).not.toContain("internal diagnostic");
    expect(result).toBe(T.unknownResult);
  });

  it("never shows the text of an error that is not the venue's, nor says to try again", () => {
    // It may come after the order went out, so it is said as the Simple view says an unknown result.
    expect(orderFailureText(new TypeError("boom"))).toBe(T.unknownResult);
    expect(orderFailureText("boom")).toBe(T.unknownResult);
  });

  it("says an order whose reply was lost may have gone through, never that it failed", () => {
    const lost = new VenueError({ kind: "network", reason: "order_pending", message: ORDER_RECOVERY.pending });
    expect(orderFailureText(lost)).toBe(T.unknownResult);
    expect(orderFailureText(new VenueError({ kind: "network", message: "socket hang up" }))).toBe(T.unknownResult);
  });
});

it("explains a changed approval without exposing a venue diagnostic", () => {
  expect(orderFailureText(new VenueError({ kind: "invalid", reason: "order_review_changed", message: "diagnostic" })))
    .toBe("Check this order again before you place it.");
});
