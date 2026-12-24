import { createTransport, http, type EIP1193RequestFn, type Transport } from "viem";

/**
 * Build a viem transport from an RPC config value, with automatic failover.
 *
 * WHY THIS EXISTS
 * Every EVM read went through `http(rpcUrl)` against ONE hardcoded endpoint. When
 * that endpoint started refusing service - drpc returned
 *
 *   400 {"message":"chain is not available on free plan, ...","code":35}
 *
 * for every Sepolia call - bridging stopped entirely, because even the
 * preflight `isWeth()` read failed. A single provider is a single point of
 * failure for the whole bridge, and providers change their plans without
 * warning.
 *
 * `NEXT_PUBLIC_BRIDGE_SEPOLIA_RPC_URL` now accepts a COMMA-SEPARATED list.
 * They are tried in order, moving on when one errors,
 * so losing a provider degrades instead of breaking.
 *
 * THE ORDER IS A COST POLICY, NOT JUST A PREFERENCE.
 * The list is a strict priority order, so entry 1 serves every request until it fails. Keyless public
 * endpoints therefore go first and metered/keyed ones last: the keyed endpoint
 * is billed only for the traffic the free ones could not absorb. Leading with a
 * keyed URL would meter every ordinary page view instead.
 *
 * Failover covers transport-level failures - 429, 5xx, timeouts, an endpoint
 * refusing the chain. It deliberately does NOT cover deterministic contract
 * errors: a revert or a user-rejected signature means the same thing at every
 * provider. viem's own `fallback` moves on after a revert, so a clear no from the
 * first endpoint came back as "HTTP request failed" from a dead second one. That
 * is why the list is walked here and saidNo() ends it.
 *
 * An empty value falls through to `http()` with no URL, which uses the chain's
 * own default public endpoint - a working last resort rather than a hard fail.
 */
export const parseRpcUrls = (raw: string | undefined): string[] =>
  (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * Did the network answer, and was the answer no? The contract refused, or the wallet holds too little.
 *
 * Endpoints word it in their own ways: code 3, code -32015 or "execution reverted" for a contract, and
 * "OutOfFunds" or "insufficient funds" for a balance. The words count only with a node's own error code:
 * a plan that ran out of requests or money also speaks of funds, and that endpoint did not answer. The
 * same goes for a failed page (HttpRequestError), whatever is written on it.
 */
export function saidNo(error: unknown): boolean {
  const chain: { name?: string; code?: unknown; message?: string }[] = [];
  for (let at = error; typeof at === "object" && at !== null && !chain.includes(at); at = (at as { cause?: unknown }).cause) chain.push(at);
  if (chain.some(({ name }) => name === "HttpRequestError")) return false;
  return chain.some(({ name, code, message = "" }) =>
    name === "ContractFunctionRevertedError" || name === "InsufficientFundsError" || code === 3 || code === -32015 ||
    (code === -32000 && /execution reverted/i.test(message)) ||
    ((code === -32000 || code === -32003) && /out ?of ?funds|insufficient funds for/i.test(message)));
}

/**
 * One retry, then hand over to the next endpoint.
 *
 * viem retries 3 times per transport by default with exponential backoff. With a
 * list of endpoints that is the wrong trade: when the free endpoint is rate
 * limited, three backed-off retries burn several seconds before failover, and
 * the user watches a spinner on a request another endpoint would have answered
 * immediately. Having somewhere else to go makes moving on better than retrying.
 */
const RETRY_COUNT = 1;

export const rpcTransport = (raw: string | undefined): Transport => {
  const urls = parseRpcUrls(raw);
  if (urls.length === 0) return http();
  // A single endpoint has nowhere to fail over to, so keep viem's retry default.
  if (urls.length === 1) return http(urls[0]);
  return (config) => {
    const endpoints = urls.map((url) => http(url, { retryCount: RETRY_COUNT })(config));
    return createTransport({
      key: "bridge",
      name: "endpoints",
      type: "bridge",
      // Each endpoint has its own retry. Another one around the walk would multiply them.
      retryCount: 0,
      request: (async (args: Parameters<EIP1193RequestFn>[0]) => {
        for (const endpoint of endpoints.slice(0, -1)) {
          try {
            return await endpoint.request(args);
          } catch (cause) {
            if (saidNo(cause)) throw cause;
          }
        }
        return endpoints[endpoints.length - 1].request(args);
      }) as EIP1193RequestFn,
    });
  };
};
