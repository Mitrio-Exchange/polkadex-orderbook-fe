import { DEVICE_SETUP as T } from "@/copy/deviceSetup";

const own = (map: object, name: string) => Object.prototype.hasOwnProperty.call(map, name);

/** Failures on this side, before anything was sent. Each names its own fix. */
const LOCAL = {
  setup_storage: T.storage, setup_other_tab: T.otherTab, setup_no_locks: T.noLocks,
  setup_store_unavailable: T.keyStoreUnavailable, setup_wallet_missing: T.walletMissing, setup_restore_key: T.restoreKey,
  setup_review_first: T.reviewFirst,
};

/** Refusals that may mean an earlier request went through. */
const MAYBE_DONE = ["proxy_registered", "authorisation_used"];

/**
 * What to say when setting up a device fails, and whether the result is still unknown.
 *
 * Only words from the deck. A wallet, node or exchange message can name keys, endpoints and
 * runtime errors, so one this app does not know leaves the result unknown.
 */
export const setupFailure = (error: unknown): { text: string; uncertain: boolean } => {
  const failure = error as { kind?: string; reason?: string | null } | null | undefined;
  const name = failure?.reason ?? failure?.kind ?? "unknown";
  if (name === "setup_unreadable") return { text: T.savedUnreadable, uncertain: true };
  if (own(LOCAL, name)) return { text: LOCAL[name as keyof typeof LOCAL], uncertain: false };
  if (!own(T.errors, name) || MAYBE_DONE.includes(name)) return { text: T.pending, uncertain: true };
  return { text: T.errors[name as keyof typeof T.errors], uncertain: false };
};
