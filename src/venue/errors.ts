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
  // This side of the wire: no answer, an answer that cannot be read, a request refused before
  // sending, a setting that is missing or names another venue.
  | "network"
  | "malformed"
  | "invalid"
  | "config";

export class VenueError extends Error {
  readonly kind: VenueErrorKind;
  readonly status: number | null;
  readonly endpoint: string | null;
  // api.md §13: the open-order cap a 429 names, so a screen can say how many may rest.
  readonly cap: number | null;

  constructor(init: {
    kind: VenueErrorKind;
    message: string;
    status?: number | null;
    endpoint?: string | null;
    cap?: number | null;
  }) {
    super(init.message);
    this.name = "VenueError";
    this.kind = init.kind;
    this.status = init.status ?? null;
    this.endpoint = init.endpoint ?? null;
    this.cap = init.cap ?? null;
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

// api.md §2: the body says only {"error": "..."}, so the status and the sentence decide the kind.
export const classify = (status: number, message: string): VenueErrorKind =>
  SENTENCES.find(([code, start]) => code === status && message.startsWith(start))?.[2] ??
  BY_STATUS[status] ??
  (status >= 500 ? "server" : "bad_request");

// A refusal carries the gateway's own sentence, verbatim (api.md §2).
export const refusal = (status: number, body: unknown, endpoint: string): VenueError => {
  const said = (body as { error?: unknown } | null)?.error;
  const message = typeof said === "string" && said ? said : `the gateway answered ${status} with no reason`;
  const kind = classify(status, message);
  const cap = kind === "too_many_open_orders" ? Number(/(\d+) orders resting/.exec(message)?.[1]) : NaN;
  return new VenueError({ kind, message, status, endpoint, cap: Number.isSafeInteger(cap) ? cap : null });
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
]);

export const isTransient = (error: unknown): boolean =>
  error instanceof VenueError && TRANSIENT.has(error.kind);

export type EntryState = "open" | "paused" | "stopped";

// api.md §14: fatal is a stop only an operator clears; closed without it reopens by itself.
export const entryState = (health: { order_entry_open: boolean; fatal: boolean }): EntryState =>
  health.fatal ? "stopped" : health.order_entry_open ? "open" : "paused";
