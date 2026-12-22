import { FAUCET } from "@/copy/faucet";
import { sameAddress } from "@/lib/account/sameAddress";
import { activeNetwork } from "@/config/activeNetwork";
import { FAUCET_PATH } from "@/config/datafeedProxy";

/**
 * The faucet service, reached only through this app's own origin.
 *
 * THE BROWSER NEVER HOLDS THE API KEY. The faucet authenticates with
 * `X-API-Key`, and OFE ships that key in its bundle (`NEXT_PUBLIC_FAUCET_API_KEY`)
 * where anyone with devtools can read it. Here the browser asks `/faucet-api/...`
 * on its own origin, and a server adds the header: vite's proxy in development
 * (from FAUCET_API_KEY in the local .env), nginx in production. Same shape and
 * same reasoning as the price chart's datafeed - see src/config/datafeedProxy.ts.
 *
 * The first version of this file sent the header whenever a key was configured,
 * which left "inline it like OFE" one env edit away. FAUCET_API_KEY is no longer
 * in the env allowlist at all, and a test fails if it returns.
 */

/**
 * Whether the faucet exists on this deployment.
 *
 * MAINNET HAS NO FAUCET, only real tokens - which is the fact that made
 * E12-S16 a launch gate. So this is not a feature flag hiding unfinished work;
 * it is a statement about which chain the build is pointed at, and the screen
 * says something different rather than rendering a form that cannot work
 * (learnings 5.8 row three).
 *
 * FAUCET_URL reaches the bundle only to answer this question; the browser
 * never requests it.
 */
export const faucetEnabled = (): boolean =>
  activeNetwork.network === "testnet" &&
  (import.meta.env.VITE_ENABLE_FAUCET ?? "") === "true" &&
  (import.meta.env.VITE_FAUCET_URL ?? "").trim() !== "";

/**
 * Configured-but-unreachable needs its own message. A host with no /faucet-api
 * proxy route serves the SPA's index.html with a 200 for that path, so the
 * reply fails to parse as JSON - which would otherwise read as the faucet
 * sending malformed data.
 */
const NOT_JSON =
  "The faucet could not be reached from this site. This is a deployment " +
  "setting, not something you can fix from here.";

const assertConfigured = () => {
  if (!faucetEnabled()) {
    throw new Error(
      "The faucet is not configured for this deployment. " +
        "This is a build setting, not something you can fix from here."
    );
  }
};

const BASE_URL = FAUCET_PATH;

/** No credential, ever: the proxy adds it. */
const headers = (): Record<string, string> => ({ "Content-Type": "application/json" });

export type RegisterResult = {
  success: boolean;
  created: boolean;
  address: string;
  registeredAt: string;
};

export type DripResult = {
  address?: string;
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

export class FaucetError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const post = async <T extends { success: boolean }>(path: string, body: unknown): Promise<T> => {
  assertConfigured();
  const response = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new FaucetError(await errorFrom(response), response.status);
  let reply: T;
  try {
    reply = await response.json();
  } catch {
    throw new Error(NOT_JSON);
  }
  if (reply?.success === false) throw new FaucetError("Faucet refused", response.status);
  if (reply?.success !== true) throw new Error("Unconfirmed faucet reply");
  return reply;
};

/**
 * Tell the faucet this address exists before asking it for anything.
 *
 * Required by the Polkadex side only, and it is idempotent - `created` reports
 * whether this call was the one that did it, which nothing here needs.
 */
export const faucetRegister = (address: string): Promise<RegisterResult> =>
  post<RegisterResult>("/api/register", { address });

export const faucetDrip = async (address: string, asset: string): Promise<DripResult> => {
  const reply = await post<DripResult>("/api/drip", { address, asset });
  if (reply.address !== undefined && (typeof reply.address !== "string" || !sameAddress(address, reply.address))) {
    throw new Error(FAUCET.unknown);
  }
  if (reply.asset !== undefined && reply.asset !== asset) throw new Error(FAUCET.unknown);
  return reply;
};

export const faucetDripSepolia = async (
  address: string,
  token: string
): Promise<DripSepoliaResult> => {
  const reply = await post<DripSepoliaResult>("/api/drip/sepolia", { address, token });
  if ((reply.token !== undefined && reply.token !== token) ||
      (reply.address !== undefined && (typeof reply.address !== "string" || reply.address.toLowerCase() !== address.toLowerCase()))) {
    throw new Error(FAUCET.unknown);
  }
  return reply;
};
