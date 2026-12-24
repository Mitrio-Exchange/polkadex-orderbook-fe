/**
 * A passkey as the lock for this device's trading key (decision K1, #99; story #403).
 *
 * The key file is locked with a password, as it always could be. Here nobody types that password:
 * the passkey works it out. WebAuthn's PRF extension gives the same secret for the same passkey and
 * the same salt, and only after the person passes the device's own check (face, finger, PIN).
 *
 * What is stored beside the key is public: which passkey to ask for, and the salt. The secret is
 * never stored and the passkey never leaves the device's password service.
 *
 * Browsers inside wallet apps usually have no passkeys, and some passkey services have no PRF, so a
 * password is always offered too (docs/ARCHITECTURE.md section 8).
 */
export type PasskeyLock = { version: 1; id: string; salt: string };

export class PasskeyError extends Error {
  constructor(readonly reason: "refused" | "unsupported") { super(reason); }
}

const INFO = new TextEncoder().encode("orderbook device key lock v1");
const random = (length: number) => crypto.getRandomValues(new Uint8Array(length));

const toText = (bytes: ArrayBuffer | Uint8Array): string =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const toBytes = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** A lock record read from a stored key or a file, or null when it is not one we wrote. */
export const passkeyLockOf = (meta: unknown): PasskeyLock | null => {
  const lock = (meta as { keyLock?: Partial<PasskeyLock> } | null | undefined)?.keyLock;
  const text = (v: unknown): v is string => typeof v === "string" && /^[\w-]{16,}$/.test(v);
  return lock?.version === 1 && text(lock.id) && text(lock.salt) ? { version: 1, id: lock.id, salt: lock.salt } : null;
};

/**
 * Can this browser lock a key with a passkey on this device? A browser that cannot say whether it
 * has PRF still gets the choice: making the passkey then finds out, before the key is touched.
 */
export const passkeySupported = async (): Promise<boolean> => {
  try {
    if (!window.isSecureContext || !crypto.subtle || typeof PublicKeyCredential === "undefined" || !navigator.credentials) return false;
    if (!await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()) return false;
    const can = await PublicKeyCredential.getClientCapabilities?.();
    return can?.["extension:prf"] !== false;
  } catch {
    return false;
  }
};

const ask = async (call: () => Promise<Credential | null>): Promise<PublicKeyCredential> => {
  let credential: Credential | null;
  try { credential = await call(); }
  catch (error) {
    // Cancelled, timed out and "no such passkey" are one error to a page, on purpose (WebAuthn 14.5.3).
    throw new PasskeyError(error instanceof Error && ["NotSupportedError", "SecurityError"].includes(error.name) ? "unsupported" : "refused");
  }
  if (!credential) throw new PasskeyError("refused");
  return credential as PublicKeyCredential;
};

/**
 * Make a passkey for one lock. It does not lock anything: openPasskey must give a password first,
 * which proves this passkey works here before the key depends on it.
 *
 * The user id is random each time. A fixed one would make the device replace the passkey that still
 * locks the key, and a person who then stopped halfway would be locked out.
 */
export const createPasskey = async (site: string, label: string, signal?: AbortSignal): Promise<PasskeyLock> => {
  const credential = await ask(() => navigator.credentials.create({ signal, publicKey: {
    rp: { name: site },
    user: { id: random(16), name: label, displayName: label },
    challenge: random(32),
    pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
    extensions: { prf: {} },
  } }));
  const id = toText(credential.rawId);
  if (!credential.getClientExtensionResults().prf?.enabled) {
    await forgetPasskey(id);
    throw new PasskeyError("unsupported");
  }
  return { version: 1, id, salt: toText(random(32)) };
};

/** The password this passkey stands for. The person passes the device's check each time. */
export const openPasskey = async (lock: PasskeyLock, signal?: AbortSignal): Promise<string> => {
  const credential = await ask(() => navigator.credentials.get({ signal, publicKey: {
    challenge: random(32),
    allowCredentials: [{ type: "public-key", id: toBytes(lock.id) }],
    userVerification: "required",
    extensions: { prf: { eval: { first: toBytes(lock.salt) } } },
  } }));
  const secret = credential.getClientExtensionResults().prf?.results?.first;
  if (!secret) throw new PasskeyError("unsupported");
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return toText(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: INFO }, key, 256));
};

/** Tell the device a passkey is no longer used, where the browser can. Never a reason to fail. */
export const forgetPasskey = async (id: string): Promise<void> => {
  try {
    await (PublicKeyCredential as unknown as { signalUnknownCredential?: (o: { rpId: string; credentialId: string }) => Promise<void> })
      .signalUnknownCredential?.({ rpId: window.location.hostname, credentialId: id });
  } catch { /* The person can still delete it in the device's settings. */ }
};
