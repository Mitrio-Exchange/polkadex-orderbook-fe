import { DEVICE_SETUP as T } from "@/copy/deviceSetup";
import { VenueError } from "@/venue/errors";
import { SetupRetry } from "./setupOutcome";
import { setupFailure } from "./setupFailure";

const venue = (kind: "invalid" | "network" | "locked" | "rate_limited" | "server" | "config", reason?: string) =>
  new VenueError({ kind, reason, message: "raw words from the exchange" });

describe("setupFailure", () => {
  it.each([
    ["setup_storage", T.storage], ["setup_other_tab", T.otherTab], ["setup_no_locks", T.noLocks],
    ["setup_store_unavailable", T.keyStoreUnavailable], ["setup_wallet_missing", T.walletMissing], ["setup_restore_key", T.restoreKey],
    ["setup_review_first", T.reviewFirst],
  ])("names the fix for %s, which stopped before anything was sent", (reason, text) => {
    expect(setupFailure(venue("locked", reason))).toEqual({ text, uncertain: false });
  });

  it("asks for a check of the linked devices when the saved setup cannot be read", () => {
    expect(setupFailure(venue("locked", "setup_unreadable"))).toEqual({ text: T.savedUnreadable, uncertain: true });
  });

  it.each([["rate_limited", T.errors.rate_limited], ["config", T.errors.config], ["invalid", T.errors.invalid]] as const)(
    "words a refusal by its kind: %s", (kind, text) => {
      expect(setupFailure(venue(kind))).toEqual({ text, uncertain: false });
    });

  it("prefers the reason to the kind", () => {
    expect(setupFailure(venue("invalid", "wallet_declined")).text).toBe(T.errors.wallet_declined);
  });

  it("stops at a key whose access differs on the network", () => {
    expect(setupFailure(venue("invalid", "setup_mismatch"))).toEqual({ text: T.errors.setup_mismatch, uncertain: false });
  });

  it("words a checked retry by its own reason", () => {
    expect(setupFailure(new SetupRetry("setup_deposit"))).toEqual({ text: T.errors.setup_deposit, uncertain: false });
  });

  it.each([
    ["an answer that may mean the key is already there", venue("invalid", "proxy_registered")],
    ["a request already used", venue("invalid", "authorisation_used")],
    ["a pending check", venue("network", "setup_pending")],
    ["a lost connection", venue("network")],
    ["a wallet or node error", new Error("1010: Invalid Transaction")],
    ["a name every object has", venue("invalid", "toString")],
    ["nothing at all", undefined],
  ])("keeps the result unknown after %s", (_what, error) => {
    expect(setupFailure(error)).toEqual({ text: T.pending, uncertain: true });
  });
});
