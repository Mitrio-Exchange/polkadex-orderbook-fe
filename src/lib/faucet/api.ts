/**
 * The faucet service, and the one decision in it that is about secrets.
 *
 * THE API KEY IS OPTIONAL HERE, AND THAT IS THE POINT.
 *
 * This is a static SPA. There is no server of ours between the browser and the
 * faucet, so anything this file needs in a header is in the bundle, and a
 * bundle is public. OFE ships its key that way (`NEXT_PUBLIC_FAUCET_API_KEY`),
 * which is a decision someone made about a testnet rate-limit token.
 *
 * Rather than inherit that decision silently, the header is sent only when a
 * key is actually configured. That leaves two deployments, both supported:
 *
 *   1. FAUCET_URL points at a SAME-ORIGIN path that nginx proxies to the faucet,
 *      adding `X-API-Key` server-side. FAUCET_API_KEY stays unset here, so the
 *      key never enters the bundle. This is the default the env file documents.
 *   2. FAUCET_API_KEY is set, and is inlined into the bundle exactly as OFE does.
 *      Choose this knowingly: anyone who opens devtools has the key.
 *
 * Nothing in this file can tell which one is in force, so nothing in it decides.
 * See `.env.example` for the nginx block.
 */

const BASE_URL = (import.meta.env.VITE_FAUCET_URL ?? "").replace(/\/+$/, "");
const API_KEY = import.meta.env.VITE_FAUCET_API_KEY ?? "";

/**
 * Whether the faucet exists on this deployment.
 *
 * MAINNET HAS NO FAUCET, only real tokens - which is the fact that made
 * E12-S16 a launch gate. So this is not a feature flag hiding unfinished work;
 * it is a statement about which chain the build is pointed at, and the screen
 * says something different rather than rendering a form that cannot work
 * (learnings 5.8 row three).
 */
export const faucetEnabled = (): boolean =>
  (import.meta.env.VITE_ENABLE_FAUCET ?? "") === "true" && BASE_URL !== "";

/**
 * Configured but unreachable is a third state, and it needs its own message.
 *
 * With an empty base URL, `fetch("/api/drip")` hits this app's own origin and
 * returns the SPA's index.html with a 200, so `response.json()` fails on a
 * syntax error and the user is told the faucet sent malformed data. That is a
 * uselessly misleading error for a misconfigured deploy, so fail on the cause.
 */
const assertConfigured = () => {
  if (!BASE_URL) {
    throw new Error(
      "The faucet is not configured for this deployment (FAUCET_URL is empty). " +
        "This is a build setting, not something you can fix from here."
    );
  }
};

const headers = (): Record<string, string> => {
  const out: Record<string, string> = { "Content-Type": "application/json" };
  // Absent key means the proxy is adding it. Sending an empty X-API-Key would
  // be worse than sending none: some gateways reject an empty credential
  // differently from a missing one, and the error would name authentication
  // rather than configuration.
  if (API_KEY) out["X-API-Key"] = API_KEY;
  return out;
};

export type RegisterResult = {
  success: boolean;
  created: boolean;
  address: string;
  registeredAt: string;
};

export type DripResult = {
  success: boolean;
  asset: string;
  txHash: string;
  blockHash: string;
  /** A string, and treated as opaque. See `dripSummary`. */
  amount: string;
  usedToday: number;
  remainingToday: number;
  dailyLimit: number;
};

export type DripSepoliaResult = {
  success: boolean;
  token: string;
  amount: string;
  address: string;
  txHash: string;
  explorerUrl: string;
};

/**
 * The service's own error text, or a statement of what we could not read.
 *
 * A non-OK response can carry JSON, HTML from a proxy, or nothing at all, and
 * the status alone is what the user sees when this gives up - so the status is
 * always in the message. `response.json()` on an HTML error page throws, which
 * is why the whole read is guarded.
 */
const errorFrom = async (response: Response): Promise<string> => {
  try {
    const body = await response.json();
    const stated =
      body && typeof body === "object"
        ? body.error ?? body.message ?? null
        : null;
    if (typeof stated === "string" && stated.trim()) return stated.trim();
  } catch {
    // Not JSON. The status is all we have and it is better than nothing.
  }
  if (response.status === 429) {
    return "The faucet is rate limiting this address. Try again later.";
  }
  return `The faucet refused the request (${response.status}).`;
};

const post = async <T>(path: string, body: unknown): Promise<T> => {
  assertConfigured();
  const response = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await errorFrom(response));
  return response.json() as Promise<T>;
};

/**
 * Tell the faucet this address exists before asking it for anything.
 *
 * Required by the Polkadex side only, and it is idempotent - `created` reports
 * whether this call was the one that did it, which nothing here needs.
 */
export const faucetRegister = (address: string): Promise<RegisterResult> =>
  post<RegisterResult>("/api/register", { address });

export const faucetDrip = (address: string, asset: string): Promise<DripResult> =>
  post<DripResult>("/api/drip", { address, asset });

export const faucetDripSepolia = (
  address: string,
  token: string
): Promise<DripSepoliaResult> =>
  post<DripSepoliaResult>("/api/drip/sepolia", { address, token });
