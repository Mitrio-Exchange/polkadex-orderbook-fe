import { expect, it } from "vitest";
import { deviceFailureProblem, canEditDeviceFailure } from "./deviceProblem";
import { rejection, refusal } from "@/venue/errors";
import { failureOf } from "@orderbook/core/utils/orderbookService/venue/service";

it.each([
  ["ProxyExpired", "expired"], ["ProxyNotRegistered", "unlinked"], ["NotRegistered", "unregistered"],
  ["OutOfScopeMarket", "pair"], ["OrderNotionalExceeded", "perTrade"], ["DailyNotionalExceeded", "window"],
])("uses the core's %s name even if the sentence changes", (reason, problem) => {
  const failure = failureOf(rejection(reason, "POST /v1/orders"));
  expect(deviceFailureProblem({ ...failure, message: "changed words" })).toBe(problem);
});
it.each([
  [403, "this key's scope has expired", "expired"],
  [403, "this proxy's scope does not include that market", "pair"],
  [403, "the order's notional is over the proxy's cap", "perTrade"],
  [403, "that proxy is not registered", "unlinked"],
  [403, "this session is for another account", "wrongWallet"],
])("understands the reviewed backend's status and error-only body: %s %s", (status, error, problem) => {
  // mitra-venue gateway/venue.rs error display and mod.rs json_error.
  expect(deviceFailureProblem(failureOf(refusal(status, { error }, "POST /v1/orders")))).toBe(problem);
});
it("prefers named gateway refusals and keeps unknown or uncertain failures out of device advice", () => {
  expect(deviceFailureProblem(failureOf(refusal(403, { reason: "order_notional_exceeded", error: "new words" }, "/v1/orders")))).toBe("perTrade");
  for (const kind of ["network", "malformed", "server", "unknown"]) {
    expect(deviceFailureProblem({ kind, reason: "ProxyExpired", message: "permission has expired" })).toBeNull();
  }
  expect(deviceFailureProblem({ kind: "rejected", reason: "FutureLimit", message: "limit expired" })).toBeNull();
  expect(deviceFailureProblem({ kind: "rejected", message: "permission has expired" })).toBeNull();
});
it("offers edits for size or temporary access problems, without pretending expiry or pair changes need a smaller amount", () => {
  for (const issue of ["perTrade", "window", "locked", "access"] as const) expect(canEditDeviceFailure(issue)).toBe(true);
  for (const issue of ["expired", "pair", "unlinked", "unregistered", "wrongWallet"] as const) expect(canEditDeviceFailure(issue)).toBe(false);
});
