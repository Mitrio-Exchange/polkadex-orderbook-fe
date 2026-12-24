// Resolve the profile before Vite constructs the browser defines, proxies or IPFS checks.
import { buildRuntimeConfig, POLKADEX_CHAIN, resolveEnvValue, type EnvSource } from "./envKeys";
import { resolveVenueConfig } from "../venue/config";

// Polkadex genesis in @polkadot/networks. PDEX, 12 decimals and prefix 88 in ss58-registry.
export const MAINNET_GENESIS = "0x3920bcb4960a1eef5580cd5367ff3f430eef052774f78468852f7b9cb39f8a3c";

function publicEndpoint(value: string, protocol: string, allowPath: boolean): boolean {
  if (/[\\\s?#]/.test(value)) return false;
  if (allowPath && /^\/(?!\/)/.test(value)) return true;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    return value.startsWith(protocol + "//") && url.protocol === protocol && !url.username && !url.password &&
      !/^(?:127\.|0\.|\[(?:::1?|::ffff:(?:7f[\da-f]{2}|0):[\da-f]+)\]$)/.test(host) &&
      host !== "localhost" && !host.endsWith(".localhost");
  } catch {
    return false;
  }
}

export function selectNetworkProfile(raw: EnvSource, mode: string): EnvSource {
  const value = (name: string) => resolveEnvValue(raw, {name});
  const explicit = value("NETWORK");
  const network = explicit ?? (mode === "mainnet" ? "mainnet" : "testnet");
  if ((network !== "testnet" && network !== "mainnet") ||
      ((mode === "mainnet" || mode === "testnet") && mode !== network)) {
    throw new Error("NETWORK must select testnet or mainnet and agree with the requested build mode");
  }
  const env: EnvSource = {...raw, VITE_NETWORK: network};
  if (!["", "beta"].includes(value("RELEASE_STAGE") ?? "")) throw new Error("RELEASE_STAGE must be empty or beta");
  const genesis = value("VENUE_GENESIS_HASH")?.trim().toLowerCase();
  for (const [name, protocol] of [["STATUS_FEED_URL","https:"], ["VENUE_FALLBACK_RPC_URL","wss:"]]) {
    const endpoint = value(name);
    if (endpoint && !publicEndpoint(endpoint, protocol, false)) throw new Error("Invalid public endpoint: " + name);
  }
  const fallback = value("VENUE_FALLBACK_RPC_URL");
  const primary = value("VENUE_RPC_URL");
  if (fallback && primary && !primary.startsWith("/")) {
    if (!URL.canParse(primary)) throw new Error("Invalid VENUE_RPC_URL");
    if (new URL(fallback).href === new URL(primary).href) throw new Error("VENUE_FALLBACK_RPC_URL must differ from the primary RPC");
  }
  if (network === "testnet") {
    const prefix = value("CHAIN_SS58") ?? String(POLKADEX_CHAIN.ss58);
    if (!/^(0|[1-9][0-9]{0,4})$/.test(prefix) || Number(prefix) > 16383 || prefix === "46" || prefix === "47") {
      throw new Error("CHAIN_SS58 must be a valid SS58 address prefix");
    }
    if (genesis === MAINNET_GENESIS) throw new Error("VENUE_GENESIS_HASH belongs to mainnet");
    return env;
  }
  const errors = new Set<string>();
  if (genesis !== MAINNET_GENESIS) errors.add("VENUE_GENESIS_HASH");
  for (const [key, required] of Object.entries({
    CHAIN_NAME: POLKADEX_CHAIN.name, CHAIN_SS58: String(POLKADEX_CHAIN.ss58),
    VENUE_NATIVE_SYMBOL: POLKADEX_CHAIN.symbol, VENUE_NATIVE_DECIMALS: String(POLKADEX_CHAIN.decimals),
  })) {
    if (value(key) !== undefined && value(key) !== required) errors.add(key);
    env["VITE_" + key] = required;
  }
  for (const name of ["ENABLE_FAUCET", "ENABLE_DEV_ACCOUNTS"]) {
    if (value(name) && value(name) !== "false") errors.add(name);
  }
  if (value("FAUCET_URL")) errors.add("FAUCET_URL");
  const endpoints = [
    ["VENUE_GATEWAY_URL", "https:", true], ["VENUE_GATEWAY_WS_URL", "wss:", true],
    ["VENUE_RPC_URL", "wss:", true], ["INDEXER_URL", "https:", true],
    ["VENUE_GATEWAY_UPSTREAM", "https:", false], ["SERVER_BASE_URL", "https:", false],
    ["BRIDGE_INDEXER_URL", "https:", false], ["BRIDGE_DESTINATION_RPC_URL", "wss:", false],
  ] as const;
  for (const [name, protocol, allowPath] of endpoints) {
    const endpoint = value(name);
    if (endpoint && !publicEndpoint(endpoint, protocol, allowPath)) errors.add(name);
  }
  if (value("BRIDGE_SEPOLIA_RPC_URL")) errors.add("BRIDGE_SEPOLIA_RPC_URL");
  const venue = resolveVenueConfig(buildRuntimeConfig(env), "https://same-origin.invalid");
  if (!venue.ok) for (const problem of venue.problems) errors.add(problem.split(" ")[0]);
  if (errors.size) throw new Error("Invalid mainnet profile settings: " + [...errors].join(", "));
  return env;
}
