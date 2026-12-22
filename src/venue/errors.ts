// Every way a venue call fails, named as the gateway names it (api.md §2, §4, §13, §14).
import { toastTitle } from "@/lib/notify/toastTitle";

export type VenueErrorKind =
  // GatewayError::reason_name, api.md §2.
  | "order_entry_closed"
  | "venue_stopped"
  | "withdrawals_closed"
  | "too_many_open_orders"
  | "bad_signature"
  | "not_registered"
  | "proxy_not_registered"
  | "bad_nonce"
  | "no_such_order"
  | "bad_withdrawal"
  | "log_failed"
  | "entry_budget_reached"
  | "awaiting_recovery"
  | "out_of_scope_market"
  | "order_notional_exceeded"
  // AuthError and the challenge refusal, api.md §4.
  | "missing_token"
  | "bad_token"
  | "bad_challenge"
  | "unregistered_proxy"
  | "wrong_account"
  | "scope_expired"
  // A status with a sentence this client does not know, api.md §2.
  | "bad_request"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "too_large"
  | "rate_limited"
  | "unavailable"
  | "server"
  // api.md §5.1: logged, and refused by the core for a trading rule; the reason is its RejectReason.
  | "rejected"
  // This side of the wire: no answer, an answer that cannot be read, a request refused before
  // sending, a trading key that is locked, a setting that is missing or names another venue.
  | "network"
  | "malformed"
  | "invalid"
  | "locked"
  | "config";

export class VenueError extends Error {
  readonly kind: VenueErrorKind;
  readonly status: number | null;
  readonly endpoint: string | null;
  // api.md §13: the open-order cap a 429 names, so a screen can say how many may rest.
  readonly cap: number | null;
  // The venue's name for what it refused, for a screen that words it itself: the core's RejectReason
  // of a 202 (rejection), or a refusal's name (refusal). Null for a failure on this side of the wire.
  readonly reason: string | null;

  constructor(init: {
    kind: VenueErrorKind;
    message: string;
    status?: number | null;
    endpoint?: string | null;
    cap?: number | null;
    reason?: string | null;
  }) {
    super(init.message);
    this.name = "VenueError";
    this.kind = init.kind;
    this.status = init.status ?? null;
    this.endpoint = init.endpoint ?? null;
    this.cap = init.cap ?? null;
    this.reason = init.reason ?? null;
  }
}

// The opening words of each refusal the gateway writes (gateway/venue.rs, auth.rs, mod.rs).
const SENTENCES: [number, string, VenueErrorKind][] = [
  [503, "order entry is closed", "order_entry_closed"],
  [503, "this venue has stopped", "venue_stopped"],
  [503, "new withdrawals are closed", "withdrawals_closed"],
  [503, "the entry budget", "entry_budget_reached"],
  [503, "the chain revoked a snapshot", "awaiting_recovery"],
  [500, "the log could not be written", "log_failed"],
  [429, "this account already has", "too_many_open_orders"],
  [409, "the nonce must be greater", "bad_nonce"],
  [409, "the withdrawal is refused", "bad_withdrawal"],
  [404, "no order of that id", "no_such_order"],
  [403, "that main account has not registered", "not_registered"],
  [403, "that proxy is not registered", "proxy_not_registered"],
  [403, "that key is not a trading proxy", "unregistered_proxy"],
  [403, "this session is for another account", "wrong_account"],
  [403, "this key's scope has expired", "scope_expired"],
  [403, "this proxy's scope does not include", "out_of_scope_market"],
  [403, "the order's notional is over", "order_notional_exceeded"],
  [401, "the signature is not", "bad_signature"],
  [401, "this endpoint needs a session token", "missing_token"],
  [401, "the session token is unknown", "bad_token"],
  [401, "the challenge is unknown", "bad_challenge"],
];

const BY_STATUS: Record<number, VenueErrorKind> = {
  400: "bad_request",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  413: "too_large",
  429: "rate_limited",
  503: "unavailable",
};

// api.md §2: a gateway at 738a2c5 says only {"error": "..."}, so the status and the sentence decide the kind.
export const classify = (status: number, message: string): VenueErrorKind =>
  SENTENCES.find(([code, start]) => code === status && message.startsWith(start))?.[2] ??
  BY_STATUS[status] ??
  (status >= 500 ? "server" : "bad_request");

// Ruling 80: the names a refusal's body may carry that are kinds here, every kind the gateway names.
const NAMED = new Set<string>([...SENTENCES.map(([, , kind]) => kind), ...Object.values(BY_STATUS), "server"]);
const isNamed = (name: string | null): name is VenueErrorKind => name !== null && NAMED.has(name);

// A refusal carries the gateway's own sentence, verbatim (api.md §2), and from the next venue release
// its name (ruling 80), which is the kind when it is one; without a name the sentence decides both.
export const refusal = (status: number, body: unknown, endpoint: string): VenueError => {
  const { error: said, reason: name } = (body ?? {}) as { error?: unknown; reason?: unknown };
  const message = typeof said === "string" && said ? said : `the gateway answered ${status} with no reason`;
  const reason = typeof name === "string" && name ? name : null;
  const kind = isNamed(reason) ? reason : classify(status, message);
  // Only a matching gateway reason or documented legacy sentence can release
  // a signed request. A stray bad_nonce must never trigger a second write.
  const withdrawal = endpoint === "POST /v1/withdrawals";
  const cancel = endpoint === "DELETE /v1/orders" || endpoint.startsWith("DELETE /v1/orders/");
  if (cancel || withdrawal || (endpoint === "POST /v1/orders" && definiteOrderFailure(kind))) {
    const legacy = SENTENCES.find(([, start]) => message.startsWith(start));
    const matches = BY_STATUS[status] === kind || SENTENCES.some(([code, , type]) => code === status && type === kind);
    const consistent = !legacy || (legacy[0] === status && legacy[2] === kind);
    if (!consistent || !matches || (name === undefined ? !legacy : name !== kind))
      return new VenueError({ kind: "network", message, status, endpoint,
        reason: cancel ? "cancel_unknown" : withdrawal ? "withdrawal_pending" : "order_pending" });
  }
  const cap = kind === "too_many_open_orders" ? Number(/(\d+) orders resting/.exec(message)?.[1]) : NaN;
  const known = Number.isSafeInteger(cap) ? cap : null;
  return new VenueError({ kind, message, status, endpoint, cap: known, reason: reason ?? kind });
};

export const asVenueError = (error: unknown, kind: VenueErrorKind = "network"): VenueError =>
  error instanceof VenueError ? error : new VenueError({ kind, message: toastTitle(error, "no answer") });

// api.md §13: what clears by itself or with a fresh session; the rest needs another request or a person.
const TRANSIENT = new Set<VenueErrorKind>([
  "network",
  "rate_limited",
  "unavailable",
  "server",
  "log_failed",
  "order_entry_closed",
  "entry_budget_reached",
  "withdrawals_closed",
  "bad_token",
  "bad_challenge",
  // The trading key is locked: unlocking it, a user's act rather than the venue's, lets it through.
  "locked",
]);

export const isTransient = (error: unknown): boolean =>
  error instanceof VenueError && TRANSIENT.has(error.kind);

// Only known refusals or local validation establish that a new order was not accepted.
// Transport, malformed replies, log failures and future kinds remain uncertain.
const DEFINITE_ORDER_FAILURES = new Set([
  "rejected", "invalid", "locked", "config", "bad_nonce", "conflict", "bad_request",
  "bad_signature", "not_registered", "proxy_not_registered", "unregistered_proxy", "wrong_account",
  "missing_token", "bad_token", "bad_challenge", "unauthorized", "forbidden", "not_found", "too_large",
  "rate_limited", "too_many_open_orders", "out_of_scope_market", "order_notional_exceeded", "scope_expired",
  "order_entry_closed", "entry_budget_reached", "awaiting_recovery", "venue_stopped",
]);
export const definiteOrderFailure = (kind: string): boolean => DEFINITE_ORDER_FAILURES.has(kind);

export type EntryState = "open" | "paused" | "stopped";

// api.md §14: fatal is a stop only an operator clears; closed without it reopens by itself.
export const entryState = (health: { order_entry_open: boolean; fatal: boolean }): EntryState =>
  health.fatal ? "stopped" : health.order_entry_open ? "open" : "paused";

// api.md §5.1, §15: the core's RejectReason for a logged request, as a sentence a trader can act on.
const REJECTIONS: Record<string, string> = {
  MarketDisabled: "This market is not trading at the moment.",
  VenueHalted: "The venue is halted and takes no new orders.",
  UnknownMarket: "The venue does not list this market.",
  ZeroPrice: "Enter a price above zero.",
  PriceNotOnTick: "The price must be a multiple of this market's price step.",
  ZeroQty: "Enter an amount above zero.",
  QtyNotOnLot: "The amount must be a whole number of this market's lots.",
  BelowMinNotional: "The order is below this market's minimum value.",
  InsufficientFunds: "Your trading balance does not cover this order.",
  PostOnlyWouldCross: "A post-only order would have traded at once, so it was not placed.",
  FillOrKillUnfillable: "A fill-or-kill order could not be filled in full, so nothing traded.",
  AlreadyExpired: "The order had expired before it reached the book.",
  ProxyExpired: "Your trading key's permission has expired.",
  DailyNotionalExceeded: "The order would take your trading key over its daily limit.",
  OutOfScopeMarket: "Your trading key may not trade this market.",
  OrderNotionalExceeded: "The order is over your trading key's single-order limit.",
  NotRegistered: "Your account is not registered with the venue.",
  ProxyNotRegistered: "This trading key is not registered for your account.",
  OrderNotFound: "That order is no longer in the book.",
  NotOrderOwner: "That order is not yours.",
  ZeroAmount: "Enter an amount above zero.",
};

export const rejectionText = (reason: string): string =>
  REJECTIONS[reason] ?? `The venue refused it: ${reason}.`;

export const rejection = (reason: string, endpoint: string): VenueError =>
  new VenueError({ kind: "rejected", status: 202, endpoint, message: rejectionText(reason), reason });

// Pallet spec §18.14 ruling 82: why the chain refuses the forced exit, by the pallet's error name, in
// the order it checks them; exitGate (exitGate.ts) lists those that stand and the block the exit
// opens at. DisputePending also holds a slow-lane claim while a dispute could revoke its snapshot.
export const EXIT_REFUSALS = {
  NotHalted: "The venue is running. Withdraw as usual instead.",
  ExitTooSoon: "The exit opens a set number of blocks after the venue halts.",
  ExitNotOpen: "The exit cannot use the latest snapshot. After a recovery, claim from it instead.",
  DisputeWindowOpen: "The exit opens once the latest snapshot can no longer be disputed.",
  DisputePending: "A dispute is open. Governance has to resolve it first.",
} as const;

export type ExitRefusal = keyof typeof EXIT_REFUSALS;

// The words for a refusal by its name, from exitGate or from a failed exit or claim on chain; a name
// not here is said as it is, never hidden.
export const exitRefusalText = (name: string): string =>
  Object.prototype.hasOwnProperty.call(EXIT_REFUSALS, name)
    ? EXIT_REFUSALS[name as ExitRefusal]
    : `The chain refused it: ${name}.`;
