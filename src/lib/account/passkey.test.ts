import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPasskey, forgetPasskey, openPasskey, passkeyLockOf, passkeySupported } from "./passkey";

/*
  The browser side is stood in for here; e2e/layout/key-lock.spec.ts runs the same code against
  Chrome's own virtual passkey device.
*/
const create = vi.fn();
const get = vi.fn();
const platform = vi.fn();
const capabilities = vi.fn();
const signal = vi.fn();
const bytes = (fill: number, length = 32) => new Uint8Array(length).fill(fill);
const credential = (prf: unknown) => ({ rawId: bytes(7, 16).buffer, getClientExtensionResults: () => ({ prf }) });
const refusal = (name: string) => Object.assign(new Error("detail"), { name });
const LOCK = { version: 1 as const, id: "BwcHBwcHBwcHBwcHBwcHBw", salt: "CQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQk" };

beforeEach(() => {
  vi.stubGlobal("isSecureContext", true);
  vi.stubGlobal("PublicKeyCredential", { isUserVerifyingPlatformAuthenticatorAvailable: platform, getClientCapabilities: capabilities, signalUnknownCredential: signal });
  Object.defineProperty(navigator, "credentials", { value: { create, get }, configurable: true });
  for (const mock of [create, get, platform, capabilities, signal]) mock.mockReset();
  platform.mockResolvedValue(true);
  capabilities.mockResolvedValue({ "extension:prf": true });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("which browsers get the choice", () => {
  it("offers a passkey where the device can check the person and the browser has PRF", async () => {
    expect(await passkeySupported()).toBe(true);
  });
  it("offers it where the browser cannot say if it has PRF", async () => {
    capabilities.mockResolvedValue({});
    expect(await passkeySupported()).toBe(true);
    vi.stubGlobal("PublicKeyCredential", { isUserVerifyingPlatformAuthenticatorAvailable: platform });
    expect(await passkeySupported()).toBe(true);
  });
  it.each([
    ["no passkeys at all, as inside many wallet apps", () => vi.stubGlobal("PublicKeyCredential", undefined)],
    ["no way to check the person", () => platform.mockResolvedValue(false)],
    ["a browser that says it has no PRF", () => capabilities.mockResolvedValue({ "extension:prf": false })],
    ["a page that is not secure", () => vi.stubGlobal("isSecureContext", false)],
    ["a check that fails", () => platform.mockRejectedValue(new Error("broken"))],
  ])("does not offer it with %s", async (_name, arrange) => {
    arrange();
    expect(await passkeySupported()).toBe(false);
  });
});

describe("making a passkey", () => {
  it("asks for a check of the person, a passkey the device keeps, and PRF", async () => {
    create.mockResolvedValue(credential({ enabled: true }));
    const lock = await createPasskey("Exchange", "This device key 5Grw", new AbortController().signal);
    const { publicKey, signal: passed } = create.mock.calls[0][0];
    expect(publicKey.authenticatorSelection).toEqual({ residentKey: "required", userVerification: "required" });
    expect(publicKey.extensions).toEqual({ prf: {} });
    expect(publicKey.rp).toEqual({ name: "Exchange" });
    expect(publicKey.user).toMatchObject({ name: "This device key 5Grw", displayName: "This device key 5Grw" });
    expect(passed).toBeInstanceOf(AbortSignal);
    expect(lock).toEqual({ version: 1, id: LOCK.id, salt: expect.stringMatching(/^[\w-]{43}$/) });
    expect(passkeyLockOf({ keyLock: lock })).toEqual(lock);
  });
  it("never reuses a user id, which would replace the passkey that still locks the key", async () => {
    create.mockResolvedValue(credential({ enabled: true }));
    const first = await createPasskey("Exchange", "key");
    const second = await createPasskey("Exchange", "key");
    const [a, b] = create.mock.calls.map(([options]) => [...options.publicKey.user.id].join());
    expect(a).not.toBe(b);
    expect(first.salt).not.toBe(second.salt);
  });
  it("refuses a passkey without PRF and tells the device it is not used", async () => {
    create.mockResolvedValue(credential({ enabled: false }));
    await expect(createPasskey("Exchange", "key")).rejects.toMatchObject({ reason: "unsupported" });
    expect(signal).toHaveBeenCalledWith({ rpId: "localhost", credentialId: LOCK.id });
  });
  it.each([["NotAllowedError", "refused"], ["AbortError", "refused"], ["NotSupportedError", "unsupported"], ["SecurityError", "unsupported"]])(
    "turns %s into %s, without the browser's own words", async (name, reason) => {
      create.mockRejectedValue(refusal(name));
      await expect(createPasskey("Exchange", "key")).rejects.toMatchObject({ reason, message: reason });
    });
  it("treats an empty answer as a refusal", async () => {
    create.mockResolvedValue(null);
    await expect(createPasskey("Exchange", "key")).rejects.toMatchObject({ reason: "refused" });
  });
});

describe("opening with a passkey", () => {
  const answer = (fill: number) => get.mockResolvedValue(credential({ results: { first: bytes(fill).buffer } }));

  it("asks for the one passkey that locks this key, with its salt", async () => {
    answer(1);
    await openPasskey(LOCK);
    const { publicKey } = get.mock.calls[0][0];
    expect([...publicKey.allowCredentials[0].id]).toEqual([...bytes(7, 16)]);
    expect(publicKey.allowCredentials).toHaveLength(1);
    expect(publicKey.userVerification).toBe("required");
    expect([...publicKey.extensions.prf.eval.first]).toEqual([...bytes(9)]);
  });
  it("gives the same password for the same secret, another for another, and never the secret itself", async () => {
    answer(1);
    const first = await openPasskey(LOCK);
    expect(await openPasskey(LOCK)).toBe(first);
    expect(first).toMatch(/^[\w-]{43}$/);
    expect(first).not.toBe(btoa(String.fromCharCode(...bytes(1))).replace(/=+$/, ""));
    answer(2);
    expect(await openPasskey(LOCK)).not.toBe(first);
  });
  it("keeps to the derivation stored keys depend on", async () => {
    // A change here locks out every key a passkey has locked. Worked out apart from the app, with
    // Node: hkdfSync("sha256", 32 bytes of 0x01, "", "orderbook device key lock v1", 32), base64url.
    answer(1);
    expect(await openPasskey(LOCK)).toBe("dql6jTMVYrpRSD23PMHO-4_H3POg0y8IXFC-haX98AY");
  });
  it("refuses an answer without a secret", async () => {
    get.mockResolvedValue(credential({}));
    await expect(openPasskey(LOCK)).rejects.toMatchObject({ reason: "unsupported" });
  });
  it("says refused when the person cancels or the passkey is gone", async () => {
    get.mockRejectedValue(refusal("NotAllowedError"));
    await expect(openPasskey(LOCK)).rejects.toMatchObject({ reason: "refused" });
  });
});

describe("the stored record", () => {
  it.each([null, undefined, {}, { keyLock: null }, { keyLock: { ...LOCK, version: 2 } }, { keyLock: { ...LOCK, id: "" } },
    { keyLock: { ...LOCK, salt: 5 } }, { keyLock: { ...LOCK, id: "<script>aaaaaaaaaaaa" } }])("is ignored when it is not ours: %j", (meta) => {
    expect(passkeyLockOf(meta)).toBeNull();
  });
  it("keeps only the fields it knows", () => {
    expect(passkeyLockOf({ name: "x", keyLock: { ...LOCK, extra: "y" } })).toEqual(LOCK);
  });
});

it("never fails because a browser cannot forget a passkey", async () => {
  signal.mockRejectedValue(new Error("no"));
  await expect(forgetPasskey(LOCK.id)).resolves.toBeUndefined();
  vi.stubGlobal("PublicKeyCredential", undefined);
  await expect(forgetPasskey(LOCK.id)).resolves.toBeUndefined();
});
