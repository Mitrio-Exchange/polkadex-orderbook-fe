import { CANCEL_RECOVERY as R } from "@/copy/cancelRecovery";
import { VenueError, refusal } from "@/venue/errors";
import {
  cancelEligibility,
  cancellableCount,
  describeCancelError,
  splitMarket,
} from "./cancellable";

/*
 * Cancel is the first write MM ships that removes a live obligation. The
 * failure that matters is not a broken screen - it is a user who believes an
 * order is cancelled when it is not, and finds out when it fills.
 */

describe("splitMarket", () => {
  it("splits BASE-QUOTE", () => {
    expect(splitMarket("PDEX-2")).toEqual({ base: "PDEX", quote: "2" });
  });

  it("keeps numeric asset ids as they are", () => {
    // Market ids are not always tickers. Prettifying either side is how a
    // cancel goes to the wrong pair - useCancelOrder does its own PDEX mapping.
    expect(splitMarket("3-2")).toEqual({ base: "3", quote: "2" });
  });

  it("refuses anything that is not exactly two parts", () => {
    expect(splitMarket("PDEX")).toBeNull();
    expect(splitMarket("A-B-C")).toBeNull();
    expect(splitMarket("-2")).toBeNull();
    expect(splitMarket("PDEX-")).toBeNull();
    expect(splitMarket(null)).toBeNull();
    expect(splitMarket(undefined)).toBeNull();
  });
});

describe("cancelEligibility", () => {
  const open = { orderId: "0xabc", market: "PDEX-2", status: "OPEN" };

  it("allows an open order and carries the arguments the hook needs", () => {
    expect(cancelEligibility(open)).toEqual({
      canCancel: true,
      orderId: "0xabc",
      base: "PDEX",
      quote: "2",
    });
  });

  it("refuses an order with no id rather than rendering a button that throws", () => {
    expect(cancelEligibility({ ...open, orderId: undefined }).canCancel).toBe(false);
    expect(cancelEligibility({ ...open, orderId: "" }).canCancel).toBe(false);
  });

  it("refuses terminal statuses, whatever their casing", () => {
    // The engine and the GraphQL layer have disagreed about casing before.
    for (const status of ["FILLED", "filled", "Cancelled", "CANCELED", "Closed", "REJECTED"]) {
      const r = cancelEligibility({ ...open, status });
      expect(r.canCancel).toBe(false);
      if (!r.canCancel) expect(r.reason.toLowerCase()).toContain(status.toLowerCase());
    }
  });

  it("still allows an order whose status is unknown", () => {
    // Unknown is not terminal. Refusing here would strand a live order with no
    // way to cancel it, which is the exact trap this feature exists to remove.
    expect(cancelEligibility({ ...open, status: undefined }).canCancel).toBe(true);
    expect(cancelEligibility({ ...open, status: "PARTIALLY_FILLED" }).canCancel).toBe(true);
  });

  it("refuses an unparseable market and says so", () => {
    const r = cancelEligibility({ ...open, market: "nonsense" });
    expect(r.canCancel).toBe(false);
    if (!r.canCancel) expect(r.reason).toContain("market");
  });

  it("gives DIFFERENT reasons for already-done and cannot-tell", () => {
    // A disabled button needs to say which of the two it is; the user's next
    // action differs.
    const done = cancelEligibility({ ...open, status: "Filled" });
    const unknown = cancelEligibility({ ...open, market: null });
    expect(done.canCancel).toBe(false);
    expect(unknown.canCancel).toBe(false);
    if (!done.canCancel && !unknown.canCancel) {
      expect(done.reason).not.toBe(unknown.reason);
    }
  });
});

describe("cancellableCount", () => {
  it("counts only what Cancel all would actually act on", () => {
    // A "Cancel all" that silently skips half the rows is worse than one that
    // says how many it will touch.
    expect(
      cancellableCount([
        { orderId: "1", market: "PDEX-2", status: "OPEN" },
        { orderId: "2", market: "PDEX-2", status: "FILLED" },
        { orderId: "3", market: "bad", status: "OPEN" },
        { orderId: "", market: "PDEX-2", status: "OPEN" },
      ])
    ).toBe(1);
  });

  it("is zero for an empty list", () => {
    expect(cancellableCount([])).toBe(0);
  });
});

describe("describeCancelError", () => {
  it("keeps untyped diagnostics uncertain even when they resemble refusals", () => {
    for (const cause of [new Error("Order not found"), "Nonce too low", { message: "Rejected by the engine" }]) {
      expect(describeCancelError(cause)).toMatch(/could not be confirmed.*check.*waiting/i);
    }
  });

  it("gives a next step for a confirmed refusal without exposing gateway text", () => {
    expect(describeCancelError(refusal(403, { error: "internal details" }, "DELETE /v1/orders/61")))
      .toMatch(/could not be confirmed/i);
    const error = refusal(403, { reason: "forbidden", error: "internal details" }, "DELETE /v1/orders/61");
    expect(describeCancelError(error)).toMatch(/refused.*check/i);
    expect(describeCancelError(error)).not.toContain(error.message);
  });

  it("never returns an empty string, so callers can report unconditionally", () => {
    for (const input of [undefined, null, "", "   ", {}, new Error(""), 42]) {
      expect(describeCancelError(input).length).toBeGreaterThan(0);
    }
  });

  it("does NOT imply the order is gone when we do not know", () => {
    const msg = describeCancelError(undefined);
    // "Something went wrong" leaves the user's real question unanswered: is my
    // order still open? Say we cannot confirm, and tell them where to look.
    expect(msg.toLowerCase()).toContain("could not be confirmed");
    expect(msg.toLowerCase()).toContain("waiting orders");
  });
});

describe("single cancellation recovery", () => {
  it.each([
    ["invalid", "cancel_pending", R.blocked, /saved stop requests.*simple/i],
    ["invalid", "cancel_pending", R.otherTab, /another tab/i],
    ["invalid", "cancel_storage", R.full, /full.*simple/i],
    ["invalid", "cancel_storage", R.storage, /did not send.*storage/i],
    ["network", "cancel_storage", R.storageAfterSend, /could not be confirmed.*waiting/i],
    ["invalid", "cancel_coordination", "internal lock details", /browser.*tabs/i],
    ["config", "cancel_changed", R.changed, /could not be confirmed.*waiting.*saved stop requests.*simple/i],
    ["config", "cancel_storage", "failed to parse", /could not read.*could not be confirmed.*waiting.*saved stop requests.*simple/i],
  ] as const)("explains %s %s %s", (kind, reason, message, expected) => {
    expect(describeCancelError(new VenueError({ kind, reason, message }))).toMatch(expected);
  });

  it("asks the user to wait and check waiting orders before retrying a rate-limited cancel", () => {
    const error = refusal(429, { reason: "rate_limited", error: "private" }, "DELETE /v1/orders/61");
    expect(describeCancelError(error)).toMatch(/wait.*check.*waiting orders/i);
  });

  it.each(["rate_limited", "scope_expired", "wrong_account"])("keeps a 502 carrying %s uncertain", reason => {
    const error = refusal(502, { reason, error: "private" }, "DELETE /v1/orders/61");
    expect(describeCancelError(error)).toMatch(/could not be confirmed.*waiting orders/i);
    expect(describeCancelError(error)).not.toMatch(/private|refused|wrong wallet|time limit/i);
  });

  it.each([[408, "bad_request"], [409, "future_reason"], [401, "wrong_account"], [503, "bad_nonce"]] as const)(
    "keeps contradictory %s %s uncertain", (status, reason) => {
      const error = refusal(status, { reason, error: "private" }, "DELETE /v1/orders/61");
      expect(describeCancelError(error)).toMatch(/could not be confirmed/i);
    },
  );

  it("does not trust recovery labels received from a server", () => {
    expect(describeCancelError(refusal(502, { reason: "cancel_storage", error: R.storage }, "DELETE /v1/orders/61")))
      .toMatch(/could not be confirmed/i);
  });

  it("gives a next step for a missing order number", () => {
    const result = cancelEligibility({ market: "PDEX-2" });
    expect(result).toMatchObject({ canCancel: false, reason: expect.stringMatching(/number.*check/i) });
  });
});

it.each([
  new VenueError({ kind: "malformed", reason: "cancel_unknown", message: "DELETE /v1/orders" }),
  new VenueError({ kind: "network", reason: "cancel_storage", message: R.storageAfterSend }),
])("points to the saved stop check after an uncertain dispatch %s", error => {
  expect(describeCancelError(error)).toMatch(/could not be confirmed.*waiting.*saved stop requests.*simple/i);
});
