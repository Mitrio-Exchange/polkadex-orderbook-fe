// The venue's settings, read under the names the env allowlist declares (envKeys.ts) and checked
// by src/venue/config.ts.
import { resolveVenueConfig } from "@/venue/config";

export const venueConfig = resolveVenueConfig(
  {
    VENUE_GATEWAY_URL: import.meta.env.VITE_VENUE_GATEWAY_URL,
    VENUE_GATEWAY_WS_URL: import.meta.env.VITE_VENUE_GATEWAY_WS_URL,
    VENUE_RPC_URL: import.meta.env.VITE_VENUE_RPC_URL,
    VENUE_GENESIS_HASH: import.meta.env.VITE_VENUE_GENESIS_HASH,
    VENUE_ID: import.meta.env.VITE_VENUE_ID,
    VENUE_PALLET: import.meta.env.VITE_VENUE_PALLET,
    VENUE_NATIVE_SYMBOL: import.meta.env.VITE_VENUE_NATIVE_SYMBOL,
    VENUE_NATIVE_DECIMALS: import.meta.env.VITE_VENUE_NATIVE_DECIMALS,
    VENUE_SPONSORED_REGISTRATION: import.meta.env.VITE_VENUE_SPONSORED_REGISTRATION,
  },
  // UX learnings 9.6: the page's own origin, never a configured one.
  typeof window === "undefined" ? undefined : window.location.origin
);

// The venue's native token as the screens name it: its asset id and VENUE_NATIVE_SYMBOL. Null when
// the settings are unusable, which the venue service names on its first use.
export const venueNative = venueConfig.ok
  ? { id: venueConfig.config.nativeAssetId, symbol: venueConfig.config.nativeSymbol, decimals: venueConfig.config.nativeDecimals }
  : null;
