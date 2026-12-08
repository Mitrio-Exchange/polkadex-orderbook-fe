/** Independent recovery only needs the settlement chain's identity and public RPC. */
export type ExitNetwork = { rpcUrl: string; genesisHash: string; venueId: number; pallet: string };

export function exitConfigOf(input: Record<keyof ExitNetwork, string | undefined>, origin?: string): ExitNetwork | null {
  const { rpcUrl, genesisHash, venueId, pallet } = input;
  if (!rpcUrl || !genesisHash || !/^0x[\da-f]{64}$/i.test(genesisHash) ||
      !pallet || !/^[a-z][a-z0-9_]*$/i.test(pallet) || !venueId ||
      !/^(0|[1-9]\d{0,9})$/.test(venueId) || Number(venueId) > 0xffffffff) return null;
  try {
    if (rpcUrl.startsWith("//") || /[\s\\]/.test(rpcUrl)) return null;
    const url = rpcUrl.startsWith("/") ? new URL(rpcUrl, origin) : new URL(rpcUrl);
    if (url.protocol === "http:") url.protocol = "ws:";
    if (url.protocol === "https:") url.protocol = "wss:";
    if (!["ws:", "wss:"].includes(url.protocol) || !url.hostname || url.username || url.password) return null;
    return { rpcUrl: url.href, genesisHash, pallet, venueId: Number(venueId) };
  } catch { return null; }
}

export const exitNetwork = exitConfigOf({
  rpcUrl: import.meta.env.VITE_VENUE_RPC_URL, genesisHash: import.meta.env.VITE_VENUE_GENESIS_HASH,
  venueId: import.meta.env.VITE_VENUE_ID, pallet: import.meta.env.VITE_VENUE_PALLET,
}, typeof window === "undefined" ? undefined : window.location.origin);
