import { resolveEnvValue, type EnvSource } from "./envKeys";

/**
 * The same-origin paths the browser uses for the two services that need a
 * credential, and the proxies that serve them in development.
 *
 * WHY THE BROWSER NEVER CALLS THESE SERVICES DIRECTLY. Both authenticate with a
 * header whose value is their only protection:
 *
 *   price chart   datafeed gateway   X-Gateway-Secret
 *   faucet        faucet service     X-API-Key
 *
 * OFE sends both from the browser, so both ship in its bundle and anyone with
 * devtools has them. Engineering rule 7 allows bundled values only where "the
 * protection is provider-side restriction, not secrecy", which neither is.
 *
 * So the browser asks `/datafeed/...` and `/faucet-api/...` on its own origin,
 * and something with a server adds the header:
 *
 *   dev / preview   vite's proxy, configured here, from the same .env
 *   production      nginx, see deploy/nginx.conf.example
 *
 * `SERVER_BASE_URL` and `FAUCET_URL` keep OFE's meaning (the upstream), so
 * OFE's env file still works verbatim. And a same-origin request needs no CORS
 * preflight, which OFE's custom headers forced on every call - half the
 * requests against a datafeed capped at 100,000 a month for everyone.
 *
 * Import-free apart from envKeys, so vite.config.ts and the tests can use it.
 */

export const DATAFEED_PATH = "/datafeed";
export const FAUCET_PATH = "/faucet-api";

export type DevProxy = {
  target: string;
  changeOrigin: true;
  rewrite: (path: string) => string;
  headers?: Record<string, string>;
};

/**
 * One proxy entry, or null when its upstream is not configured.
 *
 * The secret is read here and ONLY here. This output goes to the dev server, a
 * Node process; it is never part of `define`, so it cannot reach the bundle. A
 * test asserts neither secret appears in `buildDefines` output, because that is
 * the one way this could quietly break.
 */
const proxyFor = (
  env: EnvSource,
  path: string,
  upstreamKey: string,
  secretKey: string,
  header: string
): DevProxy | null => {
  const target = resolveEnvValue(env, { name: upstreamKey, fallback: "" });
  if (!target) return null;
  const secret = resolveEnvValue(env, { name: secretKey, fallback: "" });
  return {
    target: target.replace(/\/+$/, ""),
    changeOrigin: true,
    rewrite: (p) => p.replace(new RegExp(`^${path}`), "") || "/",
    // No header rather than an empty one: some gateways reject an empty
    // credential differently from a missing one, and the error would then name
    // authentication instead of configuration.
    ...(secret ? { headers: { [header]: secret } } : {}),
  };
};

export const datafeedProxy = (env: EnvSource): DevProxy | null =>
  proxyFor(env, DATAFEED_PATH, "SERVER_BASE_URL", "GATEWAY_SECRET", "X-Gateway-Secret");

export const faucetProxy = (env: EnvSource): DevProxy | null =>
  proxyFor(env, FAUCET_PATH, "FAUCET_URL", "FAUCET_API_KEY", "X-API-Key");

/** Every dev/preview proxy route this app needs, keyed by path. */
export const devProxies = (env: EnvSource): Record<string, DevProxy> | undefined => {
  const out: Record<string, DevProxy> = {};
  const feed = datafeedProxy(env);
  if (feed) out[DATAFEED_PATH] = feed;
  const faucet = faucetProxy(env);
  if (faucet) out[FAUCET_PATH] = faucet;
  return Object.keys(out).length ? out : undefined;
};

/** Kept for existing imports. */
export type DatafeedProxy = DevProxy;
