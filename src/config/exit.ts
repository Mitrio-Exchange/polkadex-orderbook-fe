/** Independent recovery only needs the settlement chain's identity and public RPC. */
export type ExitNetwork = { rpcUrl: string; genesisHash: string; venueId: number; pallet: string };

export function exitConfigOf(input: Record<keyof ExitNetwork, string | undefined>): ExitNetwork | null {
  const { rpcUrl, genesisHash, venueId, pallet } = input;
  if (!rpcUrl || !genesisHash || !/^0x[\da-f]{64}$/i.test(genesisHash) ||
      !pallet || !/^[a-z][a-z0-9_]*$/i.test(pallet) || !venueId ||
      !/^\d+$/.test(venueId) || Number(venueId) > 0xffffffff) return null;
  try {
    const url = new URL(rpcUrl);
    if (!["ws:", "wss:"].includes(url.protocol) || !url.hostname || url.username || url.password) return null;
    return { rpcUrl, genesisHash, pallet, venueId: Number(venueId) };
  } catch { return null; }
}

export const exitNetwork = exitConfigOf({
  rpcUrl: import.meta.env.VITE_VENUE_RPC_URL, genesisHash: import.meta.env.VITE_VENUE_GENESIS_HASH,
  venueId: import.meta.env.VITE_VENUE_ID, pallet: import.meta.env.VITE_VENUE_PALLET,
});
