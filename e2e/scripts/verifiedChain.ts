// Polkadex mainnet genesis from @polkadot/networks. The journey uses development accounts.
const MAINNET = "0x3920bcb4960a1eef5580cd5367ff3f430eef052774f78468852f7b9cb39f8a3c";

interface ChainIdentity {
  consts: Record<string, { venueId?: { toString(): string } }>;
  genesisHash: { toHex(): string };
  runtimeVersion: { specVersion: { toString(): string } };
  disconnect(): Promise<void>;
}

export async function verifiedChain<T extends ChainIdentity>(api: T, expected: string, venue: { pallet: string; venueId: number }, runtime?: string): Promise<T> {
  const genesis = api.genesisHash.toHex().toLowerCase();
  if (!/^0x[0-9a-f]{64}$/.test(genesis) || genesis === MAINNET || genesis !== expected.toLowerCase()) {
    await api.disconnect();
    throw new Error("Qualification refused: unexpected testnet genesis.");
  }
  if (runtime !== undefined && api.runtimeVersion.specVersion.toString() !== runtime) {
    await api.disconnect();
    throw new Error("Qualification refused: unexpected runtime spec version.");
  }
  const pallet = venue.pallet.charAt(0).toLowerCase() + venue.pallet.slice(1);
  if (api.consts[pallet]?.venueId?.toString() !== String(venue.venueId)) {
    await api.disconnect();
    throw new Error("Qualification refused: unexpected venue pallet or venue ID.");
  }
  return api;
}
