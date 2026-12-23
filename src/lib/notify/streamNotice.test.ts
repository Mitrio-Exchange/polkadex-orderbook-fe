import { FUNDS } from "@/copy/funds";
import { SHELL } from "@/copy/shell";
import { keyElsewhereMessage } from "@/lib/account/backup";
import { otherAccountMessage, tradingKeyMessage } from "@/lib/account/signingGate";
import { VenueError, type VenueErrorKind } from "@/venue/errors";
import { streamNotice } from "./streamNotice";

// The venue's own words name keys, proxies and endpoints. None of them is for a screen.
const raw = "proxy 5F3sa2TJ is not registered for this account at /v1/stream";
const notice = (kind: VenueErrorKind, message = raw) => streamNotice(new VenueError({ kind, message }));

it.each([
  ["no key is chosen", tradingKeyMessage()],
  ["the key is in another browser", keyElsewhereMessage()],
  ["the key belongs to another wallet", otherAccountMessage()],
])("keeps the app's own remedy when %s", (_what, text) => expect(notice("invalid", text)).toBe(text));

it("does not say updates stopped when only one balance reading was bad", () => {
  expect(notice("unavailable", FUNDS.failedBalances)).toBe(FUNDS.failedBalances);
});

it.each<VenueErrorKind>(["not_registered", "proxy_not_registered", "unregistered_proxy", "wrong_account", "scope_expired"])(
  "sends a person to this device after %s", (kind) => expect(notice(kind)).toBe(SHELL.updatesNeedDevice));

it.each<VenueErrorKind>(["invalid", "config", "malformed", "forbidden", "server", "unavailable"])(
  "never shows the venue's words after %s", (kind) => expect(notice(kind)).toBe(SHELL.updatesStopped));
