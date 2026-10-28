// The venue's settings, checked once, each problem named by its env key (UX learnings 9.9).
// Import-free.

export const VENUE_KEYS = [
  "VENUE_GATEWAY_URL",
  "VENUE_GATEWAY_WS_URL",
  "VENUE_RPC_URL",
  "VENUE_GENESIS_HASH",
  "VENUE_ID",
  "VENUE_PALLET",
  "VENUE_NATIVE_SYMBOL",
  "VENUE_NATIVE_DECIMALS",
  "VENUE_SPONSORED_REGISTRATION",
] as const;

export type VenueEnv = Partial<Record<(typeof VENUE_KEYS)[number], string>>;

// api.md §2: the native token's asset id, fixed by the wire format rather than set by a key.
export const NATIVE_ASSET_ID = "native";

export type VenueConfig = {
  gatewayUrl: string;
  wsUrl: string;
  rpcUrl: string;
  genesisHash: string;
  venueId: number;
  pallet: string;
  nativeAssetId: string;
  nativeSymbol: string;
  nativeDecimals: number;
  // Pallet spec §18.14 ruling 77: whether to offer sponsored registration (sponsor.ts). Absent is off.
  sponsoredRegistration?: boolean;
};

export type VenueConfigResult = { ok: true; config: VenueConfig } | { ok: false; problems: string[] };

const unslash = (url: string) => url.replace(/\/+$/, "");

// A path is taken on the page's own origin (api.md §1, §12): "/" is this site itself.
const onSite = (url: string, origin?: string): string =>
  url.startsWith("/") && origin ? `${unslash(origin)}${url}` : url;

// http(s) becomes ws(s), on the page's own origin for a path.
const socket = (url: string, origin?: string): string | null => {
  const absolute = url.startsWith("/") ? (origin ? onSite(url, origin) : "") : url;
  const ws = unslash(absolute.replace(/^http(s?):\/\//, "ws$1://"));
  return /^wss?:\/\/[^\s/]+/.test(ws) ? ws : null;
};

export const resolveVenueConfig = (env: VenueEnv, origin?: string): VenueConfigResult => {
  const problems: string[] = [];
  const text = (key: keyof VenueEnv) => (env[key] ?? "").trim();
  const check = <T>(key: keyof VenueEnv, parse: (value: string) => T | null, what: string): T | null => {
    const value = text(key);
    const parsed = value ? parse(value) : null;
    if (!value) problems.push(`${key} is not set`);
    else if (parsed === null) problems.push(`${key} ${what}: ${value}`);
    return parsed;
  };

  // api.md §1: the gateway speaks plain HTTP behind a proxy, so a path on this site is a gateway too.
  const gatewayUrl = check(
    "VENUE_GATEWAY_URL",
    (v) => (/^(https?:\/\/[^\s/]+|\/\S*)/.test(v) ? unslash(onSite(v, origin)) : null),
    "is neither an http(s) URL nor a path on this site"
  );
  const wsUrl = text("VENUE_GATEWAY_WS_URL")
    ? check("VENUE_GATEWAY_WS_URL", (v) => socket(v, origin), "is not a ws(s) URL or a path")
    : gatewayUrl === null
      ? null
      : socket(gatewayUrl, origin);
  if (!text("VENUE_GATEWAY_WS_URL") && gatewayUrl !== null && wsUrl === null) {
    problems.push("VENUE_GATEWAY_WS_URL is not set and cannot come from a path without the page's origin");
  }
  const rpcUrl = check("VENUE_RPC_URL", (v) => socket(v, origin), "is not a ws(s) URL or a path");
  // api.md §5: the genesis hash and the venue id are bound into every signature.
  const genesisHash = check(
    "VENUE_GENESIS_HASH",
    (v) => (/^0x[0-9a-fA-F]{64}$/.test(v) ? v.toLowerCase() : null),
    "is not 0x and 64 hex digits"
  );
  const venueId = check(
    "VENUE_ID",
    (v) => (/^(0|[1-9][0-9]{0,9})$/.test(v) && Number(v) <= 0xffffffff ? Number(v) : null),
    "is not a whole number from 0 to 4294967295"
  );
  const pallet = check(
    "VENUE_PALLET",
    (v) => (/^[A-Za-z][A-Za-z0-9_]*$/.test(v) ? v : null),
    "is not a pallet name"
  );
  // The defaults live in envKeys.ts, so an unset key arrives here already filled.
  const nativeSymbol = check(
    "VENUE_NATIVE_SYMBOL",
    (v) => (/^[A-Za-z0-9]{1,12}$/.test(v) ? v : null),
    "is not a symbol of 1 to 12 letters and digits"
  );
  // api.md §2: amounts are u128 smallest units, 39 digits, so 38 decimals still leave whole tokens.
  const nativeDecimals = check(
    "VENUE_NATIVE_DECIMALS",
    (v) => (/^(0|[1-9][0-9]?)$/.test(v) && Number(v) <= 38 ? Number(v) : null),
    "is not a whole number from 0 to 38"
  );
  // Ruling 77: off unless set to true, since the gateway's sponsor endpoint is the next venue release's.
  const sponsor = text("VENUE_SPONSORED_REGISTRATION");
  if (sponsor && sponsor !== "true" && sponsor !== "false") {
    problems.push(`VENUE_SPONSORED_REGISTRATION is neither true nor false: ${sponsor}`);
  }

  if (
    gatewayUrl === null ||
    wsUrl === null ||
    rpcUrl === null ||
    genesisHash === null ||
    venueId === null ||
    pallet === null ||
    nativeSymbol === null ||
    nativeDecimals === null ||
    problems.length > 0
  ) {
    return { ok: false, problems };
  }
  const nativeAssetId = NATIVE_ASSET_ID;
  const sponsoredRegistration = sponsor === "true";
  const config = {
    gatewayUrl,
    wsUrl,
    rpcUrl,
    genesisHash,
    venueId,
    pallet,
    nativeAssetId,
    nativeSymbol,
    nativeDecimals,
    sponsoredRegistration,
  };
  return { ok: true, config };
};
