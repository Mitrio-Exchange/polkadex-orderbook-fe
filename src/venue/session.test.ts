// @vitest-environment node
// Node, not jsdom: under jsdom util-crypto computes SS58 checksums wrongly (two Uint8Array realms).
import { Keyring } from "@polkadot/keyring";
import { hexToU8a } from "@polkadot/util";
import { cryptoWaitReady, sr25519Verify } from "@polkadot/util-crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { DOMAIN, signingMessage, ss58, toBinding } from "./codec";
import { VenueError } from "./errors";
import { openSession, sessionKeeper, type Session } from "./session";
import { keyFromPair, type SessionBody, type VenueKey } from "./signer";

const G = `0x${"5a".repeat(32)}`;
const BINDING = toBinding(G, 3);
const CHALLENGE = `0x${"07".repeat(32)}`;
const MAIN = "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";

let proxy: VenueKey;
let publicKey: Uint8Array;
beforeAll(async () => {
  await cryptoWaitReady();
  const pair = new Keyring({ type: "sr25519" }).addFromUri("//Bob//proxy");
  proxy = keyFromPair(pair);
  publicKey = pair.publicKey;
});

// api.md §4: the challenge reply names the chain and the venue; the session reply names the proxy.
const gateway = (issued: Partial<{ chain_genesis_hash: string; venue_id: number }> = {}, grantedTo?: string) => ({
  challenge: vi.fn(async (_proxy: string) => ({
    challenge: CHALLENGE,
    expires_at_ms: 1_000,
    chain_genesis_hash: G,
    venue_id: 3,
    ...issued,
  })),
  session: vi.fn(async (body: SessionBody) => ({
    token: `0x${"ab".repeat(32)}`,
    main: MAIN,
    proxy: grantedTo ?? body.proxy,
    expires_at_ms: 600_000,
  })),
});

describe("openSession (api.md §4)", () => {
  it("does not sign a challenge that arrives after cancellation", async () => {
    const rest = gateway(); const stop = new AbortController(); const original = rest.challenge;
    rest.challenge = vi.fn(async (address: string) => { const result = await original(address); stop.abort(); return result; });
    const sign = vi.spyOn(proxy, "sign");
    await expect(openSession(rest, BINDING, proxy, stop.signal)).rejects.toThrow();
    expect(sign).not.toHaveBeenCalled(); expect(rest.session).not.toHaveBeenCalled(); sign.mockRestore();
  });
  it("signs the challenge for this chain and venue, and the gateway can check it", async () => {
    const rest = gateway();
    const session = await openSession(rest, BINDING, proxy);
    expect(session.main).toBe(MAIN);
    const body = rest.session.mock.calls[0][0];
    expect(body.challenge).toBe(CHALLENGE);
    expect(sr25519Verify(signingMessage(DOMAIN.session, BINDING, hexToU8a(CHALLENGE)), body.signature, publicKey)).toBe(true);
  });

  it("refuses to sign a challenge from another chain or another venue", async () => {
    for (const issued of [{ chain_genesis_hash: `0x${"5b".repeat(32)}` }, { venue_id: 4 }]) {
      const rest = gateway(issued);
      const sign = vi.spyOn(proxy, "sign");
      await expect(openSession(rest, BINDING, proxy)).rejects.toMatchObject({ kind: "config" });
      expect(sign).not.toHaveBeenCalled();
      expect(rest.session).not.toHaveBeenCalled();
      sign.mockRestore();
    }
  });

  it("refuses a session granted to another proxy", async () => {
    const rest = gateway({}, ss58(`0x${"01".repeat(32)}`));
    await expect(openSession(rest, BINDING, proxy)).rejects.toMatchObject({ kind: "malformed" });
  });
});

const session = (n: number, expires = 100_000): Session => ({
  token: `0x${String(n).padStart(2, "0").repeat(32)}`,
  main: MAIN,
  proxy: MAIN,
  expires_at_ms: expires,
});
const refused = (kind: "bad_token" | "unregistered_proxy" | "rate_limited") => new VenueError({ kind, message: kind });

describe("sessionKeeper (api.md §4)", () => {
  it("exposes only a current cached token without opening or renewing a session", async () => {
    let now = 0; const open = vi.fn(async () => session(1));
    const keeper = sessionKeeper(open, { now: () => now });
    expect(keeper.cachedToken()).toBeNull(); expect(open).not.toHaveBeenCalled();
    await keeper.token(); expect(keeper.cachedToken()).toBe(session(1).token);
    now = session(1).expires_at_ms; expect(keeper.cachedToken()).toBeNull(); expect(open).toHaveBeenCalledTimes(1);
    keeper.reset(); expect(keeper.cachedToken()).toBeNull();
  });
  it("reuses one token until it nears expiry, then opens another", async () => {
    let now = 0;
    const open = vi.fn().mockResolvedValueOnce(session(1)).mockResolvedValueOnce(session(2, 200_000));
    const keeper = sessionKeeper(open, { now: () => now, marginMs: 30_000 });
    expect(await keeper.token()).toBe(session(1).token);
    now = 69_999;
    expect(await keeper.token()).toBe(session(1).token);
    now = 70_000;
    expect(await keeper.token()).toBe(session(2).token);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("replaces a token a stream could not use, and only that one", async () => {
    const open = vi.fn().mockResolvedValueOnce(session(1)).mockResolvedValueOnce(session(2));
    const keeper = sessionKeeper(open, { now: () => 0 });
    expect(await keeper.token()).toBe(session(1).token);
    // A refusal naming a token that is no longer the current one changes nothing.
    expect(await keeper.token(session(9).token)).toBe(session(1).token);
    expect(await keeper.token(session(1).token)).toBe(session(2).token);
    expect(await keeper.token()).toBe(session(2).token);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("starts from a stored session, keeps every new one, and drops one the gateway refuses", async () => {
    const stored: Session[] = [];
    const store = {
      load: vi.fn(() => session(1)),
      save: vi.fn((s: Session) => void stored.push(s)),
      clear: vi.fn(),
    };
    const open = vi.fn().mockResolvedValue(session(2));
    const keeper = sessionKeeper(open, { now: () => 0, store });
    // A reload: the stored token is used without asking the key for a new session.
    expect(await keeper.token()).toBe(session(1).token);
    expect(open).not.toHaveBeenCalled();
    // The gateway no longer knows it: it goes from the store, and the new one is kept.
    expect(await keeper.read(vi.fn().mockRejectedValueOnce(refused("bad_token")).mockResolvedValueOnce("read"))).toBe("read");
    expect(store.clear).toHaveBeenCalledTimes(1);
    expect(stored).toEqual([session(2)]);
  });

  it("does not use a stored session that has expired", async () => {
    const store = { load: () => session(1, 10_000), save: vi.fn(), clear: vi.fn() };
    const open = vi.fn().mockResolvedValue(session(2));
    const keeper = sessionKeeper(open, { now: () => 0, marginMs: 30_000, store });
    expect(await keeper.token()).toBe(session(2).token);
    expect(store.save).toHaveBeenCalledWith(session(2));
  });

  it("empties the store on a final refusal and on reset", async () => {
    const store = { load: () => null, save: vi.fn(), clear: vi.fn() };
    const keeper = sessionKeeper(vi.fn().mockResolvedValue(session(1)), { now: () => 0, store });
    await expect(keeper.read(vi.fn().mockRejectedValue(refused("unregistered_proxy")))).rejects.toMatchObject({
      kind: "unregistered_proxy",
    });
    expect(store.clear).toHaveBeenCalledTimes(1);
    keeper.reset();
    expect(store.clear).toHaveBeenCalledTimes(2);
  });

  it("opens once for callers that ask at the same time", async () => {
    const open = vi.fn().mockResolvedValue(session(1));
    const keeper = sessionKeeper(open, { now: () => 0 });
    const tokens = await Promise.all([keeper.token(), keeper.token(), keeper.token()]);
    expect(new Set(tokens).size).toBe(1);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("renews once when a read finds the token unknown, and not twice", async () => {
    const open = vi.fn().mockResolvedValueOnce(session(1)).mockResolvedValueOnce(session(2)).mockResolvedValueOnce(session(3));
    const keeper = sessionKeeper(open, { now: () => 0 });
    const use = vi.fn().mockRejectedValueOnce(refused("bad_token")).mockResolvedValueOnce("read");
    expect(await keeper.read(use)).toBe("read");
    expect(use.mock.calls.map(([token]) => token)).toEqual([session(1).token, session(2).token]);

    const always = vi.fn().mockRejectedValue(refused("bad_token"));
    await expect(keeper.read(always)).rejects.toMatchObject({ kind: "bad_token" });
    expect(always).toHaveBeenCalledTimes(2);
  });

  it("does not retry anything else", async () => {
    const open = vi.fn().mockResolvedValue(session(1));
    const keeper = sessionKeeper(open, { now: () => 0 });
    const use = vi.fn().mockRejectedValue(refused("rate_limited"));
    await expect(keeper.read(use)).rejects.toMatchObject({ kind: "rate_limited" });
    expect(use).toHaveBeenCalledTimes(1);
  });

  it("treats a removed proxy as final until reset, without asking the gateway again", async () => {
    const open = vi.fn().mockResolvedValue(session(1));
    const keeper = sessionKeeper(open, { now: () => 0 });
    await expect(keeper.read(vi.fn().mockRejectedValue(refused("unregistered_proxy")))).rejects.toMatchObject({
      kind: "unregistered_proxy",
    });
    await expect(keeper.token()).rejects.toMatchObject({ kind: "unregistered_proxy" });
    expect(open).toHaveBeenCalledTimes(1);
    keeper.reset();
    expect(await keeper.token()).toBe(session(1).token);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("latches a final refusal met while opening, and passes a passing one through", async () => {
    const open = vi.fn().mockRejectedValueOnce(refused("rate_limited")).mockRejectedValueOnce(refused("unregistered_proxy"));
    const keeper = sessionKeeper(open, { now: () => 0 });
    await expect(keeper.token()).rejects.toMatchObject({ kind: "rate_limited" });
    await expect(keeper.token()).rejects.toMatchObject({ kind: "unregistered_proxy" });
    await expect(keeper.token()).rejects.toMatchObject({ kind: "unregistered_proxy" });
    expect(open).toHaveBeenCalledTimes(2);
  });
});
