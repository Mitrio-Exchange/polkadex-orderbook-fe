// Sessions prove a registered proxy key without logging a signature, and authorise reads of its
// own account only (api.md §4).
import { u8aToHex } from "@polkadot/util";

import { sameAccount, ss58, type Binding } from "./codec";
import { VenueError, type VenueErrorKind } from "./errors";
import type { VenueRest } from "./rest";
import { signSession, type VenueKey } from "./signer";
import type { SessionGrant } from "./wire";

export type Session = SessionGrant;

// The gateway names its chain and venue in its unsigned challenge. Check again before
// each write, even if a cached session still serves reads after a deployment switches.
export async function checkedChallenge(rest: Pick<VenueRest, "challenge">, binding: Binding, address: string, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const issued = await rest.challenge(ss58(address), signal);
  signal?.throwIfAborted();
  if (issued.chain_genesis_hash !== u8aToHex(binding.genesisHash) || issued.venue_id !== binding.venueId) {
    throw new VenueError({
      kind: "config",
      endpoint: "POST /v1/auth/challenge",
      message:
        `the gateway settles on chain ${issued.chain_genesis_hash} as venue ${issued.venue_id}, ` +
        "not the VENUE_GENESIS_HASH and VENUE_ID this app was built with, so its challenge is not signed",
    });
  }
  return issued;
}

// api.md §4: sign only a challenge issued for this chain and this venue, and check who it was for.
export const openSession = async (
  rest: Pick<VenueRest, "challenge" | "session">,
  binding: Binding,
  proxy: VenueKey,
  signal?: AbortSignal
): Promise<Session> => {
  const issued = await checkedChallenge(rest, binding, proxy.address, signal);
  const signed = await signSession(binding, proxy, issued.challenge);
  signal?.throwIfAborted();
  const granted = await rest.session(signed, signal);
  signal?.throwIfAborted();
  if (!sameAccount(granted.proxy, proxy.address)) {
    const message = "the session was granted to another proxy";
    throw new VenueError({ kind: "malformed", endpoint: "POST /v1/auth/session", message });
  }
  return granted;
};

// api.md §4: a removed proxy, an expired scope or a wrong chain is refused again however often it is asked.
const FINAL = new Set<VenueErrorKind>(["unregistered_proxy", "scope_expired", "config"]);
const RENEW = new Set<VenueErrorKind>(["bad_token", "missing_token"]);

// Where a granted session outlives the keeper: the app keeps it per tab (core venue service).
export type SessionStore = {
  load: () => Session | null;
  save: (session: Session) => void;
  clear: () => void;
};

// One live token per proxy, reused until it nears expiry and opened once for concurrent callers.
export const sessionKeeper = (
  open: () => Promise<Session>,
  {
    now = Date.now,
    marginMs = 30_000,
    store,
  }: { now?: () => number; marginMs?: number; store?: SessionStore } = {}
) => {
  let current: Session | null = store?.load() ?? null;
  let pending: Promise<Session> | null = null;
  let final: VenueError | null = null;

  const drop = (): void => {
    current = null;
    store?.clear();
  };

  const settle = (error: unknown): never => {
    if (error instanceof VenueError && FINAL.has(error.kind)) {
      drop();
      final = error;
    }
    throw error;
  };

  const keep = (session: Session): Session => {
    current = session;
    store?.save(session);
    return session;
  };

  // A token a stream could not use is dropped before another is given (stream.ts).
  const token = async (refused?: string): Promise<string> => {
    if (final) throw final;
    if (refused !== undefined && current?.token === refused) drop();
    if (current && current.expires_at_ms - marginMs > now()) return current.token;
    pending ??= open()
      .then(keep, settle)
      .finally(() => {
        pending = null;
      });
    return (await pending).token;
  };

  // api.md §4: a token the gateway no longer knows earns one fresh session; nothing else is retried.
  const read = async <T>(use: (token: string) => Promise<T>): Promise<T> => {
    const used = await token();
    try {
      return await use(used);
    } catch (error) {
      if (!(error instanceof VenueError) || !RENEW.has(error.kind)) return settle(error);
      if (current?.token === used) drop();
      return use(await token()).catch(settle);
    }
  };

  // After the proxy is registered again on chain, so a final refusal stops being final.
  const reset = (): void => {
    drop();
    final = null;
  };

  // A bounded private reader can reuse this grant without starting a shared,
  // uncancellable session renewal. Missing/expired grants need its own session.
  const cachedToken = (): string | null =>
    !final && current && current.expires_at_ms - marginMs > now() ? current.token : null;
  return { token, read, reset, cachedToken };
};
