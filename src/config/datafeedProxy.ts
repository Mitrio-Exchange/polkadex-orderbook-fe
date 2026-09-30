import { resolveEnvValue, type EnvSource } from "./envKeys";

/**
 * The same-origin path the browser uses for price history, and the proxy that
 * serves it in development.
 *
 * WHY THE BROWSER NEVER CALLS THE GATEWAY DIRECTLY. The gateway authenticates
 * with an `X-Gateway-Secret` header, and that secret is its only protection.
 * OFE sends it from the browser, so it ships in the bundle and anyone with
 * devtools has it. Engineering rule 7 allows bundled values only where "the
 * protection is provider-side restriction, not secrecy", which this is not.
 *
 * So the browser asks `/datafeed/...` on its own origin, and something with a
 * server adds the header:
 *
 *   dev / preview   vite's proxy, configured here, from the same .env
 *   production      nginx, see deploy/nginx.conf.example
 *
 * Two side benefits, both real. OFE's env file still works verbatim -
 * `SERVER_BASE_URL` keeps meaning "the gateway", exactly as OFE uses it. And a
 * same-origin request needs no CORS preflight, which OFE's custom header
 * forced on every poll: half the requests against a feed capped at 100,000 a
 * month for everyone.
 *
 * Import-free apart from envKeys, so vite.config.ts and the tests can use it.
 */

export const DATAFEED_PATH = "/datafeed";

export type DatafeedProxy = {
  target: string;
  changeOrigin: true;
  rewrite: (path: string) => string;
  headers?: Record<string, string>;
};

/**
 * The proxy entry for vite's `server.proxy` / `preview.proxy`, or null when no
 * gateway is configured.
 *
 * `GATEWAY_SECRET` is read here and ONLY here. This function's output goes to
 * the dev server, which is a Node process; it is never part of `define`, so it
 * cannot reach the bundle. A test asserts that the secret does not appear in
 * `buildDefines` output, because that is the one way this could quietly break.
 */
export const datafeedProxy = (env: EnvSource): DatafeedProxy | null => {
  const target = resolveEnvValue(env, { name: "SERVER_BASE_URL", fallback: "" });
  if (!target) return null;
  const secret = resolveEnvValue(env, { name: "GATEWAY_SECRET", fallback: "" });
  return {
    target: target.replace(/\/+$/, ""),
    changeOrigin: true,
    rewrite: (path) => path.replace(new RegExp(`^${DATAFEED_PATH}`), "") || "/",
    ...(secret ? { headers: { "X-Gateway-Secret": secret } } : {}),
  };
};
