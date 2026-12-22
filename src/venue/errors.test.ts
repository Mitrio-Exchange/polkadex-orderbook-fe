import { describe, expect, it } from "vitest";

import {
  EXIT_REFUSALS,
  VenueError,
  asVenueError,
  classify,
  entryState,
  exitRefusalText,
  isTransient,
  refusal,
  rejection,
  rejectionText,
  type VenueErrorKind,
} from "./errors";

/*
 * Every refusal sentence the gateway writes, copied from its source (gateway/venue.rs GatewayError
 * and auth.rs AuthError Display, and the literals in gateway/mod.rs), with the status it is served
 * with. A sentence this client does not recognise must still land on a kind, never on undefined.
 */
const REAL: [number, string, VenueErrorKind][] = [
  [503, "order entry is closed: the last snapshot has not been accepted and the venue takes no new risk until it is. Reads and cancels still work.", "order_entry_closed"],
  [503, "this venue has stopped: the engine saw something it cannot account for and an operator must resolve it. Reads and withdrawal proofs still work.", "venue_stopped"],
  [503, "new withdrawals are closed: the venue cannot commit a snapshot, so it takes no new debit. Withdrawals already in accepted snapshots stay claimable on chain. Reads and withdrawal proofs still work.", "withdrawals_closed"],
  [503, "the entry budget of this snapshot interval is reached: new orders and withdrawals reopen at the next marker. Cancels and reads still work.", "entry_budget_reached"],
  [503, "the chain revoked a snapshot and this venue waits for governance's recovery snapshot: new orders and withdrawals are closed until it arrives. Cancels and reads still work.", "awaiting_recovery"],
  [429, "this account already has 500 orders resting, which is the cap", "too_many_open_orders"],
  [401, "the signature is not the named signer's over this request", "bad_signature"],
  [401, "the signature is not that key's", "bad_signature"],
  [403, "that main account has not registered with the settlement pallet", "not_registered"],
  [403, "that proxy is not registered under that main account on chain", "proxy_not_registered"],
  [409, "the nonce must be greater than the last one this account used", "bad_nonce"],
  [404, "no order of that id is resting in the book for this account. A cancel of an order that is not there is refused here and never becomes a log entry.", "no_such_order"],
  [409, "the withdrawal is refused: ZeroAmount", "bad_withdrawal"],
  [500, "the log could not be written: No space left on device", "log_failed"],
  [403, "this proxy's scope does not include that market", "out_of_scope_market"],
  [403, "the order's notional is over this proxy's single-order cap", "order_notional_exceeded"],
  [401, "this endpoint needs a session token", "missing_token"],
  [401, "the session token is unknown or has expired", "bad_token"],
  [401, "the challenge is unknown or has expired", "bad_challenge"],
  [403, "that key is not a trading proxy of any registered account", "unregistered_proxy"],
  [403, "this session is for another account", "wrong_account"],
  [403, "this key's scope has expired", "scope_expired"],
  [429, "too many requests from this address", "rate_limited"],
  [429, "too many requests for this key", "rate_limited"],
  [429, "too many challenges from this address", "rate_limited"],
  [413, "the body may be at most 16384 bytes", "too_large"],
  [404, "no such market", "not_found"],
  [404, "no such withdrawal in a proposed snapshot", "not_found"],
  [400, "the body is not what this endpoint takes: missing field `nonce`", "bad_request"],
  [503, "this gateway is serving as many streams as it will", "unavailable"],
  [403, "this origin may not open a stream on this venue", "forbidden"],
];

describe("classify (api.md §2, §13)", () => {
  it.each(REAL)("%i %s", (status, message, kind) => {
    expect(classify(status, message)).toBe(kind);
  });

  it("falls back on the status when the sentence is new, and on server or bad_request beyond that", () => {
    expect(classify(503, "a sentence from a later build")).toBe("unavailable");
    expect(classify(409, "a sentence from a later build")).toBe("conflict");
    expect(classify(502, "")).toBe("server");
    expect(classify(418, "")).toBe("bad_request");
  });

  it("does not take a sentence served with another status for its kind", () => {
    expect(classify(400, "the nonce must be greater than the last one this account used")).toBe("bad_request");
  });
});

describe("refusal", () => {
  it("keeps the gateway's sentence verbatim and says where it came from", () => {
    const [status, message] = REAL[0];
    const error = refusal(status, { error: message }, "POST /v1/orders");
    expect(error).toBeInstanceOf(VenueError);
    expect(error).toMatchObject({ kind: "order_entry_closed", status: 503, endpoint: "POST /v1/orders", message });
  });

  it("reads the open-order cap out of a 429, and only out of that one", () => {
    expect(refusal(429, { error: "this account already has 500 orders resting, which is the cap" }, "x").cap).toBe(500);
    expect(refusal(429, { error: "too many requests for this key" }, "x").cap).toBeNull();
  });

  it("says the status when the body carries no reason, rather than an empty message", () => {
    for (const body of [undefined, null, "<html>", { error: "" }, { error: 7 }]) {
      const error = refusal(502, body, "GET /v1/markets");
      expect(error.message).toBe("the gateway answered 502 with no reason");
      expect(error.kind).toBe("server");
    }
  });
});

// Ruling 80: every name a gateway puts on a refusal is one VenueErrorKind lists; the rest are named
// on this side of the wire, or by the core, and a gateway's body never sets them.
const GATEWAY_NAMES = [
  "order_entry_closed", "venue_stopped", "withdrawals_closed", "too_many_open_orders", "bad_signature",
  "not_registered", "proxy_not_registered", "bad_nonce", "no_such_order", "bad_withdrawal", "log_failed",
  "entry_budget_reached", "awaiting_recovery", "out_of_scope_market", "order_notional_exceeded",
  "missing_token", "bad_token", "bad_challenge", "unregistered_proxy", "wrong_account", "scope_expired",
  "bad_request", "unauthorized", "forbidden", "not_found", "conflict", "too_large", "rate_limited",
  "unavailable", "server",
] as const satisfies readonly VenueErrorKind[];
const LOCAL_NAMES = ["rejected", "network", "malformed", "invalid", "locked", "config"] as const satisfies readonly VenueErrorKind[];
// Compile time: a kind added to VenueErrorKind must be placed in one list or the other.
const placed: Exclude<VenueErrorKind, (typeof GATEWAY_NAMES)[number] | (typeof LOCAL_NAMES)[number]> extends never
  ? true
  : false = true;

describe("refusal names (ruling 80)", () => {
  it("keeps the name a refusal carries, and takes it for the kind, over the sentence", () => {
    const message = "the nonce must be greater than the last one this account used";
    const error = refusal(409, { error: message, reason: "bad_nonce" }, "POST /v1/orders");
    expect(error).toMatchObject({ kind: "bad_nonce", reason: "bad_nonce", status: 409, message, endpoint: "POST /v1/orders" });
    const reworded = refusal(409, { error: "a sentence from a later build", reason: "bad_nonce" }, "x");
    expect(reworded).toMatchObject({ kind: "bad_nonce", reason: "bad_nonce" });
  });

  it("takes every name the gateway gives for its kind, and none of this side's", () => {
    expect(placed).toBe(true);
    for (const name of GATEWAY_NAMES) {
      expect(refusal(400, { error: "a sentence from a later build", reason: name }, "x")).toMatchObject({ kind: name, reason: name });
    }
    for (const name of LOCAL_NAMES) {
      expect(refusal(503, { error: "a sentence from a later build", reason: name }, "x")).toMatchObject({ kind: "unavailable", reason: name });
    }
  });

  it("keeps a name it has no kind for, the status and sentence deciding the kind", () => {
    const error = refusal(409, { error: "that proxy is registered already", reason: "proxy_registered" }, "x");
    expect(error).toMatchObject({ kind: "conflict", reason: "proxy_registered" });
    expect(refusal(429, { error: "this account already has 500 orders resting, which is the cap", reason: "too_many_open_orders" }, "x").cap).toBe(500);
  });

  it("names a refusal without a name by its sentence, as an older gateway sends it", () => {
    for (const [status, message, kind] of REAL) {
      expect(refusal(status, { error: message }, "x")).toMatchObject({ kind, reason: kind });
    }
    for (const reason of ["", 7, null, ["bad_nonce"]]) {
      expect(refusal(409, { error: "a sentence from a later build", reason }, "x")).toMatchObject({ kind: "conflict", reason: "conflict" });
    }
    expect(refusal(502, undefined, "x")).toMatchObject({ kind: "server", reason: "server" });
  });

  it("has no name for a failure on this side of the wire", () => {
    expect(new VenueError({ kind: "network", message: "Failed to fetch" }).reason).toBeNull();
    expect(asVenueError(new TypeError("Failed to fetch")).reason).toBeNull();
  });
});

describe("what clears by itself (api.md §13)", () => {
  const of = (kind: VenueErrorKind) => new VenueError({ kind, message: kind });

  it("the floor, the budget, a busy gateway and a lost connection do; a stop and a bad signature do not", () => {
    for (const kind of ["order_entry_closed", "entry_budget_reached", "rate_limited", "unavailable", "network", "bad_token"] as const) {
      expect(isTransient(of(kind))).toBe(true);
    }
    for (const kind of ["venue_stopped", "awaiting_recovery", "bad_signature", "bad_nonce", "malformed", "config"] as const) {
      expect(isTransient(of(kind))).toBe(false);
    }
    expect(isTransient(new Error("plain"))).toBe(false);
  });

  it("a locked trading key clears when its owner unlocks it; a core rejection does not clear", () => {
    expect(isTransient(of("locked"))).toBe(true);
    expect(isTransient(of("rejected"))).toBe(false);
  });

  it("asVenueError keeps a VenueError and names anything else as a lost answer", () => {
    const own = of("bad_nonce");
    expect(asVenueError(own)).toBe(own);
    expect(asVenueError(new TypeError("Failed to fetch"))).toMatchObject({ kind: "network", message: "Failed to fetch" });
    expect(asVenueError(undefined).message).toBe("no answer");
  });
});

describe("entryState (api.md §14)", () => {
  it("has three states, and fatal wins over everything", () => {
    expect(entryState({ order_entry_open: true, fatal: false })).toBe("open");
    expect(entryState({ order_entry_open: false, fatal: false })).toBe("paused");
    expect(entryState({ order_entry_open: false, fatal: true })).toBe("stopped");
    expect(entryState({ order_entry_open: true, fatal: true })).toBe("stopped");
  });
});

describe("rejection (api.md §5.1)", () => {
  it("says a logged refusal in words a trader can act on, and keeps it a 202 of its endpoint", () => {
    const error = rejection("InsufficientFunds", "POST /v1/orders");
    expect(error).toMatchObject({ kind: "rejected", status: 202, endpoint: "POST /v1/orders" });
    expect(error.message).toBe("Your trading balance does not cover this order.");
    expect(rejectionText("PriceNotOnTick")).toMatch(/price step/);
  });

  it("names a reason it has no words for rather than hiding it", () => {
    expect(rejection("Overflow", "DELETE /v1/orders").message).toBe("The venue refused it: Overflow.");
  });

  it("keeps the core's RejectReason name beside the sentence, for a screen that words it itself", () => {
    expect(rejection("InsufficientFunds", "POST /v1/orders")).toMatchObject({ kind: "rejected", reason: "InsufficientFunds" });
    expect(rejection("Overflow", "DELETE /v1/orders").reason).toBe("Overflow");
  });
});

describe("exit refusals (pallet spec §18.14 ruling 82)", () => {
  it("words each refusal the exit meets before its leaf is checked, in the pallet's order", () => {
    expect(Object.keys(EXIT_REFUSALS)).toEqual(["NotHalted", "ExitTooSoon", "ExitNotOpen", "DisputeWindowOpen", "DisputePending"]);
    for (const name of ["ExitTooSoon", "DisputeWindowOpen", "DisputePending"] as const) {
      expect(exitRefusalText(name)).toBe(EXIT_REFUSALS[name]);
    }
  });

  it("says a name it has no words for rather than hiding it, inherited names included", () => {
    expect(exitRefusalText("BadLedgerProof")).toBe("The chain refused it: BadLedgerProof.");
    expect(exitRefusalText("toString")).toBe("The chain refused it: toString.");
  });

  it("speaks to the user: sentences of at most 15 words and no names from the code", () => {
    const CODE = /[a-z][A-Z]|_/;
    // The probe finds what it looks for (engineering rule 12).
    expect("ExitTooSoon").toMatch(CODE);
    expect("slow_lane_opens_at").toMatch(CODE);
    for (const text of Object.values(EXIT_REFUSALS)) {
      expect(text).not.toMatch(CODE);
      for (const sentence of text.split(/(?<=\.)\s+/)) expect(sentence.split(/\s+/).length).toBeLessThanOrEqual(15);
    }
  });
});

it.each(["DELETE /v1/orders", "DELETE /v1/orders/61"])("identifies an uncertain cancellation on %s", endpoint => {
  expect(refusal(409, { reason: "bad_nonce", error: "the withdrawal is refused" }, endpoint))
    .toMatchObject({ kind: "network", reason: "cancel_unknown", status: 409, endpoint });
});
