export type LocalDeviceProblem = "connect" | "chooseKey" | "missingKey";
export type DeviceProblem = LocalDeviceProblem | "expired" | "unlinked" | "unregistered" | "pair"
  | "perTrade" | "window" | "wrongWallet" | "locked" | "access";

const CORE: Record<string, DeviceProblem> = {
  ProxyExpired: "expired", ProxyNotRegistered: "unlinked", NotRegistered: "unregistered",
  OutOfScopeMarket: "pair", OrderNotionalExceeded: "perTrade", DailyNotionalExceeded: "window",
};
const GATEWAY: Record<string, DeviceProblem> = {
  scope_expired: "expired", proxy_not_registered: "unlinked", unregistered_proxy: "unlinked",
  not_registered: "unregistered", out_of_scope_market: "pair", order_notional_exceeded: "perTrade",
  wrong_account: "wrongWallet", locked: "locked", bad_signature: "access", bad_token: "access",
  missing_token: "access", bad_challenge: "access", unauthorized: "access", forbidden: "access",
};
const own = (map: Record<string, DeviceProblem>, key: string): DeviceProblem | null =>
  Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;

/** Only a named, definite refusal supports device-specific advice. A transport
 * failure carrying the same text does not establish what happened to an order.
 */
export const deviceFailureProblem = (failure: { kind: string; reason?: string | null; message?: string }): DeviceProblem | null =>
  failure.kind === "rejected" ? own(CORE, failure.reason ?? "") : own(GATEWAY, failure.kind);

export const canEditDeviceFailure = (issue: DeviceProblem): boolean =>
  ["perTrade", "window", "locked", "access"].includes(issue);
